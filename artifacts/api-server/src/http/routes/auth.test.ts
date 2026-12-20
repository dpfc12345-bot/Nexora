import { compare } from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AudienceMode, Gender, SwipeAction } from '@nexora/shared';
import { MockAdapter } from '../../ai/adapters/mock';
import { createApp } from '../app';
import type { AuthSessionRecord, AuthStore, AuthUserRecord } from '../../auth/store';

class MemoryAuthStore implements AuthStore {
  users = new Map<string, AuthUserRecord>();
  sessions = new Map<string, AuthSessionRecord>();
  swipes = new Map<string, SwipeAction>();
  genders = new Map<string, Gender | null>();
  audiences = new Map<string, AudienceMode | null>();
  async getAudienceMode(userId: string) { return this.audiences.get(userId) ?? null; }
  async setAudienceMode(userId: string, mode: AudienceMode | null) { this.audiences.set(userId, mode); return mode; }
  async getGender(userId: string) { return this.genders.get(userId) ?? null; }
  async setGender(userId: string, gender: Gender | null) { this.genders.set(userId, gender); return gender; }
  private nextId = 1;

  async findUserByEmail(email: string) {
    return this.users.get(email) ?? null;
  }

  async createUser(email: string, passwordHash: string) {
    const user = { id: `user-${this.nextId++}`, email, passwordHash };
    if (this.users.has(email)) {
      throw Object.assign(new Error('unique'), { code: 'P2002' });
    }
    this.users.set(email, user);
    return user;
  }

  async createSession(userId: string, tokenHash: string, expiresAt: Date) {
    const user = [...this.users.values()].find((candidate) => candidate.id === userId);
    if (!user) throw new Error('missing user');
    this.sessions.set(tokenHash, {
      id: `session-${this.nextId++}`,
      userId,
      expiresAt,
      user: { id: user.id, email: user.email },
    });
  }

  async findSessionByTokenHash(tokenHash: string) {
    return this.sessions.get(tokenHash) ?? null;
  }

  async deleteSessionByTokenHash(tokenHash: string) {
    this.sessions.delete(tokenHash);
  }

  async listSwipedCharacterIds(userId: string) {
    return [...this.swipes.keys()]
      .filter((key) => key.startsWith(`${userId}:`))
      .map((key) => key.slice(userId.length + 1));
  }

  async upsertSwipe(userId: string, characterId: string, action: SwipeAction) {
    this.swipes.set(`${userId}:${characterId}`, action);
    return new Date('2026-12-04T00:00:00.000Z');
  }
}

function createTestApp(store = new MemoryAuthStore()) {
  return {
    app: createApp({
      env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 3 },
      llm: new MockAdapter(0),
      auth: { store, session: { secret: 'test-session-secret-'.repeat(3), secure: false } },
    }),
    store,
  };
}

const credentials = { email: 'Mina@example.com', password: 'a-very-long-test-password' };

