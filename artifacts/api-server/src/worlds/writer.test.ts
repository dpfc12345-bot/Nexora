import { describe, expect, it } from 'vitest';
import { pickWorldTerms } from '@nexora/prompt-rules';
import { MockAdapter } from '../ai/adapters/mock';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import type { ChatRequest, ChatResult, LlmAdapter } from '../ai/types';
import { createWorldWriter, sanitizeWorld } from './writer';

/** 실존 인물 검사 → 초안 순서로 정해진 답을 돌려주는 가짜 LLM */
function scripted(answers: string[]): LlmAdapter & { calls: ChatRequest[] } {
  const calls: ChatRequest[] = [];
  return {
    name: 'scripted', model: 'scripted', supportsStreaming: false, calls,
    async chat(req: ChatRequest): Promise<ChatResult> { calls.push(req); return { content: answers.shift() ?? '', model: 'scripted', finishReason: 'stop' }; },
    // eslint-disable-next-line require-yield
    async *streamChat() { throw new Error('not used'); },
  };
}

const draftJson = {
  name: '쌍월 사막국', genre: '사막 판타지', tagline: '물 한 방울이 금보다 귀한 곳', tone: '건조하고 장엄한', era: '가상의 고대',
  place: '달이 두 개 뜨는 붉은 사막과 오아시스 도시들',
  places: [{ name: '샘의 궁', about: '무녀들이 물을 나누는 궁전' }, { name: '', about: '이름 없는 장소는 버린다' }],
  history: '300년 전 대가뭄 이후 무녀들이 물을 쥐었다.', powers: '물을 부르는 주술. 쓸 때마다 몸의 물이 마른다.', society: '물이 화폐다. 한 잔이 하루 품삯.',
  groups: [{ name: '샘의 무녀단', about: '물을 쥔 사제들' }],
  terms: [{ word: '물표', meaning: '물 한 잔과 바꾸는 증표' }, { word: '쌍월제', meaning: '두 달이 겹치는 밤의 축제' }],
  premise: '오아시스 하나가 말라 간다.', hooks: ['물표 위조범이 잡혀 온다'], rules: ['비는 오지 않는다'], avoid: ['총', '휴대폰'],
  narration: '장면 묘사를 먼저', extra: 'ignored',
};

