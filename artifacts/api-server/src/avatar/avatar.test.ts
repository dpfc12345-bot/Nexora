import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../http/middleware';
import { avatarRouter, type AvatarRouteConfig } from './routes';
import { LimitExceededError, UsageLedger } from './usage-ledger';

const ADMIN = 'qa-admin-token-0123456789abcdef';

function app(
  cfg: Partial<AvatarRouteConfig> = {},
  ledger = new UsageLedger({ sessionMaxSeconds: 30, dailyMaxSeconds: 100 }),
) {
  const a = express();
  a.use(express.json());
  a.use(
    '/avatar',
    avatarRouter(ledger, {
      mode: 'mock',
      provider: 'none',
      estUsdPerMinute: 0,
      adminToken: ADMIN,
      ...cfg,
    }),
  );
  a.use(errorHandler);
  return { a, ledger };
}

const speech = (over: Record<string, unknown> = {}) => ({
  messageId: 'm1',
  lang: 'en',
  chars: 40,
  seconds: 4,
  cached: false,
  ...over,
});

describe('UsageLedger', () => {
  it('accumulates usage and counts cached replays as free', () => {
    const l = new UsageLedger({ sessionMaxSeconds: 60, dailyMaxSeconds: 600 });
    const s = l.start('live', 'vendor');
    l.recordSpeech(s.id, { chars: 60, seconds: 30, cached: false, lang: 'en', estUsdPerMinute: 1 });
    l.recordSpeech(s.id, { chars: 60, seconds: 30, cached: true, lang: 'en', estUsdPerMinute: 1 });
    expect(s.usage).toMatchObject({ clips: 1, cachedReplays: 1, chars: 60, seconds: 60 });
    expect(s.usage.estUsd).toBeCloseTo(0.5);
    expect(l.summary().today.estUsd).toBeCloseTo(0.5);
  });

  it('enforces the per-session limit', () => {
    const l = new UsageLedger({ sessionMaxSeconds: 10, dailyMaxSeconds: 600 });
    const s = l.start('mock', 'mock-browser');
    l.recordSpeech(s.id, { chars: 1, seconds: 10, cached: false, lang: 'ar', estUsdPerMinute: 0 });
    expect(() =>
      l.recordSpeech(s.id, { chars: 1, seconds: 1, cached: false, lang: 'ar', estUsdPerMinute: 0 }),
    ).toThrow(LimitExceededError);
  });

  it('enforces the daily limit across sessions', () => {
    const l = new UsageLedger({ sessionMaxSeconds: 100, dailyMaxSeconds: 15 });
    const a = l.start('mock', 'm');
    l.recordSpeech(a.id, { chars: 1, seconds: 15, cached: false, lang: 'en', estUsdPerMinute: 0 });
    const b = l.start('mock', 'm');
    expect(() =>
      l.recordSpeech(b.id, { chars: 1, seconds: 1, cached: false, lang: 'en', estUsdPerMinute: 0 }),
    ).toThrow(/daily/);
  });
});

describe('avatar routes', () => {
  it('starts a mock session for anyone, records speech, ends', async () => {
    const { a } = app();
    const start = await request(a).post('/avatar/sessions').send({ mode: 'mock' });
    expect(start.status).toBe(201);
    const id = start.body.sessionId;
    const sp = await request(a).post(`/avatar/sessions/${id}/speech`).send(speech());
    expect(sp.status).toBe(200);
    expect(sp.body.remainingSeconds).toBe(26);
    expect((await request(a).post(`/avatar/sessions/${id}/end`)).status).toBe(200);
    expect((await request(a).post(`/avatar/sessions/${id}/speech`).send(speech())).status).toBe(
      404,
    );
  });

  it('returns 409 and closes the session when the limit is hit', async () => {
    const { a } = app();
    const id = (await request(a).post('/avatar/sessions').send({})).body.sessionId;
    await request(a)
      .post(`/avatar/sessions/${id}/speech`)
      .send(speech({ seconds: 30 }));
    const over = await request(a).post(`/avatar/sessions/${id}/speech`).send(speech());
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('SESSION_LIMIT');
  });

  it('live mode is admin-only', async () => {
    const { a } = app({ mode: 'live', provider: 'none' });
    expect((await request(a).post('/avatar/sessions').send({ mode: 'live' })).status).toBe(403);
    const wrong = await request(a)
      .post('/avatar/sessions')
      .set('x-qa-admin-token', 'wrong-token-wrong-token-xx')
      .send({ mode: 'live' });
    expect(wrong.status).toBe(403);
  });

  it('live mode with admin token but no provider → 501 (no paid API is ever called)', async () => {
    const { a } = app({ mode: 'live', provider: 'none' });
    const res = await request(a)
      .post('/avatar/sessions')
      .set('x-qa-admin-token', ADMIN)
      .send({ mode: 'live' });
    expect(res.status).toBe(501);
    expect(res.body.error.code).toBe('LIVE_NOT_CONFIGURED');
  });

  it('config reports admin status without exposing the token', async () => {
    const { a } = app();
    const res = await request(a).get('/avatar/config').set('x-qa-admin-token', ADMIN);
    expect(res.body).toMatchObject({
      mode: 'mock',
      provider: 'none',
      liveConfigured: false,
      isAdmin: true,
    });
    expect(JSON.stringify(res.body)).not.toContain(ADMIN);
  });

  it('rejects malformed speech records', async () => {
    const { a } = app();
    const id = (await request(a).post('/avatar/sessions').send({})).body.sessionId;
    const res = await request(a).post(`/avatar/sessions/${id}/speech`).send({ seconds: -1 });
    expect(res.status).toBe(400);
  });
});
