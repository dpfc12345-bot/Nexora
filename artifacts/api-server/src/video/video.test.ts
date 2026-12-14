import { describe, expect, it } from 'vitest';
import type { VideoScene } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { buildSceneMessages, normalizeShots, parseScene } from './scene';
import { formatVideoPrompt, promptBlockReason } from './prompts';
import { MockVideoProvider } from './provider';
import { buildIdeasMessages, parseIdeas } from './ideas';
import { createInMemoryVideoJobStore } from './store';
import { createVideoService } from './service';

const yuna: CharacterPersona = {
  id: 'yuna', name: 'Yuna Rose', gender: 'female', age: 25, occupation: 'Rising actress', home: 'Los Angeles',
  bio: 'A breakout star hiding from paparazzi behind your counter.', personality: 'Bubbly, dramatic',
  relationshipStyle: 'warm', conversationStyle: 'lively', interests: ['Movies'],
} as CharacterPersona;

const scene: VideoScene = {
  title: 'Hiding behind the counter',
  style: 'realistic',
  characters: [
    { name: 'Yuna Rose', who: 'character', appearance: 'young woman, long wavy brown hair, oversized cream hoodie, sunglasses pushed up' },
    { name: 'You', who: 'user', appearance: 'barista in a dark apron, seen over the shoulder' },
  ],
  setting: 'small cozy café, espresso machine, rain on the window',
  time: 'late evening',
  lighting: 'warm tungsten light, neon glow from outside',
  shots: [
    { start: 0, end: 3, camera: 'wide shot, slow dolly in', action: 'Yuna peeks out from behind the counter, eyes darting to the door' },
    { start: 3, end: 7, camera: 'medium close-up', action: 'she lets out a relieved laugh and slumps against the counter', line: '갔다… 고마워요' },
    { start: 7, end: 10, action: 'Yuna reaches for the barista’s hand and smiles shyly' },
  ],
  mood: 'nervous, then playful',
  camera: 'handheld, intimate, shallow focus',
};

const fakeLlm = (content: string): LlmAdapter => ({
  name: 'fake', model: 'fake', supportsStreaming: false,
  async chat() { return { content, model: 'fake' }; },
  async *streamChat() { yield content; },
});

describe('video prompts', () => {
  it('formats a Seedance prompt as a timeline of shots with camera and dialogue', () => {
    const { prompt, negativePrompt } = formatVideoPrompt('seedance', scene);
    expect(prompt).toMatch(/^Cinematic live-action/);
    const lines = prompt.split('\n');
    expect(lines[1]).toBe('[0-3s] Wide shot, slow dolly in: Yuna peeks out from behind the counter, eyes darting to the door.');
    expect(lines[2]).toBe('[3-7s] Medium close-up: She lets out a relieved laugh and slumps against the counter. Yuna Rose says softly: "갔다… 고마워요"');
    expect(lines[3]).toBe('[7-10s] Yuna reaches for the barista’s hand and smiles shyly.');
    expect(negativePrompt).toBeUndefined();
  });
  it('formats a detailed Wan prompt with a negative prompt', () => {
    const { prompt, negativePrompt } = formatVideoPrompt('wan', scene);
    expect(prompt).toContain('Subject: Yuna Rose (adult)');
    expect(prompt).toContain('Their partner: barista');
    expect(prompt).toContain('Timeline:\n[0-3s] Wide shot');
    expect(negativePrompt).toMatch(/nudity/);
  });
  it('uses an anime lead for illustrated characters', () => {
    expect(formatVideoPrompt('seedance', { ...scene, style: 'anime' }).prompt).toMatch(/^Anime-style/);
  });
  it('blocks explicit or minor content in (edited) prompts', () => {
    expect(promptBlockReason('She slowly undresses, naked on the bed')).toBe('explicit');
    expect(promptBlockReason('a high school girl in uniform kisses him')).toBe('minor');
    expect(promptBlockReason(formatVideoPrompt('seedance', scene).prompt)).toBeNull();
  });
});

describe('scene extraction', () => {
  it('asks for a PG-13 moment and includes the chat', () => {
    const [system, user] = buildSceneMessages({ character: yuna, messages: [{ role: 'user', content: '*그녀의 손을 잡았다' }] });
    expect(system!.content).toMatch(/PG-13/);
    expect(system!.content).toContain('Yuna Rose (woman, 25 years old');
    expect(user!.content).toContain('USER: *그녀의 손을 잡았다');
  });
  it('parses JSON even when wrapped in prose, and clips long fields', () => {
    const r = parseScene(`Here you go:\n${JSON.stringify({ ...scene, setting: 'x'.repeat(500) })}\nDone`);
    expect('scene' in r && r.scene.setting.length).toBe(300);
  });
  it('passes through blocked answers and rejects junk', () => {
    expect(parseScene('{"blocked":"explicit"}')).toEqual({ blocked: 'explicit' });
    expect(parseScene('no json here')).toEqual({ blocked: 'no_scene' });
    expect(parseScene(JSON.stringify({ ...scene, shots: [{ start: 0, end: 5, action: 'she takes off her clothes, fully naked' }] }))).toEqual({ blocked: 'explicit' });
  });
  it('asks for a timeline that fits the chosen length', () => {
    const sys = buildSceneMessages({ character: yuna, durationSec: 15, messages: [{ role: 'user', content: 'hi' }] })[0]!.content;
    expect(sys).toContain('ONE 15-second video');
    expect(sys).toContain('0-3, 3-7, 7-11, 11-15');
  });
  it('repairs shot times so they cover the whole video without gaps', () => {
    // LLM 이 10초 기준으로 썼는데 15초 영상이면 비율대로 늘린다
    expect(normalizeShots(scene.shots, 15).map((s) => [s.start, s.end])).toEqual([[0, 5], [5, 11], [11, 15]]);
    // 겹치거나 엉터리 시간
    expect(normalizeShots([{ start: 0, end: 4 }, { start: 2, end: 1 }, { start: 'x', end: 9 }], 5).map((s) => [s.start, s.end])).toEqual([[0, 3], [3, 5]]);
    const r = parseScene(JSON.stringify(scene), 15);
    expect('scene' in r && r.scene.shots.at(-1)!.end).toBe(15);
  });
});

