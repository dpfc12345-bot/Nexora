// No extra test dependency: drive an installed Chromium through its DevTools API.
// Test-only accounts are generated at runtime; credentials/cookies are never logged.
const { spawn } = require('node:child_process');
const { mkdtemp, readFile, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const base = process.argv[2] || 'http://127.0.0.1:25158';
  const profile = await mkdtemp(join(tmpdir(), 'nexora-browser-'));
  const chrome = spawn(process.env.CHROMIUM_BIN || 'chromium', [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  let ws;
  try {
    let port;
    for (let i = 0; i < 100; i++) {
      try {
        port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
        break;
      } catch { await delay(100); }
    }
    if (!port) throw new Error('Chromium did not start');
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let seq = 0;
    const pending = new Map();
    const responses = [];
    const errors = [];
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const callback = pending.get(message.id);
        if (callback) {
          pending.delete(message.id);
          message.error ? callback.reject(new Error(message.error.message)) : callback.resolve(message.result);
        }
      } else if (message.method === 'Network.responseReceived') {
        const { response } = message.params;
        if (response.url.includes('/api/')) responses.push({ path: new URL(response.url).pathname, status: response.status });
      } else if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.text);
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        errors.push(message.params.args.map((arg) => arg.value || arg.description || '').join(' '));
      }
    };
    const command = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    const wait = async (expression, label, timeout = 60000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await evaluate(expression).catch(() => false)) return;
        await delay(250);
      }
      const text = await evaluate('document.body.innerText');
      throw new Error(`Timed out: ${label}. Visible page: ${String(text).slice(0, 1600)}`);
    };
    const exists = (id) => `!!document.querySelector('[data-testid="${id}"]')`;
    const click = async (id) => {
      await wait(exists(id), id);
      await evaluate(`document.querySelector('[data-testid="${id}"]').click()`);
    };
    const fill = async (id, value) => {
      await wait(exists(id), id);
      await evaluate(`document.querySelector('[data-testid="${id}"]').focus()`);
      await command('Input.insertText', { text: value });
    };
    const screenshot = async (name) => {
      const { data } = await command('Page.captureScreenshot', { format: 'png' });
      const path = join(tmpdir(), `nexora-${name}.png`);
      await writeFile(path, Buffer.from(data, 'base64'));
      console.log(`Screenshot: ${path}`);
    };
    await command('Page.enable');
    await command('Runtime.enable');
    await command('Network.enable');
    await command('Emulation.setDeviceMetricsOverride', { width: 402, height: 874, deviceScaleFactor: 1, mobile: true });
    await command('Page.navigate', { url: base });
    await wait(exists('auth-email'), 'working sign-in screen');
    await screenshot('login');
    console.log('PASS: sign-in form loads without session connection error');

    const email = `mobile-${randomBytes(8).toString('hex')}@example.test`;
    const password = randomBytes(20).toString('base64url');
    await click('auth-tab-register');
    await fill('auth-email', email);
    await fill('auth-password', password);
    await click('auth-submit');
    await wait(exists('discovery-start-chat'), 'registration and Discovery');
    assert(responses.some((r) => r.path.endsWith('/auth/register') && r.status === 201));
    const { cookies } = await command('Network.getCookies', { urls: [base] });
    assert(cookies.some((c) => c.name === 'nexora_session' && c.httpOnly), 'session must be HttpOnly');
    console.log('PASS: registration sets an HttpOnly session and loads Discovery');
    await command('Page.reload');
    await delay(300);
    await wait(exists('discovery-start-chat'), 'session survives reload');
    await screenshot('discovery');
    console.log('PASS: authenticated session survives browser reload');

    await click('open-profile');
    await wait(exists('profile-start-chat'), 'character profile');
    await click('profile-start-chat');
    await wait(exists('chat-input'), 'chat composer');
    await wait(`!document.querySelector('[data-testid="chat-input"]').disabled`, 'enabled chat composer');
    const text = `Hello, how are you? Test ${randomBytes(3).toString('hex')}`;
    await fill('chat-input', text);
    await click('chat-send');
    await wait(`document.body.innerText.includes(${JSON.stringify(text)})`, 'sent message');
    await wait(`document.body.innerText.includes('Preview chat:') && !document.querySelector('[data-testid="chat-stop"]')`, 'mock reply finished');
    assert(responses.some((r) => r.path.endsWith('/qa/chat') && r.status === 200), 'chat POST must succeed');
    await wait(`!document.querySelector('[data-testid="chat-retry"]')`, 'chat without retry error');
    await screenshot('chat');
    console.log('PASS: profile opens chat; real mock API responds and preview limits are disclosed');

    await click('chat-back');
    await wait(exists('profile-back'), 'return to profile');
    await click('profile-back');
    await wait(exists('discovery-start-chat'), 'return to Discovery');
    const recentId = await evaluate(`document.querySelector('[data-testid^="recent-chat-"]')?.getAttribute('data-testid')`);
    assert(recentId, 'recent chat must be reachable from Discovery');
    await click(recentId);
    await wait(`document.body.innerText.includes(${JSON.stringify(text)})`, 'chat retains session history');
    await click('chat-back');
    console.log('PASS: recent chat reopens the same in-memory conversation');
    await wait(exists('discovery-start-chat'), 'Discovery before saved choice');
    const nameBefore = await evaluate(`document.querySelector('[data-testid="discovery-start-chat"]').getAttribute('aria-label')`);
    await click('action-like');
    await wait(`!!document.querySelector('[data-testid="offer-start-chat"]') || !document.querySelector('[data-testid="action-like"]') || document.querySelector('[data-testid="discovery-start-chat"]')?.getAttribute('aria-label') !== ${JSON.stringify(nameBefore)}`, 'saved Like');
    assert(responses.some((r) => r.path.includes('/me/swipes/') && r.status === 200), 'Like must be saved by API');
    await command('Page.reload');
    await delay(300);
    await wait(exists('sign-out'), 'restored account after Like');
    await wait(`!document.body.innerText.includes('Finding companions') && !document.querySelector('[data-testid="discovery-retry"]')`, 'Discovery loaded after Like');
    const nameAfter = await evaluate(`document.querySelector('[data-testid="discovery-start-chat"]')?.getAttribute('aria-label')`);
    assert.notEqual(nameBefore, nameAfter, 'swiped character must leave queue');
    console.log('PASS: Like is persisted and swiped character stays out after reload');

    await click('sign-out');
    await wait(exists('auth-email'), 'sign-out');
    await fill('auth-email', email);
    await fill('auth-password', password);
    await click('auth-submit');
    await wait(exists('sign-out'), 'sign-in again');
    assert(responses.some((r) => r.path.endsWith('/auth/login') && r.status === 200));
    assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
    console.log('PASS: logout and login work; no browser runtime exceptions');
    console.log('All browser checks passed. One isolated test account was created in the development database.');
  } finally {
    ws?.close();
    chrome.kill('SIGTERM');
    await delay(500);
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
