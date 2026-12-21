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
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    const wait = async (expression, label, timeout = 60000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (errors.length) throw new Error(`Runtime failure during ${label}: ${errors.slice(-3).join('\\n').slice(0, 5000)}`);
        if (await evaluate(expression).catch(() => false)) return;
        await delay(250);
      }
      const text = await evaluate('document.body.innerText');
      throw new Error(`Timed out: ${label}. Visible page: ${String(text).slice(0, 1600)}. Runtime errors: ${errors.slice(-3).join('\\n').slice(0, 5000)}`);
    };
    const exists = (id) => `(() => { const e = document.querySelector('[data-testid="${id}"]'); return !!e && e.checkVisibility({ checkVisibilityCSS: true }); })()`;
    const click = async (id) => {
      await wait(exists(id), id);
      await evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center', inline: 'nearest' })`);
      await delay(100);
      await wait(`(() => {
        const e = document.querySelector('[data-testid="${id}"]');
        if (!e) return false;
        // Expo serves actionable-looking SSR markup before React attaches handlers.
        if (!Object.keys(e).some(key => key.startsWith('__reactProps$'))) return false;
        const r = e.getBoundingClientRect();
        const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
        const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
        return e.contains(document.elementFromPoint(x, y));
      })()`, `${id} has an unobstructed touch target`);
      const point = await evaluate(`(() => {
        const e = document.querySelector('[data-testid="${id}"]');
        const r = e.getBoundingClientRect();
        return { x: (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, y: (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2 };
      })()`);
      await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
      await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    };
    const fill = async (id, value) => {
      await wait(exists(id), id);
      await evaluate(`document.querySelector('[data-testid="${id}"]').focus()`);
      await command('Input.insertText', { text: value });
    };
    const firstId = async (prefix) => {
      const selector = `[data-testid^="${prefix}"]`;
      await wait(`!!document.querySelector(${JSON.stringify(selector)})`, prefix);
      return evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('data-testid')`);
    };
    const waitForResponse = async (path, since = 0) => {
      for (let i = 0; i < 120; i++) {
        if (responses.slice(since).some((r) => r.path.endsWith(path) && r.status === 200)) return;
        await delay(250);
      }
      throw new Error(`No successful response for ${path}. Responses: ${JSON.stringify(responses.slice(since))}. Page: ${String(await evaluate('document.body.innerText')).slice(0, 1000)}. Errors: ${errors.join('\\n').slice(0, 2000)}`);
    };
    const screenshot = async (name) => {
      // Wait for the longest card entrance (420ms plus stagger) and local images.
      await delay(650);
      await wait(`[...document.images].filter(e => {
        if (!e.checkVisibility({ checkVisibilityCSS: true })) return false;
        const r = e.getBoundingClientRect();
        // Offscreen lazy images need not load for this viewport's screenshot.
        return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      }).every(e => !e.currentSrc || (e.complete && e.naturalWidth > 0))`, 'loaded screen images', 15000);
      const visibleCopy = await evaluate('document.body.innerText');
      assert(!/NEXORA|Adults?\s+(?:18|only)|18\+|19\+|18 or older|للبالغين\s*(?:فقط|18|19)|19세|18세|19금/.test(visibleCopy), 'screens must use the new brand and have no adult-only notice');
      const { data } = await command('Page.captureScreenshot', { format: 'png' });
      const path = join(tmpdir(), `nexora-${name}.png`);
      await writeFile(path, Buffer.from(data, 'base64'));
      console.log(`Screenshot: ${path}`);
    };
    await command('Page.enable');
    await command('Runtime.enable');
    await command('Network.enable');
    const width = Number(process.argv[3]) || 402;
    const height = Number(process.argv[4]) || 874;
    await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await command('Page.navigate', { url: base });
    if (process.env.JUSTU_ART_ONLY === '1') {
      await require('./verify-character-art.cjs')({ base, command, evaluate, wait, exists, click, screenshot });
      if (process.argv[5]) {
        await require('./verify-regional-web.cjs')({
          base: process.argv[5], command, evaluate, wait, screenshot,
          email: `web-art-${randomBytes(8).toString('hex')}@example.test`, password: randomBytes(20).toString('base64url'),
        });
      }
      assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
      console.log('All character-art browser checks passed.');
      return;
    }
    if (process.env.JUSTU_PEOPLE_ONLY === '1') {
      await require('./verify-people-preview.cjs')({ base, command, evaluate, wait, exists, click, fill });
      assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
      console.log('All real-people browser checks passed; synthetic fixtures removed.');
      return;
    }
    if (process.env.JUSTU_WORLDS_ONLY === '1') {
      await require('./verify-worlds.cjs')({ base, command, evaluate, wait, exists, click, fill, screenshot });
      assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
      console.log('All original-world browser checks passed.');
      return;
    }
    const email = `mobile-${randomBytes(8).toString('hex')}@example.test`;
    const password = randomBytes(20).toString('base64url');
    await require('./verify-audience.cjs')({
      phase: 'guest', base, command, evaluate, wait, exists, click, fill, screenshot, responses, waitForResponse,
    });
    await require('./verify-gender-preferences.cjs')({
      phase: 'guest', base, command, evaluate, wait, exists, click, fill, screenshot, responses, waitForResponse,
    });
    if (process.env.JUSTU_SKIP_WORLDS !== '1') {
      await require('./verify-worlds.cjs')({ base, command, evaluate, wait, exists, click, fill, screenshot });
    }
    await require('./verify-guest-onboarding.cjs')({
      base, email, password, command, evaluate, wait, exists, click, fill, firstId, screenshot, responses, waitForResponse,
    });
    await wait(exists('discover-search'), 'member Discovery after guest conversion');
    const regionalProfiles = await evaluate(`fetch('/api/v1/discovery', { credentials: 'include' }).then(r => {
      if (!r.ok) throw new Error('Catalog request failed');
      return r.json();
    }).then(r => r.characters.map(c => ({ id: c.id, city: c.city, country: c.country, language: c.language, dialect: c.dialect })))`);
    assert(regionalProfiles.some((c) => c.id === 'nora' && c.city === 'New York' && c.country === 'United States' && c.dialect === 'American English'), 'US character profile must come from the API');
    assert(regionalProfiles.some((c) => c.id === 'grace' && c.city === 'Boston' && c.dialect === 'American English'), 'new US profile must come from the API');
    assert(regionalProfiles.some((c) => c.id === 'nova' && c.city === 'Neon Harbor'), 'original illustrated world profile must come from the API');
    assert(!regionalProfiles.some((c) => ['sana', 'layla', 'omar', 'aisha'].includes(c.id)), 'archived Middle East profiles must not be recommended for US launch');
    const initialProfileId = await firstId('open-profile-');
    const characterId = initialProfileId.slice('open-profile-'.length);
    assert(responses.some((r) => r.path.endsWith('/auth/register') && r.status === 201));
    const { cookies } = await command('Network.getCookies', { urls: [base] });
    assert(cookies.some((c) => c.name === 'nexora_session' && c.httpOnly), 'session must be HttpOnly');
    console.log('PASS: registration sets an HttpOnly session and loads Discovery');
    await command('Page.reload');
    await delay(300);
    await wait(exists(initialProfileId), 'session survives reload');
    assert(await evaluate(`(() => {
      const tab = document.querySelector('[data-testid="tab-discover"]');
      const label = [...tab.querySelectorAll('*')].find(e => e.children.length === 0 && e.textContent === 'Discover');
      return !!label && label.getBoundingClientRect().height >= 13.5 && label.getBoundingClientRect().bottom <= tab.getBoundingClientRect().bottom + 1;
    })()`), 'bottom-navigation label must fit its touch target');
    await screenshot('discovery');
    console.log('PASS: authenticated session survives browser reload');

    const initialCount = await evaluate(`document.querySelectorAll('[data-testid^="open-profile-"]').length`);
    assert(initialCount > 1, 'Discover must show multiple real API characters, not one dating card');
    await fill('discover-search', 'no-such-character-unique-query');
    await wait(exists('discover-clear'), 'search empty result');
    await click('discover-clear');
    await wait(exists(initialProfileId), 'clear restores characters');
    const facetId = await evaluate(`document.querySelector('[data-testid^="filter-"]:not([data-testid="filter-all"])')?.getAttribute('data-testid')`);
    assert(facetId, 'real-interest filters must exist');
    await click(facetId);
    await wait(`document.querySelectorAll('[data-testid^="open-profile-"]').length < ${initialCount}`, 'interest filter narrows the list');
    await click('filter-all');
    await wait(`document.querySelectorAll('[data-testid^="open-profile-"]').length === ${initialCount}`, 'all filter restores list');
    await click('tab-chats');
    await wait(exists('chats-empty-discover'), 'honest empty Chats screen');
    await click('chats-empty-discover');
    await wait(exists(initialProfileId), 'empty Chats action returns to Discover');
    console.log('PASS: search, real-data filters, and Chats empty-state navigation work');

    await click(initialProfileId);
    await wait(exists('profile-start-chat'), 'character profile');
    await screenshot('profile');
    await click('profile-start-chat');
    await wait(exists('chat-input'), 'chat composer');
    await wait(`!document.querySelector('[data-testid="chat-input"]').disabled`, 'enabled chat composer');
    await wait(exists('chat-status-line'), 'compact AI/mock/session notice');
    await click('chat-info');
    await wait(exists('chat-info-panel'), 'expanded mock-preview limits');
    assert(await evaluate(`document.body.innerText.includes('saved on this device only')`), 'full preview limits must be available');
    await click('chat-info');
    await screenshot('chat-empty');
    const text = `Hello, how are you? Test ${randomBytes(3).toString('hex')}`;
    const beforeSend = responses.length;
    await fill('chat-input', text);
    await click('chat-send');
    await wait(`document.body.innerText.includes(${JSON.stringify(text)})`, 'sent message');
    await waitForResponse('/qa/chat', beforeSend);
    await wait(`!document.querySelector('[data-testid="chat-stop"]')`, 'mock reply finished');
    await wait(`!document.querySelector('[data-testid="chat-retry"]')`, 'chat without retry error');
    await screenshot('chat');
    console.log('PASS: profile opens chat; real mock API responds and preview limits are disclosed');

    await click('chat-back');
    await wait(exists('profile-back'), 'return to profile');
    await click('profile-back');
    await wait(exists('discover-search'), 'return to Discover');
    await click('tab-chats');
    await wait(exists(`thread-${characterId}`), 'real thread in Chats');
    await screenshot('chats');
    await click(`thread-${characterId}`);
    await wait(`document.body.innerText.includes(${JSON.stringify(text)})`, 'chat retains session history');
    await click('chat-back');
    console.log('PASS: recent chat reopens the same in-memory conversation');
    await click('tab-discover');
    await wait(exists(initialProfileId), 'Discover before saved choice');
    await click(initialProfileId);
    await click('action-like');
    await wait(exists('offer-start-chat'), 'saved Like and working chat offer');
    assert(responses.some((r) => r.path.includes('/me/swipes/') && r.status === 200), 'Like must be saved by API');
    await click('profile-back');
    await wait(exists('discover-search'), 'return from saved profile');
    await wait(`location.pathname === '/'`, 'navigation finishes before reload');
    const beforeReload = responses.length;
    await command('Page.reload');
    await delay(300);
    await wait(exists('discover-search'), 'restored account after Like');
    await waitForResponse('/v1/discovery', beforeReload);
    assert(!(await evaluate(exists(initialProfileId))), 'swiped character must stay out after reload');
    console.log('PASS: Like is persisted and swiped character stays out after reload');

    await click('tab-chats');
    await wait(exists('chats-empty-discover'), 'session-only chat resets honestly after reload');
    await click('tab-account');
    await wait(exists('account-email'), 'real Account screen');
    assert.equal(await evaluate(`document.querySelector('[data-testid="account-email"]').textContent`), email);
    const verifyCreatorCenter = require('./verify-creator-center.cjs');
    await verifyCreatorCenter({ ar: false, command, evaluate, wait, exists, click, screenshot });
    await click('account-lang-ar');
    await wait(`document.body.innerText.includes('الحساب')`, 'Arabic account and tabs');
    assert(await evaluate(`document.querySelector('[data-testid="tab-discover"]').getBoundingClientRect().x > document.querySelector('[data-testid="tab-account"]').getBoundingClientRect().x`), 'Arabic tab order must run right to left');
    await screenshot('account-arabic');
    await verifyCreatorCenter({ ar: true, command, evaluate, wait, exists, click, screenshot });
    await click('account-lang-en');
    await require('./verify-audience.cjs')({
      phase: 'member', base, command, evaluate, wait, exists, click, fill, screenshot, responses, waitForResponse,
    });
    await require('./verify-gender-preferences.cjs')({
      phase: 'member', base, command, evaluate, wait, exists, click, fill, screenshot, responses, waitForResponse,
    });
    await click('sign-out');
    await wait(`location.pathname === '/' && (${exists('discover-search')})`, 'sign-out returns to guest browsing, not a login wall');
    await wait(exists('brand-mark-pink'), 'logout restores separate unset guest logo, not previous account blue');
    await click('tab-chats');
    await wait(exists('chats-empty-discover'), 'logout clears member conversations before guest reuse');
    await click('chats-empty-discover');
    await click('guest-sign-in');
    await wait(exists('auth-email'), 'voluntary sign-in');
    await fill('auth-email', email);
    await fill('auth-password', password);
    await click('auth-submit');
    await wait(exists('discover-search'), 'sign-in again');
    await wait(exists('brand-mark-blue'), 'login restores own account logo');
    assert(responses.some((r) => r.path.endsWith('/auth/login') && r.status === 200));
    assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
    console.log('PASS: Account, Arabic language, logout and login work; no browser runtime exceptions');
    if (process.argv[5]) {
      await require('./verify-regional-web.cjs')({
        base: process.argv[5], command, evaluate, wait, screenshot,
        email: `web-${randomBytes(8).toString('hex')}@example.test`, password,
      });
      assert.equal(errors.length, 0, `unexpected runtime exceptions: ${errors.join(', ')}`);
    }
    console.log(`All browser checks passed. ${process.argv[5] ? 'Two isolated test accounts were' : 'One isolated test account was'} created in the development database.`);
  } finally {
    ws?.close();
    chrome.kill('SIGTERM');
    await delay(500);
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