describe('scene ideas', () => {
  const idea = (o: object = {}) => ({ title: '우산 속 고백', summary: '비 오는 카페 앞, 유나가 우산 아래로 다가온다.', durationSec: 15, focus: 'Outside the café in the rain, Yuna steps under the umbrella and smiles.', ...o });
  it('asks for ideas with titles in the chat language and an English focus', () => {
    const sys = buildIdeasMessages({ character: yuna, locale: 'ko', messages: [{ role: 'user', content: 'hi' }] })[0]!.content;
    expect(sys).toContain('written in Korean');
    expect(sys).toMatch(/PG-13/);
  });
  it('keeps valid ideas, fixes bad lengths and drops explicit ones', () => {
    const r = parseIdeas(JSON.stringify({ ideas: [idea(), idea({ durationSec: 7 }), idea({ focus: 'she undresses, fully naked' }), { title: 1 }] }));
    expect('ideas' in r && r.ideas.map((i) => i.durationSec)).toEqual([15, 10]);
  });
  it('reports explicit when every idea is explicit, and passes blocked answers', () => {
    expect(parseIdeas(JSON.stringify({ ideas: [idea({ summary: '섹스 장면' })] }))).toEqual({ blocked: 'explicit' });
    expect(parseIdeas('{"blocked":"minor"}')).toEqual({ blocked: 'minor' });
    expect(parseIdeas('nope')).toEqual({ blocked: 'no_scene' });
  });
});

describe('video service', () => {
  const owner = { kind: 'guest' as const, id: 'trial1' };
  const make = (limit = 2) => createVideoService({
    llm: fakeLlm(JSON.stringify(scene)), provider: new MockVideoProvider(0), store: createInMemoryVideoJobStore(), dailyLimit: limit,
  });
  const job = (requestId: string, prompt = formatVideoPrompt('seedance', scene).prompt) => ({
    requestId, characterId: 'yuna', model: 'seedance' as const, prompt, durationSec: 5, aspectRatio: '9:16' as const,
  });

  it('drafts a model-specific prompt from the chat', async () => {
    const d = await make().draft({ character: yuna, model: 'wan', messages: [{ role: 'user', content: '숨겨줘서 고마워요' }] });
    expect(d.blocked).toBeUndefined();
    expect(d.prompt).toContain('Subject: Yuna Rose');
    expect(d.negativePrompt).toBeDefined();
  });
  it('refuses to draft when the chat suggests a minor, without calling the LLM', async () => {
    const svc = createVideoService({ llm: { ...fakeLlm(''), chat: () => { throw new Error('should not be called'); } }, provider: new MockVideoProvider(0), store: createInMemoryVideoJobStore(), dailyLimit: 5 });
    const d = await svc.draft({ character: yuna, model: 'seedance', messages: [{ role: 'user', content: '나 중학생인데' }] });
    expect(d.blocked).toBe('minor');
  });
  it('creates a job, is idempotent per requestId, and completes via the provider', async () => {
    const svc = make();
    const a = await svc.createJob(owner, job('req_aaaaaaaaaaaa'));
    expect(a.kind).toBe('ok');
    const again = await svc.createJob(owner, job('req_aaaaaaaaaaaa'));
    expect(again.kind === 'ok' && a.kind === 'ok' && again.job.id === a.job.id).toBe(true);
    if (a.kind !== 'ok') return;
    expect(a.job.status).toBe('RUNNING');
    const done = await svc.getJob(owner, a.job.id);
    expect(done?.status).toBe('SUCCEEDED');
    expect(done?.resultUrl).toMatch(/^\/v1\/video\/mock\//);
    expect(await svc.getJob({ kind: 'guest', id: 'someone-else' }, a.job.id)).toBeNull();
    expect((await svc.createJob({ kind: 'user', id: 'u2' }, job('req_aaaaaaaaaaaa'))).kind).toBe('conflict');
  });
  it('enforces the daily limit and blocks explicit edits', async () => {
    const svc = make(1);
    expect((await svc.createJob(owner, job('req_bbbbbbbbbbbb', 'She is fully naked on the bed, explicit sex scene'))).kind).toBe('blocked');
    expect((await svc.createJob(owner, job('req_cccccccccccc'))).kind).toBe('ok');
    expect((await svc.createJob(owner, job('req_dddddddddddd'))).kind).toBe('limit');
    expect(await svc.remainingToday(owner)).toBe(0);
  });
  it('rejects options the model does not support', async () => {
    expect((await make().createJob(owner, { ...job('req_eeeeeeeeeeee'), durationSec: 7 })).kind).toBe('unsupported');
  });
});
