import { describe, expect, it } from 'vitest';
import { customCharacterSchema } from '@nexora/shared';
import type { ChatRequest, LlmAdapter } from '../ai/types';
import { createCreatorWriter, sanitizeSheet } from './writer';

/** 순서대로 답하는 가짜 LLM: 실존 인물 검사 → 본문 */
function fakeLlm(answers: string[]) {
  const calls: ChatRequest[] = [];
  const llm: LlmAdapter = {
    name: 'fake', model: 'fake', supportsStreaming: false,
    async chat(req) { calls.push(req); return { content: answers.shift() ?? '', model: 'fake' }; },
    async *streamChat() { yield ''; },
  };
  return { llm, calls };
}

const sheetJson = JSON.stringify({
  name: '강도현', gender: 'MALE', age: 29, occupation: '태성그룹 전무', tagline: '차갑지만 너에게만 다정한',
  personality: '냉철하고 완벽주의지만 사용자에게만 다정하다', bio: '태성그룹의 후계자.', backstory: '10년 전 첫사랑과 헤어졌다.',
  lookPrompt: 'tall Korean man, short black hair, sharp eyes, navy suit', likes: '블랙커피', secret: '비밀 계약',
  relationship: '사용자는 새로 온 비서', speechStyle: '짧고 단정한 반말', sampleLines: ['늦었네.', '커피는 블랙으로.', 'x'.repeat(400)],
  neverDo: ['소리 지르기'], openingLine: '*서류를 내려놓는다* [강도현] : "늦었네."',
  scenarios: [{ id: 'Office Romance!', title: '비서와 CEO', setting: '회장실, 밤', userRole: '비서' }, { title: '10년 만의 재회', setting: '비 오는 카페' }],
  keywordBook: [{ keys: ['태성그룹'], content: '국내 최대 기업집단' }, { keys: [], content: '키 없는 항목은 버린다' }],
  tags: ['로맨스', '오피스'], traits: { warmth: 140, humor: '30', detail: 'x' }, style: { speech: 'casual', narration: 'story', bogus: 1 },
});

