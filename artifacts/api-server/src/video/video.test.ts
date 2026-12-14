import { describe, expect, it } from 'vitest';
import type { VideoScene } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { buildSceneMessages, parseScene } from './scene';
import { formatVideoPrompt, promptBlockReason } from './prompts';
import { MockVideoProvider } from './provider';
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
  beats: ['Yuna peeks out from behind the counter', 'she lets out a relieved laugh', 'she reaches for the barista’s hand'],
  mood: 'nervous, then playful',
  camera: 'medium close-up, slow push-in',
  line: '갔다… 고마워요',
};

const fakeLlm = (content: string): LlmAdapter => ({
  name: 'fake', model: 'fake', supportsStreaming: false,
  async chat() { return { content, model: 'fake' }; },
  async *streamChat() { yield content; },
});

describe('video prompts', () => {
  it('formats a cinematic one-paragraph Seedance prompt with ordered beats and camera', () => {
    const { prompt, negativePrompt } = formatVideoPrompt('seedance', scene);
    expect(prompt).toMatch(/^Cinematic live-action/);
    expect(prompt).toContain('then she lets out a relieved laugh');
    expect(prompt).toContain('Camera: medium close-up, slow push-in.');
    expect(prompt).toContain('"갔다… 고마워요"');
    expect(negativePrompt).toBeUndefined();
  });
  it('formats a detailed Wan prompt with a negative prompt', () => {
    const { prompt, negativePrompt } = formatVideoPrompt('wan', scene);
    expect(prompt).toContain('Subject: Yuna Rose (adult)');
    expect(prompt).toContain('Their partner: barista');
    expect(prompt).toContain('Motion: Yuna peeks out');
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
    expect(parseScene(JSON.stringify({ ...scene, beats: ['she takes off her clothes, fully naked'] }))).toEqual({ blocked: 'explicit' });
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
