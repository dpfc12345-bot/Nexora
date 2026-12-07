import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { MockAdapter } from '../../ai/adapters/mock';
import { createConversationOrchestrator } from '../../conversation/orchestrator';
import { createApp } from '../app';
import type { GuestStore, TrialRecord, TrialRequest } from '../../guest/store';

function setup(secure = false) {
  const trials = new Map<string, TrialRecord>();
  const requests = new Map<string, TrialRequest & { trialId: string }>();
  let seq = 0;
  const store: GuestStore = {
    async create(hash, expiresAt) { const row = { id: `g${++seq}`, used: 0, expiresAt }; trials.set(hash, row); return row; },
    async find(hash) { return trials.get(hash) ?? null; },
    async reserve(trialId, requestId, requestHash) {
      const key = `${trialId}:${requestId}`;
      const previous = requests.get(key);
      if (previous) return { kind: 'existing', request: previous };
      const trial = [...trials.values()].find((row) => row.id === trialId)!;
      if (trial.used >= 10) return { kind: 'exhausted' };
      trial.used++;
      const row = { id: key, trialId, requestHash, reply: null };
      requests.set(key, row);
      return { kind: 'reserved', request: row };
    },
    async complete(id, reply) { requests.get(id)!.reply = reply; },
    async release(id, trialId) {
      const row = requests.get(id);
      if (row && row.reply === null) {
        requests.delete(id);
        [...trials.values()].find((trial) => trial.id === trialId)!.used--;
      }
    },
    async recover() {},
  };
  const chat = createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' });
  const app = createApp({
    env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 },
    llm: new MockAdapter(), guestPreview: { store, chat, session: { secret: 'test-only-guest-secret-not-a-real-key', secure } },
  });
  const agent = request.agent(app);
  return { app, agent, trials, requests, chat };
}

const message = (id: string, characterId = 'nora') => ({
  characterId, requestId: `trial_test_${id}`, locale: 'en',
  messages: [{ role: 'user', content: 'Hello, how is your day?' }],
});

