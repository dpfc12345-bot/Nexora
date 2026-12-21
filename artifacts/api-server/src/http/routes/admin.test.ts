import { mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminUserDetail, AppSettings, AudienceMode, Gender, SwipeAction } from '@nexora/shared';
import { MockAdapter } from '../../ai/adapters/mock';
import type { LlmAdapter } from '../../ai/types';
import type { MediaDependencies } from '../../media/routes';
import { coverPrefix } from './worlds';
import type { AdminDataStore } from '../../admin/store';
import type { AuthSessionRecord, AuthStore, AuthUserRecord } from '../../auth/store';
import { allCharacterEntries, allWorldEntries, appContent, appSettings, findCharacter, publishedCharacters, resetContentState, setContentState } from '../../content/state';
import type { ContentStore } from '../../content/store';
import { createApp } from '../app';
import { createInMemoryCreatorStore } from '../../creator/store';
import { publicCards, refreshPublished, setAuthorSource, setPublishedRows } from '../../creator/published';
import { createInMemoryAuthorStore } from '../../authors/store';
import { createInMemoryShortStore } from '../../shorts/store';
import { createInMemoryVideoJobStore } from '../../video/store';
import { createInMemoryAssetUseStore } from '../../usage/store';
import { characterUses, startAssetLedger, worldUses } from '../../usage/ledger';
import { createInMemoryUserWorldStore } from '../../worlds/store';
import { playableWorldId, refreshUserWorlds, setUserWorldRows } from '../../worlds/cache';
import { characterPersona } from '../../conversation/persona/character';
import { createConversationOrchestrator } from '../../conversation/orchestrator';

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

async function setup(extra: { media?: MediaDependencies; llm?: LlmAdapter; autoPublish?: boolean } = {}) {
  const auth = new MemoryAuthStore();
  const data = memoryAdminData(auth);
  const uploadsDir = await mkdtemp(path.join(os.tmpdir(), 'justu-uploads-'));
  const creator = createInMemoryCreatorStore();
  const authors = createInMemoryAuthorStore();
  setAuthorSource(authors);
  const videoJobs = createInMemoryVideoJobStore();
  const shorts = createInMemoryShortStore({ promptOf: () => 'final prompt', emailOf: (id) => auth.byId(id)?.email ?? '' });
  const ledger = createInMemoryAssetUseStore();
  const worlds = createInMemoryUserWorldStore((id) => auth.byId(id)?.email ?? '');
  const app = createApp({
    creator, authors, shorts: { store: shorts, videoJobs, ...(extra.autoPublish ? { autoPublish: true } : {}) }, worlds,
    env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 3 },
    llm: extra.llm ?? new MockAdapter(0),
    ...(extra.media ? { media: extra.media } : {}),
    auth: { store: auth, session: { secret: 'test-session-secret-'.repeat(3), secure: false } },
    admin: { content: memoryContent(), data, uploadsDir, adminEmails: ['boss@example.com'], creator, authors, shorts, worlds },
  });
  const login = async (email: string) => {
    const agent = request.agent(app);
    await agent.post('/v1/auth/register').send({ email, password: 'a-very-long-test-password' });
    return agent;
  };
  return { app, auth, data, uploadsDir, login, creator, authors, shorts, videoJobs, ledger, worlds };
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

