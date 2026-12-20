import { mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminUserDetail, AppSettings, AudienceMode, Gender, SwipeAction } from '@nexora/shared';
import { MockAdapter } from '../../ai/adapters/mock';
import type { AdminDataStore } from '../../admin/store';
import type { AuthSessionRecord, AuthStore, AuthUserRecord } from '../../auth/store';
import { allCharacterEntries, allWorldEntries, appContent, appSettings, findCharacter, publishedCharacters, resetContentState, setContentState } from '../../content/state';
import type { ContentStore } from '../../content/store';
import { createApp } from '../app';
import { createInMemoryCreatorStore } from '../../creator/store';
import { publicCards, setPublishedRows } from '../../creator/published';

class MemoryAuthStore implements AuthStore {
  users = new Map<string, AuthUserRecord>();
  sessions = new Map<string, AuthSessionRecord>();
  private n = 1;
  async findUserByEmail(email: string) { return this.users.get(email) ?? null; }
  async createUser(email: string, passwordHash: string) {
    const user: AuthUserRecord = { id: `u${this.n++}`, email, passwordHash, role: 'USER', status: 'ACTIVE' };
    this.users.set(email, user);
    return user;
  }
  byId(id: string) { return [...this.users.values()].find((u) => u.id === id); }
  async createSession(userId: string, tokenHash: string, expiresAt: Date) {
    this.sessions.set(tokenHash, { id: `s${this.n++}`, userId, expiresAt, user: this.byId(userId)! });
  }
  async findSessionByTokenHash(tokenHash: string) {
    const s = this.sessions.get(tokenHash);
    return s ? { ...s, user: this.byId(s.userId)! } : null;
  }
  async deleteSessionByTokenHash(tokenHash: string) { this.sessions.delete(tokenHash); }
  async listSwipedCharacterIds() { return []; }
  async upsertSwipe(_u: string, _c: string, _a: SwipeAction) { return new Date(); }
  async getGender() { return null as Gender | null; }
  async setGender(_u: string, g: Gender | null) { return g; }
  async getAudienceMode() { return null as AudienceMode | null; }
  async setAudienceMode(_u: string, m: AudienceMode | null) { return m; }
}

/** 메모리 콘텐츠 저장소: state 캐시를 직접 갈아 끼운다 */
function memoryContent(): ContentStore {
  const now = () => new Date();
  const snapshot = () => ({ characters: [...allCharacterEntries()], worlds: [...allWorldEntries()], settings: appSettings() });
  return {
    async reload() {},
    async saveCharacter(character, published) {
      const s = snapshot();
      const i = s.characters.findIndex((c) => c.character.id === character.id);
      const entry = { character, published, sortOrder: i >= 0 ? s.characters[i]!.sortOrder : 9999, updatedAt: now() };
      if (i >= 0) s.characters[i] = entry; else s.characters.push(entry);
      setContentState(s);
      return { created: i < 0 };
    },
    async deleteCharacter(id) {
      const s = snapshot();
      const before = s.characters.length;
      s.characters = s.characters.filter((c) => c.character.id !== id);
      setContentState(s);
      return s.characters.length < before;
    },
    async reorderCharacters(ids) {
      const s = snapshot();
      s.characters = s.characters.map((c) => ({ ...c, sortOrder: ids.indexOf(c.character.id) >= 0 ? ids.indexOf(c.character.id) : 9999 }));
      setContentState(s);
    },
    async saveWorld(world, published) {
      const s = snapshot();
      const i = s.worlds.findIndex((w) => w.world.id === world.id);
      const entry = { world, published, sortOrder: i >= 0 ? s.worlds[i]!.sortOrder : 99, updatedAt: now() };
      if (i >= 0) s.worlds[i] = entry; else s.worlds.push(entry);
      setContentState(s);
      return { created: i < 0 };
    },
    async deleteWorld(id) {
      const s = snapshot();
      const before = s.worlds.length;
      s.worlds = s.worlds.filter((w) => w.world.id !== id);
      setContentState(s);
      return s.worlds.length < before;
    },
    async reorderWorlds() {},
    async saveSetting(key, value) {
      const s = snapshot();
      setContentState({ ...s, settings: { ...s.settings, [key]: value } as AppSettings });
    },
  };
}