describe('world AI draft', () => {
  it('keeps what the creator wrote and fills the rest from the in-house LLM', async () => {
    const llm = scripted(['FICTIONAL', JSON.stringify(draftJson), JSON.stringify(draftJson)]);
    const out = await createWorldWriter({ llm }).draft({ idea: '물이 화폐인 사막 왕국', locale: 'ko', keep: { name: '두 달의 사막', genre: '판타지' } });
    expect('data' in out).toBe(true);
    if (!('data' in out)) return;
    // 사용자가 쓴 칸이 이긴다
    expect(out.data.name).toBe('두 달의 사막');
    expect(out.data.genre).toBe('판타지');
    expect(out.data.places).toEqual([{ name: '샘의 궁', about: '무녀들이 물을 나누는 궁전' }]);
    expect(out.data.terms).toHaveLength(2);
    expect(out.filled).not.toContain('name');
    expect(out.filled).toEqual(expect.arrayContaining(['history', 'powers', 'society', 'terms', 'hooks', 'avoid', 'places']));
    // 프롬프트에 이미 쓴 칸과 안전 규칙이 들어간다
    const system = String(llm.calls[1]!.messages[0]!.content);
    expect(system).toContain('{"blocked":"minor"}');
    expect(String(llm.calls[1]!.messages[1]!.content)).toContain('"name":"두 달의 사막"');
    // 두 번에 나눠 쓴다: 1차는 뼈대만, 2차는 1차 결과를 받아 나머지
    expect(String(llm.calls[1]!.messages[1]!.content)).toContain('ONLY these fields: tagline, tone, era, place, places, history, powers, society.');
    expect(String(llm.calls[2]!.messages[1]!.content)).toContain('ONLY these fields: groups, terms, premise, hooks, rules, avoid, narration.');
    expect(String(llm.calls[2]!.messages[1]!.content)).toContain('"history":"300년 전 대가뭄');
  });

  it('refuses minors and real people before calling the writer, and honours the model saying no', async () => {
    const llm = scripted([]);
    expect(await createWorldWriter({ llm }).draft({ idea: '중학생들이 다니는 마법 학교' })).toEqual({ blocked: 'minor' });
    expect(llm.calls).toHaveLength(0);
    expect(await createWorldWriter({ llm: scripted(['REAL']) }).draft({ idea: '어떤 왕국 이야기' })).toEqual({ blocked: 'real_person' });
    expect(await createWorldWriter({ llm: scripted(['FICTIONAL', '{"blocked":"minor"}']) }).draft({ idea: '어떤 왕국 이야기' })).toEqual({ blocked: 'minor' });
  });

  it('retries once when the answer is not usable', async () => {
    const llm = scripted(['FICTIONAL', 'sorry', 'FICTIONAL', JSON.stringify(draftJson), JSON.stringify(draftJson)]);
    const out = await createWorldWriter({ llm }).draft({ idea: '사막 왕국' });
    expect('data' in out && out.data.name).toBe('쌍월 사막국');
    expect(await createWorldWriter({ llm: scripted(['FICTIONAL', 'x', 'FICTIONAL', 'y']) }).draft({ idea: '사막 왕국' })).toEqual({ blocked: 'failed' });
  });

  it('trims long and malformed fields', () => {
    const w = sanitizeWorld({ name: 'n'.repeat(50), hooks: Array.from({ length: 10 }, (_, i) => `hook ${i}`), terms: [{ word: 'a' }], history: 'x'.repeat(2000) });
    expect(w.name).toHaveLength(30);
    expect(w.hooks).toHaveLength(6);
    expect(w.terms).toBeUndefined();
    expect(w.history).toHaveLength(800);
    // 줄을 객체로 감싸 보내도 글만 꺼낸다
    expect(sanitizeWorld({ avoid: [{ avoid: '휴대폰' }, '총', { x: 1 }] }).avoid).toEqual(['휴대폰', '총']);
  });
});

describe('world details in the chat prompt', () => {
  it('adds mood, places, history, powers, society, hooks and taboos; glossary only when the word comes up', () => {
    expect(pickWorldTerms(draftJson.terms, '오늘 물표 있어?')).toEqual(['물표: 물 한 잔과 바꾸는 증표']);
    expect(pickWorldTerms(draftJson.terms, '안녕')).toEqual([]);
    const character = {
        id: 'my-x', name: '라일', gender: 'male', age: 28, occupation: '대상인', home: '쌍월 사막국', bio: '', personality: '', relationshipStyle: '', conversationStyle: '', interests: [],
        world: {
          name: '쌍월 사막국', genre: '사막 판타지', setting: '붉은 사막', premise: '', rules: [], userMade: true,
          tone: '건조하고 장엄한', places: ['샘의 궁: 무녀들이 물을 나누는 궁전'], history: '대가뭄', powers: '물의 주술', society: '물이 화폐',
          terms: ['물표: 물 한 잔과 바꾸는 증표'], hooks: ['물표 위조범이 잡혀 온다'], avoid: ['총', '휴대폰'],
        },
    } as never;
    const prompt = createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' }).inspect([{ role: 'user', content: '물표 있어?' }], { mode: 'caring', character, appLocale: 'ko' }).system;
    expect(prompt).toContain('- Mood: 건조하고 장엄한');
    expect(prompt).toContain('- Key places: 샘의 궁: 무녀들이 물을 나누는 궁전');
    expect(prompt).toContain('- History that still shapes the present: 대가뭄');
    expect(prompt).toContain('- How power works here: 물의 주술');
    expect(prompt).toContain('- World terms that just came up: 물표: 물 한 잔과 바꾸는 증표');
    expect(prompt).toContain('Story seeds from this world (use at most one');
    expect(prompt).toContain('never mention them, even in metaphors: 총, 휴대폰.');
  });
});
