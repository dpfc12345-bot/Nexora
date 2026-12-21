import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MockAdapter } from '../ai/adapters/mock';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import { setPublishedRows } from '../creator/published';
import { createInMemoryCreatorStore, type CreatorRow } from '../creator/store';
import type { GuestStore, TrialRecord } from '../guest/store';
import { createApp } from '../http/app';
import { characterUses, noteCharacterUse, startAssetLedger } from './ledger';
import { createInMemoryAssetUseStore } from './store';
import { usageSummary } from './summary';

const sheet = { name: '강도현', gender: 'MALE', age: 29, occupation: 'CEO', personality: '냉철함', bio: '후계자' };
const row = (id: string, userId: string, over: Partial<CreatorRow> = {}): CreatorRow => ({
  id, userId, guestTrialId: null, data: sheet, name: sheet.name, status: 'PUBLISHED', visibility: 'PUBLIC', rating: 'GENERAL',
  allowRemix: true, allowVideo: true, showPrompt: false, reviewNote: null, reviewedAt: null, reviewedBy: null, version: 1,
  createdAt: new Date(), updatedAt: new Date(), ...over,
});
const flush = () => new Promise((r) => setTimeout(r, 5));

afterEach(() => { startAssetLedger(null); setPublishedRows([]); });

describe('usage ledger (who used whose creation; no money)', () => {
  it('records a use by someone else, never by the owner, never for unpublished characters', () => {
    setPublishedRows([row('my-orig01', 'ann'), row('my-priv01', 'ann', { status: 'PRIVATE' })]);
    expect(characterUses('CHAT_REPLY', 'user:bob', 'my-orig01')).toEqual([
      { kind: 'CHAT_REPLY', actorKey: 'user:bob', assetType: 'CHARACTER', assetId: 'my-orig01', ownerKey: 'user:ann', role: 'DIRECT' },
    ]);
    expect(characterUses('CHAT_REPLY', 'user:ann', 'my-orig01')).toEqual([]);
    expect(characterUses('CHAT_REPLY', 'user:bob', 'my-priv01')).toEqual([]);
    expect(characterUses('CHAT_REPLY', 'user:bob', 'yuna')).toEqual([]);
  });

  it('a remix in use also credits the original creator (ORIGIN), but not to themselves', () => {
    setPublishedRows([row('my-orig01', 'ann'), row('my-mix001', 'cat', { remixOf: 'my-orig01' }), row('my-self01', 'ann', { remixOf: 'my-orig01' })]);
    expect(characterUses('VIDEO_CREATED', 'guest:g9', 'my-mix001', 'job1')).toEqual([
      { kind: 'VIDEO_CREATED', actorKey: 'guest:g9', assetType: 'CHARACTER', assetId: 'my-mix001', ownerKey: 'user:cat', role: 'DIRECT', refId: 'job1' },
      { kind: 'VIDEO_CREATED', actorKey: 'guest:g9', assetType: 'CHARACTER', assetId: 'my-orig01', ownerKey: 'user:ann', role: 'ORIGIN', viaId: 'my-mix001', refId: 'job1' },
    ]);
    // 원작자 본인이 리믹스를 쓰면 리믹스 주인 줄만
    expect(characterUses('CHAT_REPLY', 'user:ann', 'my-mix001').map((u) => u.role)).toEqual(['DIRECT']);
    // 자기 캐릭터를 자기가 리믹스한 것: 원작 줄을 따로 적지 않는다
    expect(characterUses('CHAT_REPLY', 'user:bob', 'my-self01').map((u) => u.role)).toEqual(['DIRECT']);
  });

  it('writes one line per use; the same video job is written once', async () => {
    const ledger = createInMemoryAssetUseStore();
    startAssetLedger(ledger);
    setPublishedRows([row('my-orig01', 'ann'), row('my-mix001', 'cat', { remixOf: 'my-orig01' })]);
    noteCharacterUse('CHAT_REPLY', 'user:bob', 'my-orig01');
    noteCharacterUse('CHAT_REPLY', 'user:bob', 'my-orig01');
    noteCharacterUse('CHAT_REPLY', 'guest:g1', 'my-mix001');
    noteCharacterUse('VIDEO_CREATED', 'user:bob', 'my-mix001', 'job1');
    noteCharacterUse('VIDEO_CREATED', 'user:bob', 'my-mix001', 'job1');
    noteCharacterUse('CHAT_REPLY', 'user:ann', 'my-orig01');
    await flush();
    expect(ledger.all()).toHaveLength(6);
    const ann = usageSummary([{ id: 'my-orig01', name: '강도현' }], await ledger.countsForOwner('user:ann'), 30);
    expect(ann.items[0]).toMatchObject({ id: 'my-orig01', chats: 2, chatters: 1, videos: 0, viaRemix: { chats: 1, videos: 1 } });
    expect(ann.totals).toEqual({ chats: 2, videos: 0, viaRemixChats: 1, viaRemixVideos: 1 });
    const cat = usageSummary([{ id: 'my-mix001', name: '강도현' }], await ledger.countsForOwner('user:cat'), 30);
    expect(cat.items[0]).toMatchObject({ chats: 1, chatters: 1, videos: 1, viaRemix: { chats: 0, videos: 0 } });
    // 기간 밖 기록은 세지 않는다
    expect(await ledger.countsForOwner('user:ann', new Date(Date.now() + 60_000))).toEqual([]);
  });

  it('GET /v1/creator/usage shows my creations with counts and no money fields', async () => {
    const trials = new Map<string, TrialRecord>();
    let seq = 0;
    const store: GuestStore = {
      async create(hash, expiresAt) { const r = { id: `g${++seq}`, used: 0, expiresAt }; trials.set(hash, r); return r; },
      async find(hash) { return trials.get(hash) ?? null; },
      async reserve() { return { kind: 'exhausted' }; }, async complete() {}, async release() {}, async recover() {},
    };
    const creator = createInMemoryCreatorStore();
    const ledger = createInMemoryAssetUseStore();
    const app = createApp({
      env: { NODE_ENV: 'test', QA_CHAT_ENABLED: false, QA_CHAT_RATE_LIMIT_PER_MIN: 60 }, llm: new MockAdapter(),
      guestPreview: { store, chat: createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' }), session: { secret: 'test-only-guest-secret-not-a-real-key', secure: false } },
      creator, usage: ledger,
    });
    expect((await request(app).get('/v1/creator/usage')).status).toBe(401);
    const owner = request.agent(app);
    await owner.get('/v1/guest/session');
    expect((await owner.put('/v1/creator/characters/my-use001').send({ data: sheet })).status).toBeLessThan(300);
    await ledger.record([
      { kind: 'CHAT_REPLY', actorKey: 'user:bob', assetType: 'CHARACTER', assetId: 'my-use001', ownerKey: 'guest:g1', role: 'DIRECT' },
      { kind: 'VIDEO_CREATED', actorKey: 'user:bob', assetType: 'CHARACTER', assetId: 'my-use001', ownerKey: 'guest:g1', role: 'DIRECT', refId: 'j1' },
      { kind: 'CHAT_REPLY', actorKey: 'user:bob', assetType: 'CHARACTER', assetId: 'someone-elses', ownerKey: 'user:zed', role: 'DIRECT' },
    ]);
    const res = await owner.get('/v1/creator/usage?days=7');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      days: 7,
      items: [{ assetType: 'CHARACTER', id: 'my-use001', name: '강도현', chats: 1, chatters: 1, videos: 1, viaRemix: { chats: 0, videos: 0 } }],
      totals: { chats: 1, videos: 1, viaRemixChats: 0, viaRemixVideos: 0 },
    });
  });
});
