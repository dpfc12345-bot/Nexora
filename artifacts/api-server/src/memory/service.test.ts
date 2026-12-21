import { describe, expect, it } from 'vitest';
import type { ChatRequest, LlmAdapter } from '../ai';
import type { Embedder } from './embedder';
import { createMemoryService, parseExtraction } from './service';
import { createInMemoryMemoryStore } from './store';

/** 순서대로 정해 둔 JSON을 돌려주는 가짜 LLM (마지막 요청을 기록) */
function scriptedLlm(outputs: string[]) {
  const requests: ChatRequest[] = [];
  const llm: LlmAdapter = {
    name: 'scripted',
    model: 'scripted',
    supportsStreaming: false,
    async chat(req) {
      requests.push(req);
      return { content: outputs.shift() ?? '{}', model: 'scripted' } as never;
    },
    async *streamChat() {},
  };
  return { llm, requests };
}
/** 임베딩 없이 글자 유사도로 검색하는 경로 */
const noEmbed: Embedder = { model: 'none', embed: async () => null };

const U = { kind: 'user' as const, id: 'user-1' };
const C = 'yuna';
const say = (content: string) => [{ role: 'user' as const, content }];

describe('parseExtraction', () => {
  it('reads JSON wrapped in text and drops malformed items', () => {
    const ex = parseExtraction('sure!\n```json\n{"add":[{"text":"유저 고양이 이름은 보리","kind":"people","importance":9,"date":"2026-13-40"},{"text":""}],"update":[{"ref":"#1"}],"remove":["#2",3]}\n```');
    expect(ex.add).toEqual([{ text: '유저 고양이 이름은 보리', kind: 'people', importance: 5, date: null }]);
    expect(ex.update).toEqual([]);
    expect(ex.remove).toEqual(['#2']);
  });
  it('returns nothing for non-JSON', () => {
    expect(parseExtraction('no idea')).toEqual({ add: [], update: [], remove: [], state: {} });
  });
  it('reads the scene state and keeps only clean text fields', () => {
    const ex = parseExtraction('{"add":[],"state":{"place":"rooftop of the school at sunset","characterOutfit":"  a light blue   summer dress ","userOutfit":7,"mood":"happy","time":""}}');
    expect(ex.state).toEqual({ place: 'rooftop of the school at sunset', characterOutfit: 'a light blue summer dress' });
  });
});

describe('scene state (place, time, clothes) and video notes', () => {
  it('keeps the newest clothes: red first, then blue replaces it; place stays; chat reset clears it', async () => {
    const store = createInMemoryMemoryStore();
    const { llm, requests } = scriptedLlm([
      JSON.stringify({ add: [], state: { place: 'a beach at noon', characterOutfit: 'a red dress' } }),
      JSON.stringify({ add: [], state: { characterOutfit: 'a blue dress' } }),
      JSON.stringify({ add: [] }),
    ]);
    const svc = createMemoryService({ store, embedder: noEmbed, llm });
    const base = { owner: U, characterId: C, characterName: 'Yuna', lang: 'ko' as const };
    await svc.learn({ ...base, messages: say('해변에 왔어. 빨간 원피스 예쁘다') });
    expect(await store.getState(U, C)).toEqual({ place: 'a beach at noon', characterOutfit: 'a red dress' });
    await svc.learn({ ...base, messages: say('파란 원피스로 갈아입었네') });
    expect(await store.getState(U, C)).toEqual({ place: 'a beach at noon', characterOutfit: 'a blue dress' });
    // 바뀐 게 없으면 그대로
    await svc.learn({ ...base, messages: say('오늘 날씨 좋다') });
    expect(await store.getState(U, C)).toEqual({ place: 'a beach at noon', characterOutfit: 'a blue dress' });
    // 같은 LLM 호출에 지시가 들어 있다 (호출 수는 늘지 않는다)
    expect(requests).toHaveLength(3);
    expect(requests[0]!.messages[0]!.content).toContain('Also track the current scene state for future videos');
    // 다른 캐릭터·다른 사람과 섞이지 않는다
    expect(await store.getState(U, 'nora')).toEqual({});
    expect(await store.getState({ kind: 'guest', id: 'g1' }, C)).toEqual({});
    await store.removeAll(U, C);
    expect(await store.getState(U, C)).toEqual({});
  });

  it('remembers a finished video once and can recall it later', async () => {
    const store = createInMemoryMemoryStore();
    const svc = createMemoryService({ store, embedder: noEmbed, llm: scriptedLlm([]).llm });
    const note = { owner: U, characterId: C, text: 'A video was made of this moment — "비 오는 날의 고백": outside a café in the rain, evening. It ended with: Yuna steps under the umbrella.', kind: 'event' as const, importance: 3, date: '2026-12-21' };
    expect(await svc.remember(note)).toBe(true);
    expect(await svc.remember(note)).toBe(false);
    expect(store.all()).toHaveLength(1);
    const recalled = await svc.recall({ owner: U, characterId: C, messages: say('그때 비 오는 날 카페 앞에서 찍은 거 기억나?'), localTime: '2026-12-21 20:00 Mon' });
    expect(recalled.text).toContain('비 오는 날의 고백');
  });
});

