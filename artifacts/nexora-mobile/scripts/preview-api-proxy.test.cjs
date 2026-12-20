const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { createPreviewApiProxy } = require('./preview-api-proxy.cjs');

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

test('forwards API paths, JSON bodies, and HttpOnly cookies without CORS', async (t) => {
  const upstream = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.writeHead(201, {
      'Content-Type': 'application/json',
      'Set-Cookie': 'test_session=proxy-fixture; HttpOnly; Path=/; SameSite=Lax',
    });
    res.end(JSON.stringify({ path: req.url, method: req.method, body: JSON.parse(body) }));
  });
  t.after(() => upstream.close());
  const upstreamPort = await listen(upstream);
  const proxy = createPreviewApiProxy({ port: upstreamPort });
  const preview = http.createServer((req, res) => proxy(req, res, () => {
    res.writeHead(200);
    res.end('Expo app');
  }));
  t.after(() => preview.close());
  const previewPort = await listen(preview);
  const response = await fetch(`http://127.0.0.1:${previewPort}/api/v1/auth/login?test=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ test: 'payload' }),
  });
  assert.equal(response.status, 201);
  assert.match(response.headers.get('set-cookie'), /HttpOnly/);
  assert.deepEqual(await response.json(), {
    path: '/v1/auth/login?test=1', method: 'POST', body: { test: 'payload' },
  });
  assert.equal(await (await fetch(`http://127.0.0.1:${previewPort}/`)).text(), 'Expo app');
  assert.equal(await (await fetch(`http://127.0.0.1:${previewPort}/api-not-a-route`)).text(), 'Expo app');
});

test('returns a clear 502 when the loopback API is unavailable', async (t) => {
  const closedServer = http.createServer();
  const closedPort = await listen(closedServer);
  await new Promise((resolve) => closedServer.close(resolve));
  const proxy = createPreviewApiProxy({ port: closedPort });
  const preview = http.createServer((req, res) => proxy(req, res, () => res.end()));
  t.after(() => preview.close());
  const port = await listen(preview);
  const response = await fetch(`http://127.0.0.1:${port}/api/v1/auth/me`);
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, 'PREVIEW_API_UNAVAILABLE');
});
