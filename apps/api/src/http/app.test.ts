import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MockAdapter } from '../ai/adapters/mock';
import { createApp } from './app';
import { isInternalAddress } from '@nexora/shared';

const baseEnv = { NODE_ENV: 'test', QA_CHAT_ENABLED: true, QA_CHAT_RATE_LIMIT_PER_MIN: 3 } as const;

describe('isInternalAddress', () => {
  it.each([
    ['127.0.0.1', true],
    ['::1', true],
    ['::ffff:192.168.0.12', true],
    ['10.1.2.3', true],
    ['172.16.0.1', true],
    ['172.31.255.255', true],
    ['172.32.0.1', false],
    ['192.169.0.1', false],
    ['8.8.8.8', false],
    ['fd12:3456::1', true],
    ['2001:4860::8888', false],
    [undefined, false],
  ])('%s → %s', (ip, expected) => {
    expect(isInternalAddress(ip)).toBe(expected);
  });
});

describe('API app', () => {
  it('GET /health', async () => {
    const app = createApp({ env: baseEnv, llm: new MockAdapter(0) });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', llm: { adapter: 'mock' } });
  });

  it('POST /v1/qa/chat returns a JSON reply', async () => {
    const app = createApp({ env: baseEnv, llm: new MockAdapter(0) });
    const res = await request(app)
      .post('/v1/qa/chat')
      .send({ messages: [{ role: 'user', content: 'مرحبا' }] });
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe('[mock] مرحبا');
    expect(typeof res.body.latencyMs).toBe('number');
  });

  it('POST /v1/qa/chat streams SSE events', async () => {
    const app = createApp({ env: baseEnv, llm: new MockAdapter(0) });
    const res = await request(app)
      .post('/v1/qa/chat')
      .send({ messages: [{ role: 'user', content: 'hello there' }], stream: true });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.text).toContain('event: delta');
    expect(res.text).toContain('event: done');
  });

  it('validates the request body', async () => {
    const app = createApp({ env: baseEnv, llm: new MockAdapter(0) });
    const res = await request(app).post('/v1/qa/chat').send({ messages: [] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  it('rate limits per client', async () => {
    const app = createApp({ env: baseEnv, llm: new MockAdapter(0) });
    const body = { messages: [{ role: 'user', content: 'x' }] };
    for (let i = 0; i < 3; i++)
      expect((await request(app).post('/v1/qa/chat').send(body)).status).toBe(200);
    expect((await request(app).post('/v1/qa/chat').send(body)).status).toBe(429);
  });

  it('does not mount the QA chat route when disabled', async () => {
    const app = createApp({ env: { ...baseEnv, QA_CHAT_ENABLED: false }, llm: new MockAdapter(0) });
    const res = await request(app)
      .post('/v1/qa/chat')
      .send({ messages: [{ role: 'user', content: 'x' }] });
    expect(res.status).toBe(404);
  });
});