function memoryAdminData(auth: MemoryAuthStore): AdminDataStore & { audits: string[] } {
  const audits: string[] = [];
  const summary = (u: AuthUserRecord) => ({
    id: u.id, email: u.email, role: u.role ?? 'USER', status: u.status ?? 'ACTIVE', createdAt: new Date(0).toISOString(),
    googleLinked: false, hasPassword: true, credits: 0, swipes: 0,
  });
  return {
    audits,
    async stats() {
      return {
        users: { total: auth.users.size, last7Days: 0, admins: 0, suspended: 0 },
        activity: { swipes7Days: 0, likes7Days: 0, activeSessions: 0 },
        guest: { trials24h: 0, messages24h: 0 },
        credits: { balanceTotal: 0, generations: 0, generationsSucceeded: 0 },
        likesByCharacter: [{ characterId: 'yuna', likes: 3 }],
        signupsByDay: [],
      };
    },
    async listUsers() { return { users: [...auth.users.values()].map(summary), total: auth.users.size }; },
    async getUser(id) {
      const u = auth.byId(id);
      return u ? ({ ...summary(u), gender: null, audienceMode: null, activeSessions: 0, likes: 0, passes: 0, superLikes: 0, mediaGenerations: 0, creditHistory: [] } satisfies AdminUserDetail) : null;
    },
    async updateUser(id, patch) {
      const u = auth.byId(id);
      if (!u) return null;
      Object.assign(u, patch);
      if (patch.status === 'SUSPENDED') for (const [k, s] of auth.sessions) if (s.userId === id) auth.sessions.delete(k);
      return summary(u);
    },
    async grantCredits(id, amount) { return auth.byId(id) ? Math.max(0, amount) : null; },
    async countActiveAdmins() { return [...auth.users.values()].filter((u) => u.role === 'ADMIN' && u.status !== 'SUSPENDED').length; },
    async writeAudit(e) { audits.push(e.action); },
    async listAudit() { return { entries: [], total: audits.length }; },
    async promoteAdmins() { return 0; },
  };
}

async function setup() {
  const auth = new MemoryAuthStore();
  const data = memoryAdminData(auth);
  const uploadsDir = await mkdtemp(path.join(os.tmpdir(), 'justu-uploads-'));
  const creator = createInMemoryCreatorStore();
  const app = createApp({
    creator,
    env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 3 },
    llm: new MockAdapter(0),
    auth: { store: auth, session: { secret: 'test-session-secret-'.repeat(3), secure: false } },
    admin: { content: memoryContent(), data, uploadsDir, adminEmails: ['boss@example.com'], creator },
  });
  const login = async (email: string) => {
    const agent = request.agent(app);
    await agent.post('/v1/auth/register').send({ email, password: 'a-very-long-test-password' });
    return agent;
  };
  return { app, auth, data, uploadsDir, login, creator };
}

const yunaInput = () => ({ character: { ...findCharacter('yuna')!, bio: 'Updated from admin.' }, published: true });

afterEach(() => { resetContentState(); setPublishedRows([]); });

