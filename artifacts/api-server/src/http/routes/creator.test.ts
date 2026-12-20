import { afterEach, describe, expect, it } from 'vitest';
import type { AppSettings } from '@nexora/shared';
import { allCharacterEntries, allWorldEntries, appSettings, resetContentState, setContentState } from '../../content/state';
import request from 'supertest';
import { MockAdapter } from '../../ai/adapters/mock';
import { createConversationOrchestrator } from '../../conversation/orchestrator';
import { createInMemoryCreatorStore } from '../../creator/store';
import type { GuestStore, TrialRecord } from '../../guest/store';
import { createApp } from '../app';
import { publishedSheet, setPublishedRows } from '../../creator/published';
import { characterPersona } from '../../conversation/persona/character';

function setup() {
  const trials = new Map<string, TrialRecord>();
  let seq = 0;
  const store: GuestStore = {
    async create(hash, expiresAt) { const row = { id: `g${++seq}`, used: 0, expiresAt }; trials.set(hash, row); return row; },
    async find(hash) { return trials.get(hash) ?? null; },
    async reserve() { return { kind: 'exhausted' }; },
    async complete() {},
    async release() {},
    async recover() {},
  };
  const creator = createInMemoryCreatorStore();
  const chat = createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' });
  const app = createApp({
    env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 },
    llm: new MockAdapter(),
    guestPreview: { store, chat, session: { secret: 'test-only-guest-secret-not-a-real-key', secure: false } },
    creator,
  });
  return { app, creator };
}

const sheet = {
  name: '강도현', gender: 'MALE', age: 29, occupation: 'CEO', personality: '냉철하지만 나에게만 다정함', bio: '태성그룹 후계자',
  backstory: '10년 전 첫사랑과 헤어졌다', secret: '비밀 계약이 있다', relationship: '비서와 CEO',
  traits: { warmth: 70, humor: 40 }, style: { narration: 'story', speech: 'casual' },
  scenarios: [{ id: 'office', title: '비서와 CEO', setting: '태성그룹 회장실, 밤', userRole: '새로 온 비서' }],
  keywordBook: [{ keys: ['태성그룹'], content: '국내 최대 기업집단. 강도현이 차기 회장으로 지목되어 있다.' }],
  variables: [{ key: 'affection', label: '호감도', initial: 10, min: 0, max: 100, rules: [{ keywords: ['고마워'], delta: 5 }] }],
  events: [{ id: 'date', when: { kind: 'variable', key: 'affection', op: 'gte', value: 50 }, then: '데이트 신청을 한다', once: true }],
};

async function guest(app: Parameters<typeof request.agent>[0]) {
  const agent = request.agent(app);
  await agent.get('/v1/guest/session');
  return agent;
}