describe('portable auth and discovery routes', () => {
  it('persists content mode privately without changing gender or other accounts', async () => {
    const { app } = createTestApp();
    expect((await request(app).get('/v1/me/audience')).status).toBe(401);
    expect((await request(app).put('/v1/me/audience').send({ mode: 'FOR_HIM' })).status).toBe(401);
    const first = request.agent(app);
    const registered = await first.post('/v1/auth/register').send(credentials);
    expect(registered.body.user).not.toHaveProperty('audienceMode');
    expect((await first.get('/v1/me/audience')).body).toEqual({ mode: null });
    await first.put('/v1/me/preferences').send({ gender: 'FEMALE' });
    const saved = await first.put('/v1/me/audience').send({ mode: 'FOR_HIM' });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ mode: 'FOR_HIM' });
    expect(saved.headers['cache-control']).toBe('no-store');
    expect((await first.get('/v1/me/preferences')).body.gender).toBe('FEMALE');
    const second = request.agent(app);
    await second.post('/v1/auth/register').send({ ...credentials, email: 'audience-second@example.com' });
    expect((await second.get('/v1/me/audience')).body.mode).toBeNull();
    await second.put('/v1/me/audience').send({ mode: 'FOR_HER' });
    await first.post('/v1/auth/logout');
    await first.post('/v1/auth/login').send(credentials);
    expect((await first.get('/v1/me/audience')).body.mode).toBe('FOR_HIM');
    await first.put('/v1/me/preferences').send({ gender: 'MALE' });
    expect((await first.get('/v1/me/audience')).body.mode).toBe('FOR_HIM');
    expect((await first.put('/v1/me/audience').send({ mode: null })).body.mode).toBeNull();
    expect((await second.get('/v1/me/audience')).body.mode).toBe('FOR_HER');
  });

  it('rejects malformed and cross-origin content-mode updates', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    await agent.post('/v1/auth/register').send(credentials);
    for (const body of [{}, { mode: 'MALE' }, { mode: true }, { mode: 'FOR_HIM', userId: 'other' }, { mode: 'FOR_HER', gender: 'FEMALE' }]) {
      expect((await agent.put('/v1/me/audience').send(body)).status).toBe(400);
    }
    for (const site of ['same-site', 'cross-site']) {
      expect((await agent.put('/v1/me/audience').set('Sec-Fetch-Site', site).send({ mode: 'FOR_HIM' })).status).toBe(403);
    }
    expect((await agent.put('/v1/me/audience').type('text').send('FOR_HIM')).status).toBe(415);
    expect((await agent.get('/v1/me/audience')).body.mode).toBeNull();
  });
  it('keeps optional viewer gender private, persistent and isolated per account', async () => {
    const { app, store } = createTestApp();
    expect((await request(app).get('/v1/me/preferences')).status).toBe(401);
    expect((await request(app).put('/v1/me/preferences').send({ gender: 'MALE' })).status).toBe(401);
    const first = request.agent(app);
    const register = await first.post('/v1/auth/register').send(credentials);
    expect(register.status).toBe(201);
    expect(register.body.user).not.toHaveProperty('gender');
    expect((await first.get('/v1/me/preferences')).body).toEqual({ gender: null });
    const saved = await first.put('/v1/me/preferences').send({ gender: 'MALE' });
    expect(saved.status).toBe(200);
    expect(saved.headers['cache-control']).toBe('no-store');
    expect(saved.body).toEqual({ gender: 'MALE' });
    const second = request.agent(app);
    await second.post('/v1/auth/register').send({ ...credentials, email: 'second@example.com' });
    expect((await second.get('/v1/me/preferences')).body).toEqual({ gender: null });
    await second.put('/v1/me/preferences').send({ gender: 'FEMALE' });
    expect((await first.get('/v1/me/preferences')).body.gender).toBe('MALE');
    await first.post('/v1/auth/logout');
    await first.post('/v1/auth/login').send(credentials);
    expect((await first.get('/v1/me/preferences')).body.gender).toBe('MALE');
    expect((await first.put('/v1/me/preferences').send({ gender: null })).status).toBe(200);
    expect((await first.get('/v1/me/preferences')).body.gender).toBeNull();
    expect(store.genders.size).toBe(2);
  });
  it('rejects invalid or cross-site preference writes without changing the account', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    await agent.post('/v1/auth/register').send(credentials);
    for (const body of [{}, { gender: 'GUESS' }, { gender: 'MALE', userId: 'someone-else' }, { gender: 'FEMALE', passwordHash: 'override' }]) {
      expect((await agent.put('/v1/me/preferences').send(body)).status).toBe(400);
    }
    expect((await agent.put('/v1/me/preferences').set('Sec-Fetch-Site', 'same-site').send({ gender: 'MALE' })).status).toBe(403);
    expect((await agent.get('/v1/me/preferences')).body.gender).toBeNull();
  });
  it('registers with a bcrypt hash and a HttpOnly cookie session', async () => {
    const { app, store } = createTestApp();
    const response = await request(app).post('/v1/auth/register').send(credentials);
    const user = store.users.get('mina@example.com');
    const cookie = response.headers['set-cookie']?.[0] ?? '';

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ email: 'mina@example.com' });
    expect(user?.passwordHash).not.toBe(credentials.password);
    expect(await compare(credentials.password, user?.passwordHash ?? '')).toBe(true);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(response.body).not.toHaveProperty('token');
    expect([...store.sessions.keys()][0]).not.toBe(cookie.split(';')[0]?.split('=')[1]);
  });

  it('rejects weak passwords and duplicate email addresses', async () => {
    const { app } = createTestApp();
    expect(
      (await request(app).post('/v1/auth/register').send({ email: 'mina@example.com', password: 'short' }))
        .status,
    ).toBe(400);
    expect((await request(app).post('/v1/auth/register').send(credentials)).status).toBe(201);
    expect((await request(app).post('/v1/auth/register').send(credentials)).status).toBe(409);
  });

  it('logs in, resolves the cookie session, and revokes it on logout', async () => {
    const { app } = createTestApp();
    await request(app).post('/v1/auth/register').send(credentials);
    const login = await request(app)
      .post('/v1/auth/login')
      .send({ ...credentials, email: credentials.email.toLowerCase() });
    const cookie = login.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    expect(login.status).toBe(200);
    expect((await request(app).get('/v1/auth/me').set('Cookie', cookie)).body.user.email).toBe(
      'mina@example.com',
    );
    expect((await request(app).post('/v1/auth/logout').set('Cookie', cookie).send({})).status).toBe(
      204,
    );
    expect((await request(app).get('/v1/auth/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('returns the same login error for unknown emails and incorrect passwords', async () => {
    const { app } = createTestApp();
    const unknown = await request(app)
      .post('/v1/auth/login')
      .send({ email: 'nobody@example.com', password: credentials.password });
    await request(app).post('/v1/auth/register').send(credentials);
    const incorrect = await request(app)
      .post('/v1/auth/login')
      .send({ email: credentials.email, password: 'a-different-long-password' });

    expect(unknown.status).toBe(401);
    expect(incorrect.status).toBe(401);
    expect(unknown.body.error.code).toBe(incorrect.body.error.code);
  });

  it('persists Like/Pass per user; the home list keeps everyone, the swipe list knows who was swiped', async () => {
    const { app } = createTestApp();
    const register = await request(app).post('/v1/auth/register').send(credentials);
    const cookie = register.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    const initial = await request(app).get('/v1/discovery').set('Cookie', cookie);
    expect(initial.status).toBe(200);
    expect(initial.body.characters.length).toBeGreaterThan(0);
    const swipe = await request(app)
      .put('/v1/me/swipes/nora')
      .set('Cookie', cookie)
      .send({ action: 'LIKE' });
    const after = await request(app).get('/v1/discovery').set('Cookie', cookie);

    expect(swipe.body).toMatchObject({ characterId: 'nora', action: 'LIKE' });
    expect(after.body.characters.length).toBe(initial.body.characters.length);
    const swiped = await request(app).get('/v1/me/swipes').set('Cookie', cookie);
    expect(swiped.body).toEqual({ characterIds: ['nora'] });
  });

  it('requires authentication and rejects unknown profiles or invalid actions', async () => {
    const { app } = createTestApp();
    expect((await request(app).get('/v1/discovery')).status).toBe(401);
    const register = await request(app).post('/v1/auth/register').send(credentials);
    const cookie = register.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    expect(
      (await request(app).put('/v1/me/swipes/unknown').set('Cookie', cookie).send({ action: 'LIKE' }))
        .status,
    ).toBe(404);
    expect(
      (await request(app).put('/v1/me/swipes/nora').set('Cookie', cookie).send({ action: 'MAYBE' }))
        .status,
    ).toBe(400);
  });
});

describe('google login', () => {
  const config = { clientId: 'client-123', clientSecret: 'secret-xyz', redirectUri: 'https://justu.test/api/v1/auth/google/callback' };
  const idToken = (claims: Record<string, unknown>) =>
    `h.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'client-123', exp: Math.floor(Date.now() / 1000) + 600, ...claims })).toString('base64url')}.s`;

  function googleApp(claims: Record<string, unknown>, enabled = true) {
    const store = new MemoryAuthStore();
    const seenBodies: string[] = [];
    const fakeFetch = (async (_url: unknown, init?: { body?: unknown }) => {
      seenBodies.push(String(init?.body));
      return new Response(JSON.stringify({ id_token: idToken(claims) }), { status: 200 });
    }) as typeof fetch;
    const users = {
      async upsertGoogleUser({ email }: { sub: string; email: string }) {
        const existing = await store.findUserByEmail(email);
        return existing ?? store.createUser(email, '');
      },
    };
    const app = createApp({
      env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 3 },
      llm: new MockAdapter(0),
      auth: { store, session: { secret: 'test-session-secret-'.repeat(3), secure: false } },
      google: { config: enabled ? config : null, users, fetch: fakeFetch },
    });
    return { app, store, seenBodies };
  }

  async function startLogin(app: ReturnType<typeof createApp>, returnTo = '/auth?next=chat&characterId=yuna') {
    const start = await request(app).get(`/v1/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`);
    const location = new URL(start.headers.location ?? "");
    const stateCookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    return { start, location, stateCookie, state: location.searchParams.get('state')! };
  }

  it('reports whether google login is configured', async () => {
    expect((await request(googleApp({}).app).get('/v1/auth/google/status')).body).toEqual({ enabled: true });
    expect((await request(googleApp({}, false).app).get('/v1/auth/google/status')).body).toEqual({ enabled: false });
  });

  it('signs in with a verified google account and returns to the app path', async () => {
    const { app, store, seenBodies } = googleApp({ sub: 'g-1', email: 'Mina@Gmail.com', email_verified: true });
    const { location, stateCookie, state } = await startLogin(app);
    expect(location.origin).toBe('https://accounts.google.com');
    expect(location.searchParams.get('client_id')).toBe('client-123');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');

    const callback = await request(app).get(`/v1/auth/google/callback?code=abc&state=${state}`).set('Cookie', stateCookie);
    expect(callback.status).toBe(303);
    expect(callback.headers.location).toBe('/auth?next=chat&characterId=yuna');
    expect(seenBodies[0]).toContain('code_verifier=');
    const session = (callback.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('nexora_session='))!;
    const me = await request(app).get('/v1/auth/me').set('Cookie', session.split(';')[0]!);
    expect(me.body.user.email).toBe('mina@gmail.com');
    expect(store.users.size).toBe(1);
  });

  it('rejects a forged state, unverified email, wrong audience, and external return paths', async () => {
    const ok = googleApp({ sub: 'g-1', email: 'a@b.com', email_verified: true });
    const { stateCookie } = await startLogin(ok.app);
    const forged = await request(ok.app).get('/v1/auth/google/callback?code=abc&state=other').set('Cookie', stateCookie);
    expect(forged.headers.location).toContain('authError=google');

    for (const claims of [{ sub: 'g', email: 'a@b.com', email_verified: false }, { sub: 'g', email: 'a@b.com', email_verified: true, aud: 'someone-else' }]) {
      const { app, store } = googleApp(claims);
      const s = await startLogin(app);
      const res = await request(app).get(`/v1/auth/google/callback?code=abc&state=${s.state}`).set('Cookie', s.stateCookie);
      expect(res.headers.location).toContain('authError=google');
      expect(store.sessions.size).toBe(0);
    }

    const external = await startLogin(ok.app, 'https://evil.example/');
    const res = await request(ok.app).get(`/v1/auth/google/callback?code=abc&state=${external.state}`).set('Cookie', external.stateCookie);
    expect(res.headers.location).toBe('/');
    expect((await startLogin(ok.app, '//evil.example')).start.status).toBe(303);
  });

  it('does not let a google-only account sign in with an empty password', async () => {
    const { app, store } = googleApp({ sub: 'g-1', email: 'g@b.com', email_verified: true });
    await store.createUser('g@b.com', '');
    const res = await request(app).post('/v1/auth/login').send({ email: 'g@b.com', password: 'a-very-long-test-password' });
    expect(res.status).toBe(401);
  });
});