describe('admin API', () => {
  it('requires a signed-in administrator and same-origin requests', async () => {
    const { app, auth, login } = await setup();
    expect((await request(app).get('/v1/admin/me')).status).toBe(401);
    const member = await login('member@example.com');
    expect((await member.get('/v1/admin/me')).status).toBe(403);
    const boss = await login('boss@example.com');
    expect((await boss.get('/v1/admin/me')).body.user.email).toBe('boss@example.com');
    expect((await boss.get('/v1/admin/me').set('sec-fetch-site', 'cross-site')).status).toBe(403);
    auth.users.get('member@example.com')!.role = 'ADMIN';
    expect((await member.get('/v1/admin/me')).status).toBe(200);
  });

  it('edits characters and the app sees the change without an update', async () => {
    const { login, data } = await setup();
    const boss = await login('boss@example.com');
    const saved = await boss.put('/v1/admin/characters/yuna').send(yunaInput());
    expect(saved.status).toBe(200);
    expect(findCharacter('yuna')!.bio).toBe('Updated from admin.');

    await boss.put('/v1/admin/characters/yuna').send({ ...yunaInput(), published: false });
    expect(publishedCharacters().some((c) => c.id === 'yuna')).toBe(false);
    expect(findCharacter('yuna')).toBeDefined(); // 숨겨도 기존 대화는 이어진다

    const fresh = { ...yunaInput().character, id: 'new-hero', name: 'New Hero', videoUrl: 'v1/files/vid-x-0123456789ab.mp4' };
    expect((await boss.put('/v1/admin/characters/new-hero').send({ character: fresh, published: true })).status).toBe(201);
    expect(publishedCharacters().at(-1)?.id).toBe('new-hero');
    expect((await boss.put('/v1/admin/characters/other').send({ character: fresh, published: true })).status).toBe(400);
    expect((await boss.put('/v1/admin/characters/my-x').send({ character: { ...fresh, id: 'my-x' }, published: true })).status).toBe(400);
    expect((await boss.put('/v1/admin/characters/new-hero').send({ character: { ...fresh, age: 12 }, published: true })).status).toBe(400);
    expect((await boss.delete('/v1/admin/characters/new-hero')).status).toBe(204);
    expect(data.audits).toEqual(['character.update', 'character.update', 'character.create', 'character.delete']);
  });

  it('protects worlds that still have characters and validates settings', async () => {
    const { app, login } = await setup();
    const boss = await login('boss@example.com');
    expect((await boss.delete('/v1/admin/worlds/neon-harbor')).status).toBe(409);
    const notice = { enabled: true, tone: 'event', text: { ko: '신규 캐릭터 오픈!', en: 'New characters!' } };
    expect((await boss.put('/v1/admin/settings/notice').send(notice)).status).toBe(200);
    expect((await request(app).get('/v1/content')).body.notice.text.ko).toBe('신규 캐릭터 오픈!');
    expect((await boss.put('/v1/admin/settings/notice').send({ ...notice, linkUrl: 'javascript:alert(1)' })).status).toBe(400);
    expect((await boss.put('/v1/admin/settings/operations').send({ guestTrialLimit: 5 })).status).toBe(200);
    expect(appContent().guestTrialLimit).toBe(5);
    expect((await boss.put('/v1/admin/settings/unknown').send({})).status).toBe(404);
  });

  it('accepts real images and videos only, and serves them back', async () => {
    const { app, login, uploadsDir } = await setup();
    const boss = await login('boss@example.com');
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const up = await boss.post('/v1/admin/uploads').set('content-type', 'image/png').send(png);
    expect(up.status).toBe(201);
    expect(up.body.url).toMatch(/^v1\/files\/img-[a-z0-9]+-[a-f0-9]{12}\.png$/);
    const served = await request(app).get(`/${up.body.url}`);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/png');
    expect((await boss.post('/v1/admin/uploads').set('content-type', 'image/png').send(Buffer.from('<svg/>'))).status).toBe(415);
    expect((await boss.post('/v1/admin/uploads').set('content-type', 'text/html').send('<html>')).status).toBe(415);
    expect((await request(app).get('/v1/files/..%2F.env')).status).toBe(404);
    expect(await readdir(uploadsDir)).toHaveLength(1);
  });

  it('suspends members, keeps one admin, and blocks suspended logins', async () => {
    const { auth, login } = await setup();
    const boss = await login('boss@example.com');
    const member = await login('member@example.com');
    const memberId = auth.users.get('member@example.com')!.id;
    const bossId = auth.users.get('boss@example.com')!.id;
    expect((await boss.patch(`/v1/admin/users/${memberId}`).send({ status: 'SUSPENDED' })).body.status).toBe('SUSPENDED');
    expect((await member.get('/v1/auth/me')).status).toBe(401);
    const relogin = await member.post('/v1/auth/login').send({ email: 'member@example.com', password: 'a-very-long-test-password' });
    expect(relogin.status).toBe(403);
    expect((await boss.patch(`/v1/admin/users/${bossId}`).send({ role: 'USER' })).status).toBe(409);
    expect((await boss.post(`/v1/admin/users/${memberId}/credits`).send({ amount: 100, reason: 'event' })).body.balance).toBe(100);
    expect((await boss.post(`/v1/admin/users/${memberId}/credits`).send({ amount: 0, reason: 'x' })).status).toBe(400);
  });

  it('reviews creator characters: only the version the admin saw, rejections need a reason, approval goes public', async () => {
    const { login, data, creator } = await setup();
    const member = await login('maker@example.com');
    const sheet = { name: '서이준', gender: 'MALE', age: 31, occupation: '카페 사장', personality: '무뚝뚝하지만 세심함', bio: '비 오는 날만 문을 연다' };
    expect((await member.put('/v1/creator/characters/my-review1').send({ data: sheet, publishing: { visibility: 'PUBLIC' } })).status).toBe(200);
    await creator.setStatus({ kind: 'user', id: 'u1' }, 'my-review1', 'PENDING');

    const boss = await login('boss@example.com');
    const queue = await boss.get('/v1/admin/creator?status=PENDING');
    expect(queue.body.characters).toHaveLength(1);
    expect(queue.body.characters[0]).toMatchObject({ id: 'my-review1', version: 1, owner: { kind: 'user' } });
    expect((await member.get('/v1/admin/creator')).status).toBe(403);

    expect((await boss.post('/v1/admin/creator/my-review1/review').send({ status: 'REJECTED', version: 1 })).status).toBe(400);
    expect((await boss.post('/v1/admin/creator/my-review1/review').send({ status: 'PUBLISHED', version: 2 })).status).toBe(409);
    const ok = await boss.post('/v1/admin/creator/my-review1/review').send({ status: 'PUBLISHED', version: 1, rating: 'GENERAL' });
    expect(ok.status).toBe(200);
    expect(ok.body.character.status).toBe('PUBLISHED');
    expect(data.audits).toContain('creator.published');
    expect(publicCards().map((c) => c.id)).toEqual(['my-review1']);

    // 신고 → 어드민 큐 → 내리기 (활동 기록에 남는다)
    const reader = await login('reader@example.com');
    expect((await reader.post('/v1/creator/public/my-review1/report').send({ reason: 'real_person', details: '연예인 이름' })).body).toEqual({ ok: true });
    expect((await member.get('/v1/admin/creator-reports')).status).toBe(403);
    const reports = await boss.get('/v1/admin/creator-reports?status=OPEN');
    expect(reports.body.reports).toHaveLength(1);
    expect(reports.body.reports[0]).toMatchObject({ characterId: 'my-review1', characterName: '서이준', reason: 'real_person', reporter: 'user', openCount: 1 });
    const rid = reports.body.reports[0].id;
    expect((await boss.post(`/v1/admin/creator-reports/${rid}/resolve`).send({ action: 'takedown' })).status).toBe(400);
    expect((await boss.post(`/v1/admin/creator-reports/${rid}/resolve`).send({ action: 'takedown', note: '실존 인물 사칭' })).body).toEqual({ ok: true });
    expect((await boss.post(`/v1/admin/creator-reports/${rid}/resolve`).send({ action: 'dismiss', note: '다시' })).status).toBe(409);
    expect(data.audits).toContain('creator.report.takedown');
    expect(publicCards()).toHaveLength(0);
  });
});