describe('creator AI writer', () => {
  it('turns one sentence into a full, clipped, schema-valid sheet', async () => {
    const { llm, calls } = fakeLlm(['FICTIONAL', sheetJson]);
    const out = await createCreatorWriter({ llm }).generate({ idea: '차갑고 까칠하지만 나에게만 다정한 재벌 2세', locale: 'ko', gender: 'MALE' });
    expect('data' in out).toBe(true);
    if (!('data' in out)) return;
    expect(out.data).toMatchObject({ name: '강도현', age: 29, gender: 'MALE', style: { speech: 'casual', narration: 'story' } });
    expect(out.data.sampleLines?.[2]?.length).toBe(150); // 길이 자름
    expect(out.data.traits).toEqual({ warmth: 100, humor: 30 }); // 0~100 으로 자르고 숫자 아닌 값은 버림
    expect(out.data.scenarios?.map((s) => s.id)).toEqual(['office-romance', '10']);
    expect(out.data.keywordBook).toHaveLength(1);
    expect(customCharacterSchema.safeParse(out.data).success).toBe(true);
    expect(calls[1]!.messages[0]!.content).toMatch(/19 or older/);
    expect(calls[1]!.messages[0]!.content).toMatch(/Writing language: Korean/);
  });

  it('keeps what the creator wrote themselves and fills only the rest (advanced 50:50)', async () => {
    const { llm, calls } = fakeLlm(['FICTIONAL', sheetJson]);
    const keep = { name: '윤서하', age: 31, personality: '말수는 적지만 행동으로 챙겨 준다', speechStyle: '낮고 느린 존댓말' };
    const out = await createCreatorWriter({ llm }).generate({ idea: '윤서하, 말수 적은 바텐더', locale: 'ko', gender: 'FEMALE', keep });
    if (!('data' in out)) throw new Error('blocked');
    expect(out.data).toMatchObject({ ...keep, gender: 'FEMALE' });
    expect(out.data.bio).toBe('태성그룹의 후계자.'); // 나머지는 AI 가 채운 값
    expect(calls[1]!.messages[1]!.content).toContain('Keep these values exactly');
    expect(calls[0]!.messages.map((m) => m.content).join('\n')).toContain('행동으로 챙겨'); // 직접 쓴 글도 실존 인물 검사를 거친다
    const none = fakeLlm([]);
    expect(await createCreatorWriter({ llm: none.llm }).generate({ idea: '바텐더', keep: { personality: '17살 고등학생' } })).toEqual({ blocked: 'minor' });
  });

  it('blocks minors and real people before calling the writer, and after it', async () => {
    const none = fakeLlm([]);
    const writer = createCreatorWriter({ llm: none.llm });
    expect(await writer.generate({ idea: '17살 고등학생 여자친구' })).toEqual({ blocked: 'minor' });
    expect(none.calls).toHaveLength(0);
    const real = fakeLlm(['REAL']);
    expect(await createCreatorWriter({ llm: real.llm }).generate({ idea: '그 유명한 배우랑 똑같은 남자' })).toEqual({ blocked: 'real_person' });
    const young = fakeLlm(['FICTIONAL', JSON.stringify({ ...JSON.parse(sheetJson), age: 17 })]);
    expect(await createCreatorWriter({ llm: young.llm }).generate({ idea: '어린 느낌의 캐릭터' })).toEqual({ blocked: 'minor' });
    const school = fakeLlm(['FICTIONAL', JSON.stringify({ ...JSON.parse(sheetJson), lookPrompt: 'a schoolgirl in uniform' })]);
    expect(await createCreatorWriter({ llm: school.llm }).generate({ idea: '교복 입은 캐릭터' })).toEqual({ blocked: 'minor' });
    const said = fakeLlm(['FICTIONAL', '{"blocked":"minor"}']);
    expect(await createCreatorWriter({ llm: said.llm }).generate({ idea: '귀여운 캐릭터' })).toEqual({ blocked: 'minor' });
    const unclear = fakeLlm(['maybe']);
    expect(await createCreatorWriter({ llm: unclear.llm }).generate({ idea: '평범한 회사원' })).toEqual({ blocked: 'failed' });
  });

  it('edits only what was asked, keeps name, variables and image, and flags a look change', async () => {
    const base = customCharacterSchema.parse({
      ...JSON.parse(sheetJson), style: { speech: 'casual' }, traits: undefined, sampleLines: ['늦었네.'], scenarios: undefined, keywordBook: undefined,
      imageUrl: '/v1/media/abc.png', variables: [{ key: 'affection', label: '호감도', initial: 0, min: 0, max: 100 }],
    });
    const { llm } = fakeLlm(['FICTIONAL', JSON.stringify({
      changes: { personality: '훨씬 다정하다', lookPrompt: 'tall Korean man, short blonde hair', name: '강도현', variables: [], imageUrl: 'https://evil.example/x.png' },
      summary: '더 다정하게, 금발로 바꿨어요',
    })]);
    const out = await createCreatorWriter({ llm }).edit(base, '조금 더 다정하게, 머리는 금발로', 'ko');
    if (!('data' in out)) throw new Error('blocked');
    expect(out.changed.sort()).toEqual(['lookPrompt', 'personality']);
    expect(out.lookChanged).toBe(true);
    expect(out.data.imageUrl).toBe('/v1/media/abc.png'); // AI 는 이미지·변수를 못 바꾼다
    expect(out.data.variables).toHaveLength(1);
    expect(out.summary).toContain('금발');
  });

  it('reads a reference image: blocks real-person photos and minors, and re-checks the text it returns', async () => {
    const img = 'data:image/png;base64,AAAA';
    const ok = fakeLlm([JSON.stringify({ kind: 'character', summary: '은발 단발의 일러스트 캐릭터, 차가운 분위기', look: 'anime style, short silver bob, violet eyes, long black coat', mood: 'cold, rainy night' }), 'FICTIONAL']);
    const out = await createCreatorWriter({ llm: ok.llm }).readImage(img, 'ko');
    expect(out).toEqual({ kind: 'character', summary: '은발 단발의 일러스트 캐릭터, 차가운 분위기', look: 'anime style, short silver bob, violet eyes, long black coat', mood: 'cold, rainy night' });
    expect(ok.calls[0]!.messages[1]!.images).toEqual([img]); // 이미지는 사내 LLM 에만 간다
    expect(ok.calls[0]!.messages[0]!.content).toMatch(/looks REAL/);
    expect(ok.calls[0]!.messages[0]!.content).toMatch(/look under 19/);
    for (const verdict of ['real_person', 'minor'] as const) {
      const b = fakeLlm([`{"blocked":"${verdict}"}`]);
      expect(await createCreatorWriter({ llm: b.llm }).readImage(img, 'ko')).toEqual({ blocked: verdict });
    }
    const school = fakeLlm([JSON.stringify({ kind: 'character', summary: '교복 입은 캐릭터', look: 'a schoolgirl in uniform', mood: '' })]);
    expect(await createCreatorWriter({ llm: school.llm }).readImage(img, 'ko')).toEqual({ blocked: 'minor' });
    const real = fakeLlm([JSON.stringify({ kind: 'character', summary: '공포에 질린 여성', look: 'Photorealistic 3D render, adult woman, dark hair', mood: '' })]);
    expect(await createCreatorWriter({ llm: real.llm }).readImage(img, 'ko')).toEqual({ blocked: 'real_person' });
    const junk = fakeLlm(['I see a nice picture']);
    expect(await createCreatorWriter({ llm: junk.llm }).readImage(img, 'ko')).toEqual({ blocked: 'failed' });
  });

  it('interviews one question at a time and knows when it is ready', async () => {
    const { llm, calls } = fakeLlm(['{"reply":"좋아요! 어떤 분위기가 좋아요? (달달 / 긴장감 / 코믹)","ready":false}']);
    const out = await createCreatorWriter({ llm }).interview([{ role: 'user', content: '오피스 로맨스 남자 캐릭터 만들고 싶어' }], 'ko');
    expect(out).toEqual({ reply: '좋아요! 어떤 분위기가 좋아요? (달달 / 긴장감 / 코믹)', ready: false });
    expect(calls[0]!.messages[0]!.content).toMatch(/ONE short, easy question/);
    expect(await createCreatorWriter({ llm: fakeLlm([]).llm }).interview([{ role: 'user', content: '중학생 캐릭터' }], 'ko')).toEqual({ blocked: 'minor' });
  });

  it('sanitizes odd LLM output without throwing', () => {
    expect(sanitizeSheet({ name: 42, age: 'x', scenarios: 'no', keywordBook: [null], traits: null })).toEqual({ keywordBook: [] });
  });
});

describe('sanitizeSheet keeps what the AI does not touch', () => {
  it('keeps story covers and episode endings when stories are rewritten', () => {
    const base = { scenarios: [{ id: 'ep1', title: '1화', setting: '카페', coverUrl: '/v1/media/abc.png', endWhen: { kind: 'turns' as const, count: 5 } }] };
    const out = sanitizeSheet({ scenarios: [{ id: 'ep1', title: '1화 새 제목', setting: '비 오는 카페' }] }, base as never);
    expect(out.scenarios).toEqual([{ id: 'ep1', title: '1화 새 제목', setting: '비 오는 카페', coverUrl: '/v1/media/abc.png', endWhen: { kind: 'turns', count: 5 } }]);
  });
});