describe('creator studio storage', () => {
  it('needs a member or guest session', async () => {
    const { app } = setup();
    expect((await request(app).get('/v1/creator/characters')).status).toBe(401);
  });

  it('saves the full creator sheet, keeps versions and restores an old one', async () => {
    const { app } = setup();
    const agent = await guest(app);
    const first = await agent.put('/v1/creator/characters/my-abc123').send({ data: sheet });
    expect(first.status).toBe(200);
    expect(first.body.character).toMatchObject({ id: 'my-abc123', version: 1, status: 'PRIVATE', visibility: 'PRIVATE' });
    expect(first.body.character.data.keywordBook[0].keys).toEqual(['태성그룹']);
    const second = await agent.put('/v1/creator/characters/my-abc123').send({ data: { ...sheet, personality: '조금 더 다정함' }, note: 'AI 수정' });
    expect(second.body.character.version).toBe(2);
    const list = await agent.get('/v1/creator/characters');
    expect(list.body.characters).toHaveLength(1);
    expect(list.body.characters[0].data.personality).toBe('조금 더 다정함');
    const versions = await agent.get('/v1/creator/characters/my-abc123/versions');
    expect(versions.body.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    const restored = await agent.post('/v1/creator/characters/my-abc123/restore').send({ version: 1 });
    expect(restored.body.character).toMatchObject({ version: 3, data: { personality: sheet.personality } });
  });

  it('rejects bad input: minors, broken ids, out-of-range variables', async () => {
    const { app } = setup();
    const agent = await guest(app);
    expect((await agent.put('/v1/creator/characters/my-abc123').send({ data: { ...sheet, age: 17 } })).status).toBe(400);
    expect((await agent.put('/v1/creator/characters/nora').send({ data: sheet })).status).toBe(400);
    const badVar = { ...sheet, variables: [{ key: 'x', label: 'X', initial: 200, min: 0, max: 100 }] };
    expect((await agent.put('/v1/creator/characters/my-abc123').send({ data: badVar })).status).toBe(400);
  });

  it('never lets another owner overwrite, read or delete someone else’s character', async () => {
    const { app } = setup();
    const a = await guest(app);
    const b = await guest(app);
    await a.put('/v1/creator/characters/my-shared1').send({ data: sheet });
    expect((await b.put('/v1/creator/characters/my-shared1').send({ data: sheet })).status).toBe(409);
    expect((await b.get('/v1/creator/characters')).body.characters).toHaveLength(0);
    expect((await b.get('/v1/creator/characters/my-shared1/versions')).status).toBe(404);
    expect((await b.delete('/v1/creator/characters/my-shared1')).body.removed).toBe(false);
    expect((await a.delete('/v1/creator/characters/my-shared1')).body.removed).toBe(true);
  });

  it('sends a published character back to review when it is edited', async () => {
    const { app, creator } = setup();
    const agent = await guest(app);
    await agent.put('/v1/creator/characters/my-pub001').send({ data: sheet });
    await creator.review('my-pub001', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    const edited = await agent.put('/v1/creator/characters/my-pub001').send({ data: { ...sheet, bio: '바뀐 소개' } });
    expect(edited.body.character.status).toBe('PENDING');
  });
});

describe('creator publishing', () => {
  it('only members can ask to publish', async () => {
    const { app } = setup();
    const agent = await guest(app);
    await agent.put('/v1/creator/characters/my-pubg01').send({ data: sheet });
    const res = await agent.post('/v1/creator/characters/my-pubg01/submit').send({ publishing: { visibility: 'PUBLIC' } });
    expect(res.status).toBe(200);
    expect(res.body.blocked).toBe('login_required');
  });

  it('lists approved public characters without the full sheet unless the creator allows it, and chat uses the stored sheet', async () => {
    const { app, creator } = setup();
    const agent = await guest(app);
    await agent.put('/v1/creator/characters/my-pubc01').send({ data: sheet, publishing: { visibility: 'PUBLIC', showPrompt: false } });
    await creator.review('my-pubc01', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    // 승인 직후 캐시 갱신 (서버에서는 어드민 심사 라우트가 한다)
    setPublishedRows(await creator.published(10));
    const list = await request(app).get('/v1/creator/public');
    expect(list.body.characters).toHaveLength(1);
    expect(list.body.characters[0]).toMatchObject({ id: 'my-pubc01', name: '강도현', stories: [{ id: 'office', title: '비서와 CEO' }] });
    expect(list.body.characters[0].sheet).toBeUndefined();
    expect(publishedSheet('my-pubc01')?.secret).toBe('비밀 계약이 있다');
    expect(characterPersona('my-pubc01', 'ko', publishedSheet('my-pubc01'))?.name).toBe('강도현');
  });

  it('does not apply a review to a version the admin never saw', async () => {
    const { app, creator } = setup();
    const agent = await guest(app);
    await agent.put('/v1/creator/characters/my-pubv01').send({ data: sheet });
    await agent.put('/v1/creator/characters/my-pubv01').send({ data: { ...sheet, bio: '바뀐 소개' } });
    expect(await creator.review('my-pubv01', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 })).toBeNull();
    expect((await creator.review('my-pubv01', { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 2 }))?.status).toBe('PUBLISHED');
  });
});

describe('creator operations settings', () => {
  afterEach(() => resetContentState());
  const withCreator = (patch: Partial<AppSettings['operations']['creator']>) => {
    const settings = appSettings();
    setContentState({ characters: [...allCharacterEntries()], worlds: [...allWorldEntries()], settings: { ...settings, operations: { ...settings.operations, creator: { ...settings.operations.creator, ...patch } } } });
  };

  it('turns the AI writer off and caps characters per person from the admin settings', async () => {
    const { app } = setup();
    const agent = await guest(app);
    withCreator({ aiWriter: false, maxCharacters: 1 });
    expect((await agent.post('/v1/creator/generate').send({ idea: '카페 사장' })).body.error.code).toBe('CREATOR_AI_OFF');
    expect((await agent.put('/v1/creator/characters/my-cap001').send({ data: sheet })).status).toBe(200);
    expect((await agent.put('/v1/creator/characters/my-cap002').send({ data: sheet })).status).toBe(409);
    expect((await agent.get('/v1/creator/characters')).body.max).toBe(1);
  });

  it('limits AI writer uses per person per day', async () => {
    const { app } = setup();
    const agent = await guest(app);
    withCreator({ aiDailyLimit: 1 });
    await agent.post('/v1/creator/interview').send({ messages: [{ role: 'user', content: '카페 사장' }] });
    const second = await agent.post('/v1/creator/interview').send({ messages: [{ role: 'user', content: '카페 사장' }] });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('CREATOR_AI_DAILY_LIMIT');
  });
});

describe('creator preview chat', () => {
  it('chats with an unsaved sheet and returns the new status', async () => {
    const { app } = setup();
    const agent = await guest(app);
    const res = await agent.post('/v1/creator/preview').send({ data: sheet, messages: [{ role: 'user', content: '정말 고마워요' }], locale: 'ko' });
    expect(res.status).toBe(200);
    expect(typeof res.body.reply).toBe('string');
    expect(res.body.creatorState.vars.affection).toBe(15);
    expect((await agent.get('/v1/creator/characters')).body.characters).toHaveLength(0);
  });

  it('shows the creator what their settings did (lore, values, creativity) without the internal prompt', async () => {
    const { app } = setup();
    const agent = await guest(app);
    const res = await agent.post('/v1/creator/preview').send({ data: { ...sheet, model: { creativity: 'high' } }, messages: [{ role: 'user', content: '태성그룹 얘기 들었어요. 고마워요' }], locale: 'ko' });
    expect(res.body.debug).toEqual({ lore: ['태성그룹'], events: [], vars: { affection: 15 }, turns: 1, ended: false, creativity: 'high' });
    expect(JSON.stringify(res.body)).not.toMatch(/system|Revision|# /);
    const { creativityOptions } = await import('../../conversation/persona/character');
    expect(creativityOptions({ ...sheet, model: { creativity: 'low' } } as never)).toEqual({ temperature: 0.6 });
    expect(creativityOptions(sheet as never)).toEqual({});
  });

  it('never saves a reference picture when there is no upload folder', async () => {
    const { app } = setup();
    const agent = await guest(app);
    const res = await agent.post('/v1/creator/image-read').send({ image: 'data:image/png;base64,iVBORw0KGgo=', keep: true });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('CREATOR_IMAGE_STORE_OFF');
  });

  it('refuses a sheet that reads as underage', async () => {
    const { app } = setup();
    const agent = await guest(app);
    const res = await agent.post('/v1/creator/preview').send({ data: { ...sheet, occupation: '고등학생' }, messages: [{ role: 'user', content: '안녕' }] });
    expect(res.body.blocked).toBe('minor');
  });
});

describe('creator reports, remix and stats', () => {
  async function publish(app: Parameters<typeof request.agent>[0], creator: ReturnType<typeof createInMemoryCreatorStore>, id: string, publishing: Record<string, unknown> = {}) {
    const owner = await guest(app);
    await owner.put(`/v1/creator/characters/${id}`).send({ data: sheet, publishing: { visibility: 'PUBLIC', ...publishing } });
    await creator.review(id, { status: 'PUBLISHED', reviewNote: null, reviewedBy: 'admin', version: 1 });
    setPublishedRows(await creator.published(10));
    return owner;
  }
  afterEach(() => setPublishedRows([]));

  it('takes one report per person and hides a character after several minor/real-person reports', async () => {
    const { app, creator } = setup();
    await publish(app, creator, 'my-rep001');
    const first = await guest(app);
    expect((await first.post('/v1/creator/public/my-rep001/report').send({ reason: 'spam' })).body).toEqual({ ok: true });
    expect((await first.post('/v1/creator/public/my-rep001/report').send({ reason: 'minor' })).body).toEqual({ ok: true, already: true });
    expect((await first.post('/v1/creator/public/my-nope01/report').send({ reason: 'spam' })).status).toBe(404);
    expect((await first.post('/v1/creator/public/my-rep001/report').send({ reason: 'whatever' })).status).toBe(400);
    for (let i = 0; i < 3; i++) await (await guest(app)).post('/v1/creator/public/my-rep001/report').send({ reason: 'minor', details: '학생처럼 보여요' });
    // 미성년자 신고 3건 → 심사 대기로 내려 공개 목록에서 빠진다
    expect((await request(app).get('/v1/creator/public')).body.characters).toHaveLength(0);
    expect((await creator.adminGet('my-rep001'))?.status).toBe('PENDING');
    const reports = await creator.adminReports({ status: 'OPEN', take: 10 });
    expect(reports).toHaveLength(4);
    expect(reports[0]).toMatchObject({ characterName: '강도현', openCount: 4 });
    // 내리기: 캐릭터는 반려, 같은 캐릭터의 열린 신고는 모두 처리
    expect(await creator.resolveReport(reports[0]!.id, 'takedown', '미성년자로 보이는 설정', 'admin')).toEqual({ characterId: 'my-rep001' });
    expect((await creator.adminGet('my-rep001'))?.status).toBe('REJECTED');
    expect(await creator.adminReports({ status: 'OPEN', take: 10 })).toHaveLength(0);
    expect(await creator.resolveReport(reports[1]!.id, 'dismiss', '중복', 'admin')).toBeNull();
  });

  it('remixes only characters that allow it, credits the original and counts it', async () => {
    const { app, creator } = setup();
    await publish(app, creator, 'my-mix001', { allowRemix: true });
    await publish(app, creator, 'my-mix002', { allowRemix: false });
    const fan = await guest(app);
    expect((await fan.post('/v1/creator/public/my-mix002/remix')).body).toEqual({ blocked: 'not_allowed' });
    const res = await fan.post('/v1/creator/public/my-mix001/remix');
    expect(res.body.character).toMatchObject({ status: 'PRIVATE', remixOf: { id: 'my-mix001', name: '강도현' }, data: { name: '강도현' } });
    expect(res.body.character.id).toMatch(/^my-[a-f0-9]{18}$/);
    expect((await fan.get('/v1/creator/characters')).body.characters).toHaveLength(1);
    const stats = await (await guest(app)).get('/v1/creator/stats');
    expect(stats.status).toBe(200);
    expect((await creator.adminGet('my-mix001'))?.remixCount).toBe(1);
  });

  it('counts chats from other people (not the owner) and shows them in the owner stats', async () => {
    const { app, creator } = setup();
    const owner = await publish(app, creator, 'my-stat01');
    const ownerRow = await creator.adminGet('my-stat01');
    const ownerKey = `guest:${ownerRow!.guestTrialId}`;
    await creator.recordChat('my-stat01', ownerKey);
    await creator.recordChat('my-stat01', 'user:u1');
    await creator.recordChat('my-stat01', 'user:u1');
    await creator.recordChat('my-stat01', 'guest:other');
    const stats = (await owner.get('/v1/creator/stats')).body;
    expect(stats.items[0]).toMatchObject({ id: 'my-stat01', chats: 3, chatters: 2, remixes: 0, openReports: 0 });
    expect(stats.totals).toEqual({ chats: 3, chatters: 2, remixes: 0 });
  });
});