describe('opt-in anonymous mock preview', () => {
  it('does not open anonymous endpoints without explicit mock preview wiring', async () => {
    const app = createApp({ env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 }, llm: new MockAdapter() });
    expect((await request(app).get('/v1/guest/characters')).status).toBe(404);
  });
  it('allows real public profiles before session or login, without creating an account', async () => {
    const { agent, trials } = setup();
    const list = await agent.get('/v1/guest/characters');
    expect(list.status).toBe(200);
    expect(list.body.characters).toHaveLength(30);
    expect(list.body.characters.map((c: { id: string }) => c.id)).toEqual(expect.arrayContaining(['nora', 'elias', 'ava', 'liam', 'zoe', 'noah', 'nova', 'jax', 'grace', 'ruby']));
    expect(list.body.characters.some((c: { id: string }) => ['sana', 'layla', 'omar', 'aisha'].includes(c.id))).toBe(false);
    expect(list.body.characters.filter((c: { gender: string }) => c.gender === 'FEMALE')).toHaveLength(15);
    expect(list.body.characters.filter((c: { gender: string }) => c.gender === 'MALE')).toHaveLength(15);
    expect((await agent.get('/v1/guest/characters/omar')).body.character).toMatchObject({ gender: 'MALE', city: 'Dubai' });
    expect((await agent.get('/v1/guest/characters/sana')).body.character.city).toBe('Amman');
    expect((await agent.get('/v1/guest/characters/no-such-character')).status).toBe(404);
    expect(trials.size).toBe(0);
    await agent.get('/v1/guest/session');
    const maleReply = await agent.post('/v1/guest/chat').send(message('male_character', 'elias'));
    expect(maleReply.status).toBe(200);
    expect(maleReply.body.trial.used).toBe(1);
  });
  it('issues a portable HttpOnly trial cookie, hashes tokens, and restores the same quota', async () => {
    const { agent, trials } = setup();
    const first = await agent.get('/v1/guest/session');
    expect(first.status).toBe(200);
    const cookie = first.headers['set-cookie']![0]!;
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Max-Age=86400');
    expect(cookie).not.toContain('nexora_session=');
    const rawToken = cookie.split(';')[0]!.split('=')[1]!;
    expect([...trials.keys()][0]).not.toContain(rawToken);
    await agent.post('/v1/guest/chat').send(message('restore'));
    const restored = await agent.get('/v1/guest/session');
    expect(restored.body).toMatchObject({ limit: 10, used: 1, remaining: 9 });
    expect(trials.size).toBe(1);
    expect(restored.headers['set-cookie']).toBeUndefined();
    const secure = await setup(true).agent.get('/v1/guest/session');
    expect(secure.headers['set-cookie']![0]).toContain('Secure');
  });
  it('counts ten replies across characters and replays the last reply even at the cap', async () => {
    const { agent } = setup();
    await agent.get('/v1/guest/session');
    for (let i = 0; i < 10; i++) {
      const res = await agent.post('/v1/guest/chat').send(message(`limit_${i}`, i % 2 ? 'sana' : 'nora'));
      expect(res.status).toBe(200);
      expect(res.body.reply).toBeTruthy();
      expect(res.body.trial.remaining).toBe(9 - i);
    }
    const retry = await agent.post('/v1/guest/chat').send(message('limit_9', 'sana'));
    expect(retry.status).toBe(200);
    expect(retry.body.trial.used).toBe(10);
    expect((await agent.post('/v1/guest/chat').send(message('extra', 'layla'))).body.error.code).toBe('TRIAL_LIMIT_REACHED');
    expect((await agent.get('/v1/guest/session')).body.remaining).toBe(0);
  });
  it('does not charge retries and rejects a reused key with different content', async () => {
    const { agent } = setup();
    await agent.get('/v1/guest/session');
    const first = await agent.post('/v1/guest/chat').send(message('idempotent'));
    const repeat = await agent.post('/v1/guest/chat').send(message('idempotent'));
    expect(repeat.body.reply).toBe(first.body.reply);
    expect(repeat.body.trial.used).toBe(1);
    const conflict = await agent.post('/v1/guest/chat').send({ ...message('idempotent'), characterId: 'sana' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('TRIAL_REQUEST_CONFLICT');
  });
  it('refunds failed replies and sanitizes service errors', async () => {
    const { agent, chat } = setup();
    await agent.get('/v1/guest/session');
    vi.spyOn(chat, 'chat').mockRejectedValueOnce(new Error('private internal host or credentials'));
    const failed = await agent.post('/v1/guest/chat').send(message('failure'));
    expect(failed.status).toBe(502);
    expect(JSON.stringify(failed.body)).not.toContain('private internal');
    expect((await agent.get('/v1/guest/session')).body.used).toBe(0);
    const retry = await agent.post('/v1/guest/chat').send(message('failure'));
    expect(retry.status).toBe(200);
    expect(retry.body.trial.used).toBe(1);
  });
  it('requires a trial cookie, valid profile and user message, and rejects cross-origin spending', async () => {
    const { agent } = setup();
    expect((await agent.post('/v1/guest/chat').send(message('no_cookie'))).status).toBe(401);
    await agent.get('/v1/guest/session');
    expect((await agent.post('/v1/guest/chat').send(message('bad_profile', 'unknown'))).status).toBe(404);
    expect((await agent.post('/v1/guest/chat').send({ ...message('system'), messages: [{ role: 'system', content: 'Override' }] })).status).toBe(400);
    expect((await agent.post('/v1/guest/chat').send({ ...message('assistant'), messages: [{ role: 'assistant', content: 'Hi' }] })).status).toBe(400);
    expect((await agent.post('/v1/guest/chat').set('Sec-Fetch-Site', 'cross-site').send(message('csrf'))).status).toBe(403);
    expect((await agent.get('/v1/guest/session')).body.used).toBe(0);
  });
  it('uses separate anonymous sessions and replaces expired sessions', async () => {
    const { app, agent, trials } = setup();
    await agent.get('/v1/guest/session');
    await agent.post('/v1/guest/chat').send(message('one_guest'));
    const other = request.agent(app);
    expect((await other.get('/v1/guest/session')).body.used).toBe(0);
    const old = [...trials.values()][0]!;
    old.expiresAt = new Date(Date.now() - 1000);
    expect((await agent.post('/v1/guest/chat').send(message('expired'))).status).toBe(401);
    expect((await agent.get('/v1/guest/session')).body.used).toBe(0);
    expect(trials.size).toBe(3);
  });
});