describe('memory service', () => {
  it('learns facts, skips near-duplicates, updates and forgets by ref', async () => {
    const store = createInMemoryMemoryStore();
    /** LLM이 본 기존 기억에서 이 문장이 받은 번호 */
    const refOf = (req: ChatRequest, text: string) =>
      (JSON.parse(req.messages[1]!.content).existing as { ref: string; text: string }[]).find((m) => m.text === text)!.ref;
    const outputs: ((req: ChatRequest) => string)[] = [
      () => JSON.stringify({ add: [
        { text: '유저의 이름은 민준이다', kind: 'profile', importance: 5, date: null },
        { text: '유저는 고양이 보리를 키운다', kind: 'people', importance: 4, date: null },
        { text: '유저는 서울에 산다', kind: 'profile', importance: 3, date: null },
      ] }),
      // LLM이 이미 아는 사실을 또 추가 + 이사는 update
      (req) => JSON.stringify({
        add: [{ text: '유저는 고양이 보리를 키운다', kind: 'people', importance: 4, date: null }],
        update: [{ ref: refOf(req, '유저는 서울에 산다'), text: '유저는 부산으로 이사했다' }],
      }),
      (req) => JSON.stringify({ remove: [refOf(req, '유저는 고양이 보리를 키운다')] }),
    ];
    const llm: LlmAdapter = {
      name: 'scripted', model: 'scripted', supportsStreaming: false,
      async chat(req) { return { content: outputs.shift()!(req), model: 'scripted' } as never; },
      async *streamChat() {},
    };
    const svc = createMemoryService({ store, embedder: noEmbed, llm });
    const base = { owner: U, characterId: C, characterName: 'Yuna', lang: 'ko' as const };
    const texts = () => store.all().map((m) => m.text).sort();

    expect(await svc.learn({ ...base, messages: say('나 민준이야. 서울 살고 고양이 보리 키워') })).toEqual({ added: 3, updated: 0, removed: 0 });
    expect(await svc.learn({ ...base, messages: say('나 부산으로 이사했어! 보리도 같이 왔어') })).toEqual({ added: 0, updated: 2, removed: 0 });
    expect(texts()).toEqual(['유저는 고양이 보리를 키운다', '유저는 부산으로 이사했다', '유저의 이름은 민준이다']);
    expect(await svc.learn({ ...base, messages: say('보리 얘기는 잊어줘') })).toEqual({ added: 0, updated: 0, removed: 1 });
    expect(texts()).toEqual(['유저는 부산으로 이사했다', '유저의 이름은 민준이다']);
  });

  it('keeps memories per user and character', async () => {
    const store = createInMemoryMemoryStore();
    const { llm } = scriptedLlm([JSON.stringify({ add: [{ text: '유저는 매운 라면을 좋아한다', kind: 'preference', importance: 3 }] })]);
    const svc = createMemoryService({ store, embedder: noEmbed, llm });
    await svc.learn({ owner: U, characterId: C, characterName: 'Yuna', lang: 'ko', messages: say('나 매운 라면 좋아해') });
    expect((await svc.recall({ owner: U, characterId: 'mira', messages: say('라면 먹을까') })).text).toBe('');
    expect((await svc.recall({ owner: { kind: 'guest' as const, id: 'user-1' }, characterId: C, messages: say('라면 먹을까') })).text).toBe('');
    expect((await svc.recall({ owner: U, characterId: C, messages: say('오늘 라면 먹을까') })).text).toContain('매운 라면');
  });

  it('recalls core facts, upcoming events and relevant memories only', async () => {
    const store = createInMemoryMemoryStore();
    const add = (text: string, kind: 'profile' | 'event' | 'preference' | 'people', importance: number, eventDate: string | null = null) =>
      store.create(U, C, { text, kind, importance, eventDate, embedding: [], embeddingModel: null });
    await add('유저의 이름은 민준이다', 'profile', 5);
    await add('유저는 12월 18일에 면접이 있다', 'event', 4, '2026-12-18');
    await add('유저는 작년 여름에 제주도 여행을 갔다', 'event', 3, '2025-08-01');
    await add('유저는 고양이 보리를 키운다', 'people', 4);
    await add('유저는 민트초코를 싫어한다', 'preference', 2);
    await add('유저는 아침에 커피를 마신다', 'preference', 2);
    await add('유저는 지하철로 출근한다', 'preference', 2);

    const r = await createMemoryService({ store, embedder: noEmbed, llm: scriptedLlm([]).llm }).recall({
      owner: U,
      characterId: C,
      messages: say('보리가 오늘 아팠어'),
      localTime: '2026-12-15 21:00 Tue',
    });
    expect(r.text).toContain('민준'); // 핵심 정보는 항상
    expect(r.text).toContain('(2026-12-18, in 3 days) 유저는 12월 18일에 면접이 있다'); // 다가오는 일정
    expect(r.text).toContain('보리'); // 지금 이야기와 관련
    expect(r.text).not.toContain('민트초코');
    expect(r.text).not.toContain('제주도');
  });

  it('uses embeddings when available', async () => {
    const store = createInMemoryMemoryStore();
    // 2차원 가짜 임베딩: "고양이" 관련은 [1,0], 나머지 [0,1]
    const vec = (t: string) => (/고양이|보리|cat/.test(t) ? [1, 0] : [0, 1]);
    const embedder: Embedder = { model: 'fake', embed: async (ts) => ts.map(vec) };
    await store.create(U, C, { text: '유저는 고양이 보리를 키운다', kind: 'people', importance: 3, eventDate: null, embedding: [1, 0], embeddingModel: 'fake' });
    await store.create(U, C, { text: '유저는 회계사다', kind: 'profile', importance: 3, eventDate: null, embedding: [0, 1], embeddingModel: 'fake' });
    for (const t of ['유저는 회계사 시험을 준비한다', '유저는 여름을 좋아한다', '유저는 등산을 한다', '유저는 피아노를 친다', '유저는 서울에 산다', '유저는 아침형 인간이다'])
      await store.create(U, C, { text: t, kind: 'preference', importance: 3, eventDate: null, embedding: [0, 1], embeddingModel: 'fake' });
    const r = await createMemoryService({ store, embedder, llm: scriptedLlm([]).llm }).recall({ owner: U, characterId: C, messages: say('my cat is sick') });
    expect(r.text).toBe('- 유저는 고양이 보리를 키운다');
  });

  it('includes every memory while there are only a few', async () => {
    const store = createInMemoryMemoryStore();
    await store.create(U, C, { text: '지수는 매일 아침 필라테스를 다닌다', kind: 'preference', importance: 2, eventDate: null, embedding: [], embeddingModel: null });
    const r = await createMemoryService({ store, embedder: noEmbed, llm: scriptedLlm([]).llm }).recall({ owner: U, characterId: C, messages: say('오늘 운동 너무 빡셌어') });
    expect(r.text).toBe('- 지수는 매일 아침 필라테스를 다닌다');
  });
});