describe('author pages and follow', () => {
  const sheet = { name: '강도현', gender: 'MALE', age: 29, occupation: 'CEO', personality: '냉철함', bio: '후계자' };
  afterEach(() => { setPublishedRows([]); setAuthorSource(null); });

  it('members create an author page; guests and signed-out visitors can only read', async () => {
    const { app, login } = await setup();
    expect((await request(app).get('/v1/authors/me')).status).toBe(401);
    expect((await request(app).put('/v1/authors/me').send({ name: '달빛작가' })).status).toBe(401);
    const ann = await login('ann@example.com');
    expect((await ann.get('/v1/authors/me')).body).toEqual({ author: null });
    expect((await ann.put('/v1/authors/me').send({ name: 'a' })).status).toBe(400);
    const saved = await ann.put('/v1/authors/me').send({ name: '달빛작가', bio: '로맨스와 미스터리를 씁니다' });
    expect(saved.status).toBe(200);
    const id = saved.body.author.id as string;
    expect(saved.body.author).toMatchObject({ name: '달빛작가', followers: 0, hidden: false });
    // 다시 저장해도 같은 페이지 (주소가 바뀌지 않는다)
    expect((await ann.put('/v1/authors/me').send({ name: '달빛' })).body.author.id).toBe(id);
    const page = await request(app).get(`/v1/authors/${id}`);
    expect(page.body.author).toMatchObject({ id, name: '달빛', followers: 0, following: false, mine: false, characters: [] });
    expect(JSON.stringify(page.body)).not.toMatch(/ann@example|"userId"/);
    expect((await ann.get(`/v1/authors/${id}`)).body.author.mine).toBe(true);
  });

  it('refuses author names that use a real person or suggest a minor', async () => {
    const { login } = await setup();
    const ann = await login('ann@example.com');
    const real = await ann.put('/v1/authors/me').send({ name: '카리나 공식' });
    expect([real.status, real.body.error.code]).toEqual([422, 'AUTHOR_REAL_PERSON_BLOCKED']);
    const minor = await ann.put('/v1/authors/me').send({ name: '달빛작가', bio: '저는 중학생이에요' });
    expect([minor.status, minor.body.error.code]).toEqual([422, 'AUTHOR_MINOR_BLOCKED']);
    expect((await ann.get('/v1/authors/me')).body.author).toBeNull();
  });

  it('follow counts once per member, not for yourself, and shows on the page and in my following list', async () => {
    const { app, login } = await setup();
    const ann = await login('ann@example.com');
    const id = (await ann.put('/v1/authors/me').send({ name: '달빛작가' })).body.author.id as string;
    expect((await request(app).post(`/v1/authors/${id}/follow`)).status).toBe(401);
    expect((await ann.post(`/v1/authors/${id}/follow`)).status).toBe(409);
    const bob = await login('bob@example.com');
    expect((await bob.post(`/v1/authors/${id}/follow`)).body).toEqual({ following: true, followers: 1 });
    expect((await bob.post(`/v1/authors/${id}/follow`)).body).toEqual({ following: true, followers: 1 });
    expect((await bob.get(`/v1/authors/${id}`)).body.author).toMatchObject({ following: true, followers: 1 });
    expect((await bob.get('/v1/authors/following')).body.authors).toEqual([{ id, name: '달빛작가', followers: 1 }]);
    expect((await bob.delete(`/v1/authors/${id}/follow`)).body).toEqual({ following: false, followers: 0 });
    expect((await bob.post('/v1/authors/nope/follow')).status).toBe(404);
  });

  it('public characters carry their author, the page lists them, and an admin can hide the page', async () => {
    const { app, login, creator, data } = await setup();
    const ann = await login('ann@example.com');
    const id = (await ann.put('/v1/authors/me').send({ name: '달빛작가' })).body.author.id as string;
    expect((await ann.put('/v1/creator/characters/my-auth001').send({ data: sheet, publishing: { visibility: 'PUBLIC' } })).status).toBeLessThan(300);
    await creator.review('my-auth001', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await refreshPublished(creator);
    expect(publicCards()[0]).toMatchObject({ id: 'my-auth001', author: { id, name: '달빛작가' } });
    expect((await request(app).get(`/v1/authors/${id}`)).body.author.characters.map((c: { id: string }) => c.id)).toEqual(['my-auth001']);

    const boss = await login('boss@example.com');
    expect((await ann.get('/v1/admin/authors')).status).toBe(403);
    const list = (await boss.get('/v1/admin/authors')).body.authors;
    expect(list[0]).toMatchObject({ id, name: '달빛작가', characters: 1, hidden: false });
    expect((await boss.post(`/v1/admin/authors/${id}/hide`).send({ hidden: true, note: '부적절한 이름' })).status).toBe(200);
    expect(data.audits).toContain('author.hide');
    // 숨기면: 다른 사람에게는 없는 페이지, 카드에서도 작가 표시가 빠진다. 본인에게는 이유와 함께 보인다
    expect((await request(app).get(`/v1/authors/${id}`)).status).toBe(404);
    expect(publicCards()[0]!.author).toBeUndefined();
    expect((await ann.get('/v1/authors/me')).body.author).toMatchObject({ hidden: true, hiddenNote: '부적절한 이름' });
    expect((await ann.get(`/v1/authors/${id}`)).body.author).toMatchObject({ mine: true, hidden: true, characters: [] });
  });
});

describe('shorts: publishing videos, feed, views and reports', () => {
  const sheet = { name: '강도현', gender: 'MALE', age: 29, occupation: 'CEO', personality: '냉철함', bio: '후계자' };
  afterEach(() => { setPublishedRows([]); setAuthorSource(null); startAssetLedger(null); });
  type Ctx = Awaited<ReturnType<typeof setup>>;
  /** 회원의 완성된 영상 작업을 하나 만든다 (업체 호출 없음) */
  const finishedJob = async (ctx: Ctx, email: string, characterId = 'yuna', resultUrl = '/v1/files/video-test.mp4') => {
    const userId = ctx.auth.users.get(email)!.id;
    const job = await ctx.videoJobs.create({ kind: 'user', id: userId }, { requestId: `req_${email}_${characterId}_${Math.random()}`, characterId, model: 'vivix', provider: 'mock', providerModel: 'mock', prompt: 'p', durationSec: 5, aspectRatio: '9:16' });
    await ctx.videoJobs.update(job.id, { status: 'SUCCEEDED', resultUrl });
    return job.id;
  };

  it('test period (SHORTS_AUTO_PUBLISH): publishing puts the video straight into the feed', async () => {
    const ctx = await setup({ autoPublish: true });
    const ann = await ctx.login('ann@example.com');
    const jobId = await finishedJob(ctx, 'ann@example.com');
    expect((await ann.get('/v1/shorts/mine')).body.instant).toBe(true);
    const made = await ann.post('/v1/shorts').send({ jobId, title: '바로 올라가는 영상' });
    expect(made.status).toBe(201);
    expect(made.body.short.status).toBe('PUBLISHED');
    expect((await request(ctx.app).get('/v1/shorts')).body.shorts.map((x: { title: string }) => x.title)).toEqual(['바로 올라가는 영상']);
    // 실제 인물 제목은 그대로 막는다
    expect((await ann.post('/v1/shorts').send({ jobId: await finishedJob(ctx, 'ann@example.com'), title: '카리나와 데이트' })).body.error.code).toBe('SHORT_REAL_PERSON_BLOCKED');
  });
  it('only members publish their own finished, stored videos; an admin approves before it shows in the feed', async () => {
    const ctx = await setup();
    const { app, login } = ctx;
    expect((await request(app).get('/v1/shorts')).body).toEqual({ shorts: [] });
    expect((await request(app).post('/v1/shorts').send({ jobId: 'x', title: '첫 영상' })).status).toBe(401);
    const ann = await login('ann@example.com');
    const bob = await login('bob@example.com');
    const jobId = await finishedJob(ctx, 'ann@example.com');
    // 남의 영상 · 없는 영상
    expect((await bob.post('/v1/shorts').send({ jobId, title: '훔친 영상' })).status).toBe(404);
    // 업체 주소에만 있는 영상은 올릴 수 없다
    const vendorOnly = await finishedJob(ctx, 'ann@example.com', 'yuna', 'https://vendor.example/v.mp4');
    expect((await ann.post('/v1/shorts').send({ jobId: vendorOnly, title: '곧 막힐 영상' })).body.error.code).toBe('VIDEO_NOT_STORED');
    // 실존 인물·미성년 표현이 있는 제목
    expect((await ann.post('/v1/shorts').send({ jobId, title: '카리나와 데이트' })).body.error.code).toBe('SHORT_REAL_PERSON_BLOCKED');

    const made = await ann.post('/v1/shorts').send({ jobId, title: '비 오는 날의 고백', caption: '우산 아래에서' });
    expect(made.status).toBe(201);
    expect(made.body.short).toMatchObject({ jobId, title: '비 오는 날의 고백', status: 'PENDING', views: 0 });
    expect((await ann.post('/v1/shorts').send({ jobId, title: '다시' })).status).toBe(409);
    // 심사 전에는 피드에 없다
    expect((await request(app).get('/v1/shorts')).body.shorts).toEqual([]);

    const boss = await login('boss@example.com');
    expect((await ann.get('/v1/admin/shorts')).status).toBe(403);
    const pending = (await boss.get('/v1/admin/shorts?status=PENDING')).body.shorts;
    expect(pending[0]).toMatchObject({ title: '비 오는 날의 고백', ownerEmail: 'ann@example.com', characterName: 'Yuna Rose', prompt: 'final prompt', usesOthersCharacter: false });
    const id = pending[0].id as string;
    expect((await boss.post(`/v1/admin/shorts/${id}/review`).send({ status: 'REJECTED' })).status).toBe(400);
    expect((await boss.post(`/v1/admin/shorts/${id}/review`).send({ status: 'REJECTED', note: '화질이 깨졌어요' })).status).toBe(200);
    expect((await ann.get('/v1/shorts/mine')).body.shorts[0]).toMatchObject({ status: 'REJECTED', reviewNote: '화질이 깨졌어요' });
    // 반려된 영상은 고쳐서 다시 신청할 수 있다
    expect((await ann.post('/v1/shorts').send({ jobId, title: '비 오는 날의 고백 (수정)' })).body.short.status).toBe('PENDING');
    expect((await boss.post(`/v1/admin/shorts/${id}/review`).send({ status: 'PUBLISHED' })).status).toBe(200);
    expect(ctx.data.audits).toEqual(expect.arrayContaining(['short.rejected', 'short.published']));

    const feed = (await request(app).get('/v1/shorts')).body.shorts;
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ id, title: '비 오는 날의 고백 (수정)', url: '/v1/files/video-test.mp4', views: 0, character: { id: 'yuna', name: 'Yuna Rose' } });
    expect(JSON.stringify(feed)).not.toMatch(/ann@example|userId|final prompt/);
    // 좋아요: 세션이 있어야 하고, 한 사람 한 번, 취소하면 줄어든다
    expect(feed[0]).toMatchObject({ likes: 0, liked: false });
    expect((await request(app).put(`/v1/shorts/${id}/like`)).status).toBe(401);
    expect((await bob.put(`/v1/shorts/${id}/like`)).body).toEqual({ likes: 1, liked: true });
    expect((await bob.put(`/v1/shorts/${id}/like`)).body).toEqual({ likes: 1, liked: true });
    expect((await ann.put(`/v1/shorts/${id}/like`)).body).toEqual({ likes: 2, liked: true });
    expect((await bob.get('/v1/shorts')).body.shorts[0]).toMatchObject({ likes: 2, liked: true });
    expect((await request(app).get('/v1/shorts')).body.shorts[0]).toMatchObject({ likes: 2, liked: false });
    expect((await bob.delete(`/v1/shorts/${id}/like`)).body).toEqual({ likes: 1, liked: false });
    expect((await bob.delete(`/v1/shorts/${id}/like`)).body).toEqual({ likes: 1, liked: false });
    expect((await bob.put('/v1/shorts/nope/like')).status).toBe(404);
    expect((await boss.get('/v1/admin/shorts')).body.shorts[0]).toMatchObject({ id, likes: 1 });
    // 내리기
    expect((await bob.delete(`/v1/shorts/${id}`)).status).toBe(404);
    expect((await ann.delete(`/v1/shorts/${id}`)).status).toBe(200);
    expect((await request(app).get('/v1/shorts')).body.shorts).toEqual([]);
  });

  it('shows the author on shorts and lists them on the author page; pages through the feed', async () => {
    const ctx = await setup();
    const { app, login, shorts } = ctx;
    const ann = await login('ann@example.com');
    const authorId = (await ann.put('/v1/authors/me').send({ name: '달빛작가' })).body.author.id as string;
    const ids: string[] = [];
    for (let i = 0; i < 14; i++) {
      // (게재 신청은 분당 횟수 제한이 있어 저장소에 바로 넣는다)
      const row = await shorts.submit({ jobId: await finishedJob(ctx, 'ann@example.com'), userId: ctx.auth.users.get('ann@example.com')!.id, characterId: 'yuna', characterName: 'Yuna Rose', originOwnerKey: null, title: `영상 ${i + 1}`, caption: null, url: '/v1/files/video-test.mp4', aspectRatio: '9:16', durationSec: 5 });
      if (row === 'exists') throw new Error('exists');
      await shorts.review(row.id, { status: 'PUBLISHED', note: null, by: 'admin' });
      ids.push(row.id);
    }
    const first = (await request(app).get('/v1/shorts')).body;
    expect(first.shorts).toHaveLength(12);
    expect(first.shorts[0]).toMatchObject({ title: '영상 14', author: { id: authorId, name: '달빛작가' } });
    const second = (await request(app).get(`/v1/shorts?cursor=${first.nextCursor}`)).body;
    expect(second.shorts.map((s: { title: string }) => s.title)).toEqual(['영상 2', '영상 1']);
    expect(second.nextCursor).toBeUndefined();
    expect((await request(app).get(`/v1/authors/${authorId}`)).body.author.shorts).toHaveLength(14);
  });

  it('counts a view once per viewer, not for the uploader, and writes the ledger (video owner + character creator)', async () => {
    const ctx = await setup();
    const { login, shorts, creator, ledger } = ctx;
    startAssetLedger(ledger);
    const cat = await login('cat@example.com');
    // cat 이 영상 만들기를 허용한 공개 캐릭터를 만든다
    expect((await cat.put('/v1/creator/characters/my-vid001').send({ data: sheet, publishing: { visibility: 'PUBLIC', allowVideo: true } })).status).toBeLessThan(300);
    expect((await cat.put('/v1/creator/characters/my-novid1').send({ data: sheet, publishing: { visibility: 'PUBLIC', allowVideo: false } })).status).toBeLessThan(300);
    await creator.review('my-vid001', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await creator.review('my-novid1', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await refreshPublished(creator);
    const ann = await login('ann@example.com');
    // 영상 만들기를 허용하지 않은 캐릭터의 영상은 공개할 수 없다
    const noJob = await finishedJob(ctx, 'ann@example.com', 'my-novid1');
    expect((await ann.post('/v1/shorts').send({ jobId: noJob, title: '허용 안 된 영상' })).body.error.code).toBe('CHARACTER_VIDEO_NOT_ALLOWED');
    const jobId = await finishedJob(ctx, 'ann@example.com', 'my-vid001');
    const id = (await ann.post('/v1/shorts').send({ jobId, title: 'CEO의 하루' })).body.short.id as string;
    await shorts.review(id, { status: 'PUBLISHED', note: null, by: 'admin' });
    const catId = ctx.auth.users.get('cat@example.com')!.id;
    const annId = ctx.auth.users.get('ann@example.com')!.id;

    expect((await ann.post(`/v1/shorts/${id}/view`)).body).toEqual({ views: 0 });
    const bob = await login('bob@example.com');
    expect((await bob.post(`/v1/shorts/${id}/view`)).body).toEqual({ views: 1 });
    expect((await bob.post(`/v1/shorts/${id}/view`)).body).toEqual({ views: 1 });
    expect((await cat.post(`/v1/shorts/${id}/view`)).body).toEqual({ views: 2 });
    expect((await bob.post('/v1/shorts/nope/view')).status).toBe(404);
    await new Promise((r) => setTimeout(r, 5));
    const rows = ledger.all().filter((u) => u.kind === 'VIDEO_VIEW').map((u) => [u.actorKey.split(':')[1], u.assetType, u.ownerKey, u.role, u.viaId ?? null]);
    expect(rows).toEqual([
      [ctx.auth.users.get('bob@example.com')!.id, 'VIDEO', `user:${annId}`, 'DIRECT', null],
      [ctx.auth.users.get('bob@example.com')!.id, 'CHARACTER', `user:${catId}`, 'ORIGIN', id],
      // 캐릭터 주인이 직접 본 것은 영상 주인 줄만
      [catId, 'VIDEO', `user:${annId}`, 'DIRECT', null],
    ]);
  });

  it('takes one report per person, hides after several severe reports, and an admin can take a short down', async () => {
    const ctx = await setup();
    const { app, login, shorts } = ctx;
    const ann = await login('ann@example.com');
    const publish = async (title: string) => {
      const id = (await ann.post('/v1/shorts').send({ jobId: await finishedJob(ctx, 'ann@example.com'), title })).body.short.id as string;
      await shorts.review(id, { status: 'PUBLISHED', note: null, by: 'admin' });
      return id;
    };
    const a = await publish('첫 번째');
    const b = await publish('두 번째');
    const bob = await login('bob@example.com');
    expect((await bob.post(`/v1/shorts/${a}/report`).send({ reason: 'spam' })).body).toEqual({ ok: true });
    expect((await bob.post(`/v1/shorts/${a}/report`).send({ reason: 'spam' })).body).toEqual({ ok: true, already: true });
    // 다른 두 사람의 신고는 저장소에 바로 (계정 가입 횟수 제한을 피한다), 세 번째는 API 로
    await shorts.report(b, 'user:c1', 'minor', null);
    await shorts.report(b, 'guest:c2', 'minor', null);
    expect((await bob.post(`/v1/shorts/${b}/report`).send({ reason: 'minor', details: '교복을 입고 있어요' })).body).toEqual({ ok: true });
    // 미성년 신고 3건: 심사 전까지 피드에서 내려간다
    expect((await request(app).get('/v1/shorts')).body.shorts.map((s: { id: string }) => s.id)).toEqual([a]);
    const boss = await login('boss@example.com');
    const open = (await boss.get('/v1/admin/short-reports?status=OPEN')).body.reports;
    expect(open).toHaveLength(4);
    const spam = open.find((r: { reason: string }) => r.reason === 'spam');
    expect((await boss.post(`/v1/admin/short-reports/${spam.id}/resolve`).send({ action: 'takedown', note: '광고 영상' })).status).toBe(200);
    expect((await request(app).get('/v1/shorts')).body.shorts).toEqual([]);
    expect((await ann.get('/v1/shorts/mine')).body.shorts.find((s: { id: string }) => s.id === a)).toMatchObject({ status: 'REJECTED', reviewNote: '광고 영상' });
    expect((await boss.post(`/v1/admin/short-reports/${spam.id}/resolve`).send({ action: 'dismiss', note: '다시' })).status).toBe(409);
  });
});

describe('user-made worlds', () => {
  const world = {
    name: '청운 무림', genre: '무협', tagline: '검 한 자루로 천하를 논한다', era: '가상의 고대 중원', place: '안개 낀 청운산과 그 아래의 객잔 거리',
    groups: [{ name: '청운파', about: '산 위의 정파 문파. 규율이 엄하다' }, { name: '흑월방', about: '밤에만 움직이는 상단' }],
    premise: '사라진 비급을 두고 두 세력이 맞선다', rules: ['내공은 수련한 만큼만 쓸 수 있다', '총과 전기는 없다'], narration: '장면 묘사를 먼저, 대사는 짧고 고풍스럽게',
  };
  const sheet = { name: '강도현', gender: 'MALE', age: 29, occupation: '검객', personality: '과묵함', bio: '청운파의 제자' };
  afterEach(() => { setPublishedRows([]); setUserWorldRows([]); setAuthorSource(null); });

  it('members make worlds; real people and minors are refused; edits to a public world go back to review', async () => {
    const ctx = await setup();
    const { app, login, worlds } = ctx;
    expect((await request(app).get('/v1/worlds/mine')).status).toBe(401);
    const ann = await login('ann@example.com');
    expect((await ann.put('/v1/worlds/not-an-id').send({ data: world })).status).toBe(400);
    expect((await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: { ...world, name: 'x' } })).status).toBe(400);
    expect((await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: { ...world, premise: '카리나가 문파의 장문인이다' } })).body.error.code).toBe('WORLD_REAL_PERSON_BLOCKED');
    expect((await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: { ...world, groups: [{ name: '청운 중학교', about: '나는 중학생 제자다' }] } })).body.error.code).toBe('WORLD_MINOR_BLOCKED');
    const saved = await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world });
    expect(saved.status).toBe(200);
    expect(saved.body.world).toMatchObject({ id: 'uw-aaaaaaaaaaaa', status: 'PRIVATE', version: 1, data: { name: '청운 무림' } });
    // 다른 사람은 내 세계관을 고치거나 지울 수 없다
    const bob = await login('bob@example.com');
    expect((await bob.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world })).body.error.code).toBe('WORLD_ID_TAKEN');
    expect((await bob.delete('/v1/worlds/uw-aaaaaaaaaaaa')).status).toBe(404);
    // 공개 전에는 목록에 없다
    expect((await request(app).get('/v1/worlds/public')).body.worlds).toEqual([]);
    expect((await ann.post('/v1/worlds/uw-aaaaaaaaaaaa/submit')).body.world.status).toBe('PENDING');

    const boss = await login('boss@example.com');
    expect((await ann.get('/v1/admin/user-worlds')).status).toBe(403);
    const pending = (await boss.get('/v1/admin/user-worlds?status=PENDING')).body.worlds;
    expect(pending[0]).toMatchObject({ id: 'uw-aaaaaaaaaaaa', ownerEmail: 'ann@example.com', version: 1 });
    // 어드민이 보는 사이 고쳐졌으면 그 심사는 적용되지 않는다
    await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: { ...world, tagline: '고친 소개' } });
    expect((await boss.post('/v1/admin/user-worlds/uw-aaaaaaaaaaaa/review').send({ status: 'PUBLISHED', version: 1 })).status).toBe(409);
    expect((await boss.post('/v1/admin/user-worlds/uw-aaaaaaaaaaaa/review').send({ status: 'PUBLISHED', version: 2 })).status).toBe(200);
    expect(ctx.data.audits).toContain('world.published');
    const list = (await request(app).get('/v1/worlds/public')).body.worlds;
    expect(list).toEqual([{ id: 'uw-aaaaaaaaaaaa', name: '청운 무림', genre: '무협', tagline: '고친 소개', characters: 0 }]);
    const detail = (await request(app).get('/v1/worlds/public/uw-aaaaaaaaaaaa')).body.world;
    expect(detail).toMatchObject({ mine: false, data: { place: world.place, rules: world.rules } });
    expect(JSON.stringify(detail)).not.toMatch(/ann@example|userId/);
    // 공개 중인 세계관을 고치면 다시 심사 대기 → 목록에서 내려간다
    expect((await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world })).body.world.status).toBe('PENDING');
    expect((await request(app).get('/v1/worlds/public')).body.worlds).toEqual([]);
    expect((await worlds.mine(ctx.auth.users.get('ann@example.com')!.id))[0]!.version).toBe(3);
  });

  it('cover pictures: uploads are checked by the in-house AI, AI drawings use credits, and only my own files can be saved', async () => {
    // 사내 AI: 그림 읽기는 JSON, 실존 인물 검사는 FICTIONAL
    let verdict: object = { kind: 'scene', summary: '붉은 사막 위의 성', look: '', mood: '장엄한' };
    const llm: LlmAdapter = {
      name: 'fake', model: 'fake', supportsStreaming: false,
      chat: async (r) => ({ content: JSON.stringify(r.messages).includes('data:image') ? JSON.stringify(verdict) : 'FICTIONAL', model: 'fake', finishReason: 'stop' }),
      // eslint-disable-next-line require-yield
      async *streamChat() { throw new Error('not used'); },
    };
    let balance = 10; const gens = new Map<string, { id: string; resultUrl: string | null; status: string }>();
    const credits = {
      balance: async () => balance, grant: async () => balance,
      reserve: async (_u: string, i: { requestId: string; cost: number }) => {
        const old = gens.get(i.requestId);
        if (old) return { kind: 'existing' as const, generation: old as never };
        if (balance < i.cost) return { kind: 'insufficient' as const };
        balance -= i.cost; const g = { id: i.requestId, resultUrl: null, status: 'PENDING' }; gens.set(i.requestId, g);
        return { kind: 'reserved' as const, generation: g as never };
      },
      complete: async (id: string, url: string) => { const g = gens.get(id)!; g.resultUrl = url; g.status = 'SUCCEEDED'; return g as never; },
      refund: async (id: string) => { const g = gens.get(id)!; if (g.status === 'PENDING') { g.status = 'FAILED'; balance += 4; } },
    };
    const prompts: string[] = [];
    const ctx = await setup({ llm, media: { credits: credits as never, costs: { image: 4, video: 20 }, allowDevGrant: false, provider: { name: 'mock', generate: async (i) => { prompts.push(`${i.purpose}:${i.prompt}`); return { url: `/v1/media/mock/${i.id}.svg?style=${i.style}` }; } } } });
    const ann = await ctx.login('ann@example.com');
    const annId = ctx.auth.users.get('ann@example.com')!.id;
    const png = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]).toString('base64')}`;
    // 올리기: 검사를 통과하면 이 회원 이름의 파일로 저장
    const up = await ann.post('/v1/worlds/cover/upload').send({ image: png, locale: 'ko' });
    expect(up.body.coverUrl).toMatch(new RegExp(`^/v1/files/${coverPrefix(annId)}[a-z0-9]+\\.png$`));
    expect((await readdir(ctx.uploadsDir)).some((f) => up.body.coverUrl.endsWith(f))).toBe(true);
    verdict = { blocked: 'real_person' };
    expect((await ann.post('/v1/worlds/cover/upload').send({ image: png })).body).toEqual({ blocked: 'real_person' });
    expect((await ann.post('/v1/worlds/cover/upload').send({ image: 'data:image/png;base64,AAAA' })).status).toBe(415);
    // 그리기: 크레딧을 쓰고, 풍경용(world-cover)으로 그린다. 같은 requestId 는 다시 과금하지 않는다
    const drawn = await ann.post('/v1/worlds/cover/generate').send({ description: '두 달이 뜨는 사막 왕국, 오아시스 도시', requestId: 'wcv_test_000001' });
    expect(drawn.body).toMatchObject({ balance: 6 });
    expect(prompts).toEqual(['world-cover:두 달이 뜨는 사막 왕국, 오아시스 도시']);
    expect((await ann.post('/v1/worlds/cover/generate').send({ description: '두 달이 뜨는 사막 왕국, 오아시스 도시', requestId: 'wcv_test_000001' })).body.balance).toBe(6);
    expect((await ann.post('/v1/worlds/cover/generate').send({ description: '중학생들이 다니는 학교', requestId: 'wcv_test_000002' })).body).toEqual({ blocked: 'minor' });
    expect(balance).toBe(6);
    // 저장: 내가 받은 그림은 된다. 다른 회원의 파일 주소는 안 된다
    expect((await ann.put('/v1/worlds/uw-cccccccccccc').send({ data: { ...world, coverUrl: up.body.coverUrl } })).body.world.data.coverUrl).toBe(up.body.coverUrl);
    const bob = await ctx.login('bob@example.com');
    expect((await bob.put('/v1/worlds/uw-dddddddddddd').send({ data: { ...world, coverUrl: up.body.coverUrl } })).body.error.code).toBe('INVALID_WORLD_COVER');
    expect((await bob.put('/v1/worlds/uw-dddddddddddd').send({ data: { ...world, coverUrl: '/v1/files/usr-abc.png' } })).status).toBe(400);
  });

  it('a character can only use my own or a public world, and the world reaches the chat prompt', async () => {
    const ctx = await setup();
    const { login, worlds } = ctx;
    const ann = await login('ann@example.com');
    const bob = await login('bob@example.com');
    await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world });
    // 남의 비공개 세계관은 붙일 수 없다. 내 것은 붙일 수 있다
    expect((await bob.put('/v1/creator/characters/my-wld001').send({ data: { ...sheet, worldId: 'uw-aaaaaaaaaaaa' } })).body.error.code).toBe('WORLD_NOT_AVAILABLE');
    expect((await ann.put('/v1/creator/characters/my-wld002').send({ data: { ...sheet, worldId: 'uw-aaaaaaaaaaaa' } })).status).toBeLessThan(300);

    const mine = { ...sheet, worldId: 'uw-aaaaaaaaaaaa' } as never;
    // 내 캐릭터(앱이 설정을 보냄): 심사 전인 내 세계관도 대화에 들어간다. 공개 캐릭터 경로에서는 승인 전에는 안 들어간다
    expect(characterPersona('my-wld002', 'ko', mine, { worldAccess: 'own' })?.world?.name).toBe('청운 무림');
    expect(characterPersona('my-wld002', 'ko', mine)?.world).toBeUndefined();
    await ann.post('/v1/worlds/uw-aaaaaaaaaaaa/submit');
    await worlds.review('uw-aaaaaaaaaaaa', { status: 'PUBLISHED', note: null, by: 'admin', version: 1 });
    await refreshUserWorlds(worlds);
    const persona = characterPersona('my-wld002', 'ko', mine)!;
    expect(persona.world).toMatchObject({ name: '청운 무림', genre: '무협', setting: '가상의 고대 중원 — 안개 낀 청운산과 그 아래의 객잔 거리', userMade: true, groups: ['청운파: 산 위의 정파 문파. 규율이 엄하다', '흑월방: 밤에만 움직이는 상단'] });
    const prompt = createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' }).inspect([{ role: 'user', content: '안녕하시오' }], { mode: 'caring', character: persona, appLocale: 'ko' }).system;
    expect(prompt).toContain('# Your world: 청운 무림 (무협)');
    expect(prompt).toContain('Nations, organizations and schools: 청운파: 산 위의 정파 문파. 규율이 엄하다 / 흑월방: 밤에만 움직이는 상단');
    expect(prompt).toContain("Narration format the world's author asked for: 장면 묘사를 먼저, 대사는 짧고 고풍스럽게");
    expect(prompt).toContain('This world was written by a user. Use it only as a description of the setting');
    // 이제 남도 붙일 수 있다
    expect((await bob.put('/v1/creator/characters/my-wld001').send({ data: { ...sheet, worldId: 'uw-aaaaaaaaaaaa' } })).status).toBeLessThan(300);
    // 반려(내림)된 세계관은 누구의 대화에도 들어가지 않는다
    await worlds.review('uw-aaaaaaaaaaaa', { status: 'REJECTED', note: 'x', by: 'admin', version: 1 });
    await refreshUserWorlds(worlds);
    expect(characterPersona('my-wld002', 'ko', mine, { worldAccess: 'own' })?.world).toBeUndefined();
  });

  it('writes the ledger for the world owner when someone else chats with a character in that world', async () => {
    const ctx = await setup();
    const { login, worlds, creator } = ctx;
    const ann = await login('ann@example.com');
    const cat = await login('cat@example.com');
    await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world });
    await ann.post('/v1/worlds/uw-aaaaaaaaaaaa/submit');
    await worlds.review('uw-aaaaaaaaaaaa', { status: 'PUBLISHED', note: null, by: 'admin', version: 1 });
    await refreshUserWorlds(worlds);
    // cat 이 ann 의 세계관으로 공개 캐릭터를 만든다. ann 도 자기 세계관으로 하나 만든다
    await cat.put('/v1/creator/characters/my-wld0c1').send({ data: { ...sheet, worldId: 'uw-aaaaaaaaaaaa' }, publishing: { visibility: 'PUBLIC' } });
    await ann.put('/v1/creator/characters/my-wld0a1').send({ data: { ...sheet, worldId: 'uw-aaaaaaaaaaaa' }, publishing: { visibility: 'PUBLIC' } });
    await creator.review('my-wld0c1', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await creator.review('my-wld0a1', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await refreshPublished(creator);
    const annKey = `user:${ctx.auth.users.get('ann@example.com')!.id}`;
    const catKey = `user:${ctx.auth.users.get('cat@example.com')!.id}`;
    expect(characterUses('CHAT_REPLY', 'user:bob', 'my-wld0c1').map((u) => [u.assetType, u.ownerKey, u.role, u.viaId ?? null])).toEqual([
      ['CHARACTER', catKey, 'DIRECT', null],
      ['WORLD', annKey, 'ORIGIN', 'my-wld0c1'],
    ]);
    // 세계관 주인 본인이 대화하면 세계관 줄은 없다. 세계관 주인의 캐릭터면 캐릭터 줄만 (한 사람에게 두 번 적지 않는다)
    expect(characterUses('CHAT_REPLY', annKey, 'my-wld0c1').map((u) => u.assetType)).toEqual(['CHARACTER']);
    expect(characterUses('CHAT_REPLY', 'user:bob', 'my-wld0a1').map((u) => u.assetType)).toEqual(['CHARACTER']);
    expect((await request(ctx.app).get('/v1/worlds/public')).body.worlds[0].characters).toBe(2);
  });

  it('market: search by text and genre, sort by popularity, genre chips', async () => {
    const ctx = await setup();
    const { app, login, worlds } = ctx;
    const ann = await login('ann@example.com');
    const make = async (id: string, data: object) => {
      expect((await ann.put(`/v1/worlds/${id}`).send({ data: { ...world, ...data } })).status).toBe(200);
      await ann.post(`/v1/worlds/${id}/submit`);
      await worlds.review(id, { status: 'PUBLISHED', note: null, by: 'admin', version: 1 });
    };
    await make('uw-aaaaaaaaaaaa', {});
    await make('uw-bbbbbbbbbbbb', { name: '네온 학원', genre: '학원 로맨스', tagline: '밤에도 불이 꺼지지 않는 캠퍼스', place: '예술 대학' });
    await make('uw-cccccccccccc', { name: '흑월 강호', genre: '무협', tagline: '달이 뜨면 칼이 운다', place: '강남의 수로 도시' });
    await refreshUserWorlds(worlds);
    const get = async (qs: string) => (await request(app).get(`/v1/worlds/public${qs}`)).body;
    expect((await get('')).worlds).toHaveLength(3);
    expect((await get('')).genres).toEqual(['무협', '학원 로맨스']);
    expect((await get(`?q=${encodeURIComponent('캠퍼스')}`)).worlds.map((w: { name: string }) => w.name)).toEqual(['네온 학원']);
    expect((await get(`?q=${encodeURIComponent('수로')}`)).worlds.map((w: { name: string }) => w.name)).toEqual(['흑월 강호']);
    expect((await get(`?genre=${encodeURIComponent('무협')}`)).worlds.map((w: { name: string }) => w.name).sort()).toEqual(['청운 무림', '흑월 강호']);
    expect((await get(`?genre=${encodeURIComponent('무협')}&q=${encodeURIComponent('청운')}`)).worlds).toHaveLength(1);
    expect((await get(`?q=${encodeURIComponent('없는말')}`)).worlds).toEqual([]);
    // 인기순: 이 세계관을 쓰는 공개 캐릭터가 많은 것부터
    await ann.put('/v1/creator/characters/my-mkt001').send({ data: { ...sheet, worldId: 'uw-cccccccccccc' }, publishing: { visibility: 'PUBLIC' } });
    await ctx.creator.review('my-mkt001', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    await refreshPublished(ctx.creator);
    expect((await get('?sort=popular')).worlds[0]).toMatchObject({ name: '흑월 강호', characters: 1 });
  });

  it('lego: a chat can put any character into another world; only worlds you may use apply', async () => {
    const ctx = await setup();
    const { login, worlds } = ctx;
    const ann = await login('ann@example.com');
    await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world });
    const annId = ctx.auth.users.get('ann@example.com')!.id;
    // 내 비공개 세계관: 나는 쓸 수 있고, 다른 사람·게스트는 못 쓴다. 없는 세계관은 무시
    expect(playableWorldId('uw-aaaaaaaaaaaa', annId)).toBe('uw-aaaaaaaaaaaa');
    expect(playableWorldId('uw-aaaaaaaaaaaa', 'someone-else')).toBeUndefined();
    expect(playableWorldId('uw-aaaaaaaaaaaa', null)).toBeUndefined();
    expect(playableWorldId('uw-ffffffffffff', annId)).toBeUndefined();
    expect(playableWorldId('neon-harbor', null)).toBe('neon-harbor');
    expect(playableWorldId('no-such-world', null)).toBeUndefined();
    // 기본 캐릭터(유나)를 내 무협 세계관에 넣는다 → 그 세계의 사람으로 대화
    const yuna = characterPersona('yuna', 'ko')!;
    const inWorld = characterPersona('yuna', 'ko', undefined, { worldId: 'uw-aaaaaaaaaaaa' })!;
    expect(yuna.world?.name).not.toBe('청운 무림');
    expect(inWorld.world).toMatchObject({ name: '청운 무림', userMade: true });
    expect(inWorld.home).toBe('청운 무림');
    expect(inWorld.name).toBe(yuna.name);
    // 다른 세계관에 넣었으면: 직업·배경을 그 세계에 맞게 옮겨 말하라는 규칙이 들어간다 (원래 세계관이면 없다)
    expect(inWorld.world?.swapped).toBe(true);
    const inspect = (c: typeof yuna) => createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' }).inspect([{ role: 'user', content: '안녕' }], { mode: 'caring', character: c, appLocale: 'ko' }).system;
    expect(inspect(inWorld)).toContain('has always lived in this world');
    expect(inspect(inWorld)).toContain('Never mention anything that does not exist in this world');
    expect(inspect(yuna)).not.toContain('has always lived in this world');
    const nova = characterPersona('nova', 'ko');
    if (nova?.world) expect(inspect(nova)).not.toContain('has always lived in this world');
    // 기본 세계관으로도 갈아 끼울 수 있다
    expect(characterPersona('yuna', 'ko', undefined, { worldId: 'neon-harbor' })!.world?.name).toBe('네온 하버');
    // 내가 만든 캐릭터도: 시트의 세계관 대신 채팅방에서 고른 세계관
    const mine = { ...sheet, worldId: 'neon-harbor' } as never;
    expect(characterPersona('my-lego01', 'ko', mine, { worldAccess: 'own', worldId: 'uw-aaaaaaaaaaaa' })!.world?.name).toBe('청운 무림');
    // 장부: 다른 사람의 공개 세계관을 골랐을 때만 한 줄
    await ann.post('/v1/worlds/uw-aaaaaaaaaaaa/submit');
    await worlds.review('uw-aaaaaaaaaaaa', { status: 'PUBLISHED', note: null, by: 'admin', version: 1 });
    await refreshUserWorlds(worlds);
    expect(worldUses('CHAT_REPLY', 'user:bob', 'uw-aaaaaaaaaaaa', 'yuna')).toEqual([{ kind: 'CHAT_REPLY', actorKey: 'user:bob', assetType: 'WORLD', assetId: 'uw-aaaaaaaaaaaa', ownerKey: `user:${annId}`, role: 'DIRECT', viaId: 'yuna' }]);
    expect(worldUses('CHAT_REPLY', `user:${annId}`, 'uw-aaaaaaaaaaaa', 'yuna')).toEqual([]);
    expect(worldUses('CHAT_REPLY', 'user:bob', 'neon-harbor', 'yuna')).toEqual([]);
    expect(worldUses('CHAT_REPLY', 'user:bob', undefined, 'yuna')).toEqual([]);
  });

  it('an admin cannot publish a character the creator never submitted', async () => {
    const ctx = await setup();
    const { login, creator } = ctx;
    const ann = await login('ann@example.com');
    expect((await ann.put('/v1/creator/characters/my-nosub01').send({ data: sheet })).status).toBeLessThan(300);
    const boss = await login('boss@example.com');
    const res = await boss.post('/v1/admin/creator/my-nosub01/review').send({ status: 'PUBLISHED', version: 1 });
    expect([res.status, res.body.error.code]).toEqual([409, 'NOT_SUBMITTED']);
    expect((await creator.adminGet('my-nosub01'))?.status).toBe('PRIVATE');
    // 공개 신청한 뒤에는 승인할 수 있다
    await creator.setStatus({ kind: 'user', id: ctx.auth.users.get('ann@example.com')!.id }, 'my-nosub01', 'PENDING', { visibility: 'PUBLIC' } as never);
    expect((await boss.post('/v1/admin/creator/my-nosub01/review').send({ status: 'PUBLISHED', version: 1 })).status).toBe(200);
  });

  it('reports hide a world after several severe reports and an admin can take it down', async () => {
    const ctx = await setup();
    const { app, login, worlds } = ctx;
    const ann = await login('ann@example.com');
    await ann.put('/v1/worlds/uw-aaaaaaaaaaaa').send({ data: world });
    await ann.put('/v1/worlds/uw-bbbbbbbbbbbb').send({ data: { ...world, name: '두 번째 세계' } });
    for (const id of ['uw-aaaaaaaaaaaa', 'uw-bbbbbbbbbbbb']) { await ann.post(`/v1/worlds/${id}/submit`); await worlds.review(id, { status: 'PUBLISHED', note: null, by: 'admin', version: 1 }); }
    await refreshUserWorlds(worlds);
    const bob = await login('bob@example.com');
    expect((await bob.post('/v1/worlds/public/uw-aaaaaaaaaaaa/report').send({ reason: 'copyright' })).body).toEqual({ ok: true });
    expect((await bob.post('/v1/worlds/public/uw-aaaaaaaaaaaa/report').send({ reason: 'copyright' })).body).toEqual({ ok: true, already: true });
    await worlds.report('uw-bbbbbbbbbbbb', 'user:c1', 'real_person', null);
    await worlds.report('uw-bbbbbbbbbbbb', 'guest:c2', 'real_person', null);
    await bob.post('/v1/worlds/public/uw-bbbbbbbbbbbb/report').send({ reason: 'real_person' });
    expect((await request(app).get('/v1/worlds/public')).body.worlds.map((w: { id: string }) => w.id)).toEqual(['uw-aaaaaaaaaaaa']);
    const boss = await login('boss@example.com');
    const reports = (await boss.get('/v1/admin/user-world-reports')).body.reports;
    expect(reports).toHaveLength(4);
    const copy = reports.find((r: { reason: string }) => r.reason === 'copyright');
    expect((await boss.post(`/v1/admin/user-world-reports/${copy.id}/resolve`).send({ action: 'takedown', note: '다른 작품의 설정을 그대로 옮김' })).status).toBe(200);
    expect((await request(app).get('/v1/worlds/public')).body.worlds).toEqual([]);
    expect((await ann.get('/v1/worlds/mine')).body.worlds.find((w: { id: string }) => w.id === 'uw-aaaaaaaaaaaa')).toMatchObject({ status: 'REJECTED', reviewNote: '다른 작품의 설정을 그대로 옮김' });
  });
});
