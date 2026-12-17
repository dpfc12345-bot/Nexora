import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createVideoProvider, type VideoSubmitInput } from './provider';
import { KlingVideoProvider, MagiVideoProvider, PixverseVideoProvider, PrunaVideoProvider, ViduVideoProvider, WanVideoProvider } from './vendors';
import { saveVideoFile } from './result-file';
import { createMediaProvider, XaiImageProvider } from '../media/provider';

type Call = { url: string; init: RequestInit };
/** 주소에 key 가 들어 있으면 그 답을 준다. 실제 업체는 부르지 않는다 (비용 0) */
const fakeFetch = (calls: Call[], replies: Record<string, { status?: number; body: unknown }>) => (async (url: string | URL, init: RequestInit = {}) => {
  calls.push({ url: String(url), init });
  const key = Object.keys(replies).find((k) => String(url).includes(k));
  const r = key ? replies[key]! : { status: 404, body: {} };
  return new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const input = (over: Partial<VideoSubmitInput> = {}): VideoSubmitInput => ({
  id: 'job1', model: 'pruna', providerModel: 'x', prompt: 'A scene. Mira, exactly as in Image 1 (same face, same hair colour, hair length and hairstyle, same body and outfit), smiles.',
  durationSec: 6, aspectRatio: '9:16', resolution: '720p', ...over,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- 테스트에서 요청 본문을 자유롭게 들여다본다
const body = (c: Call) => JSON.parse(String(c.init.body)) as Record<string, any>;
const header = (c: Call, h: string) => (c.init.headers as Record<string, string>)[h];
const ref = (providerJobId: string) => ({ id: 'job1', providerJobId, createdAt: new Date(), aspectRatio: '9:16' });

describe('new video vendors (fake fetch, no real calls)', () => {
  it('Pruna: apikey + Model headers, audio on, result download carries the key', async () => {
    const calls: Call[] = [];
    const p = new PrunaVideoProvider({ apiKey: 'k1', model: 'p-video-2', fetchImpl: fakeFetch(calls, {
      '/predictions/status/': { body: { status: 'succeeded', generation_url: 'https://api.pruna.ai/v1/predictions/delivery/a.mp4' } },
      '/predictions': { body: { id: 'p1' } },
    }) });
    expect(await p.submit(input({ providerModel: 'p-video-2' }))).toEqual({ providerJobId: 'p1' });
    expect(header(calls[0]!, 'apikey')).toBe('k1');
    expect(header(calls[0]!, 'Model')).toBe('p-video-2');
    expect(body(calls[0]!).input).toMatchObject({ duration: 6, resolution: '720p', aspect_ratio: '9:16', save_audio: true });
    // 참조 이미지를 안 올리므로 'Image 1' 을 가리키지 않는다
    expect(body(calls[0]!).input.prompt).not.toContain('Image 1');
    expect(await p.status(ref('p1'))).toEqual({ state: 'succeeded', url: 'https://api.pruna.ai/v1/predictions/delivery/a.mp4' });
    await p.download('https://x/a.mp4', ref('p1'));
    expect(header(calls.at(-1)!, 'apikey')).toBe('k1');
  });

  it('Vidu: Token auth, text2video without image, reference2video with the character image', async () => {
    const calls: Call[] = [];
    const replies = {
      '/text2video': { body: { task_id: 11, state: 'created' } },
      '/reference2video': { body: { task_id: 12 } },
      '/creations': { body: { state: 'success', creations: [{ url: 'https://cdn.vidu/a.mp4' }] } },
      '/img.png': { body: {} },
    };
    const f = fakeFetch(calls, replies);
    const imgFetch = (async (url: string | URL, init?: RequestInit) => String(url).endsWith('.png')
      ? new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } }) : f(url, init)) as typeof fetch;
    const v = new ViduVideoProvider({ apiKey: 'k2', model: 'viduq3-turbo', fetchImpl: imgFetch });
    expect(await v.submit(input({ providerModel: 'viduq3-turbo' }))).toEqual({ providerJobId: '11' });
    expect(header(calls[0]!, 'Authorization')).toBe('Token k2');
    expect(body(calls[0]!)).toMatchObject({ model: 'viduq3-turbo', duration: 6, aspect_ratio: '9:16', resolution: '720p', audio: true });
    await v.submit(input({ providerModel: 'viduq3-turbo', imageUrl: 'https://us/img.png' }));
    const r = calls.find((c) => c.url.endsWith('/reference2video'))!;
    expect(body(r).subjects[0].images[0]).toMatch(/^data:image\/png;base64,/);
    expect(body(r).prompt).toContain('Image 1 shows ONLY the main character');
    expect(await v.status(ref('11'))).toEqual({ state: 'succeeded', url: 'https://cdn.vidu/a.mp4' });
  });

  it('Vidu errors log the real reason, not just "400"', async () => {
    const v = new ViduVideoProvider({ apiKey: 'k2', model: 'viduq3-turbo', fetchImpl: fakeFetch([], {
      // 실제 응답 모양 (2026-12-17 확인)
      '/text2video': { status: 400, body: { code: 400, reason: 'FieldInvalid', message: 'duration is invalid', metadata: { fields: 'duration' } } },
    }) });
    await expect(v.submit(input({ providerModel: 'viduq3-turbo' }))).rejects.toThrow(/FieldInvalid\(duration\)/);
  });

  it('PixVerse: API-KEY + fresh trace id, ErrCode checked even on HTTP 200, moderation = declined', async () => {
    const calls: Call[] = [];
    const p = new PixverseVideoProvider({ apiKey: 'k3', model: 'v6', fetchImpl: fakeFetch(calls, {
      '/video/text/generate': { body: { ErrCode: 0, Resp: { video_id: 99 } } },
      '/video/result/99': { body: { ErrCode: 0, Resp: { status: 7 } } },
    }) });
    expect(await p.submit(input({ providerModel: 'v6' }))).toEqual({ providerJobId: '99' });
    expect(header(calls[0]!, 'API-KEY')).toBe('k3');
    expect(header(calls[0]!, 'Ai-trace-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(body(calls[0]!)).toMatchObject({ model: 'v6', quality: '720p', duration: 6, aspect_ratio: '9:16', generate_audio_switch: true });
    expect((await p.status(ref('99'))).state).toBe('failed');
    const broke = new PixverseVideoProvider({ apiKey: 'k3', model: 'v6', fetchImpl: fakeFetch([], { '/generate': { body: { ErrCode: 500090 } } }) });
    await expect(broke.submit(input())).rejects.toThrow(/code 500090/);
  });

  it('MAGI-2: Bearer, 1080p, parts with text, audio on', async () => {
    const calls: Call[] = [];
    const m = new MagiVideoProvider({ apiKey: 'k4', model: 'magi-2', fetchImpl: fakeFetch(calls, {
      '/v2/generations/': { body: { status: 'succeeded', output: { videoUrl: 'https://cdn.sand/a.mp4' } } },
      '/v2/generations': { status: 202, body: { id: '987654321' } },
    }) });
    expect(await m.submit(input({ providerModel: 'magi-2' }))).toEqual({ providerJobId: '987654321' });
    expect(header(calls[0]!, 'Authorization')).toBe('Bearer k4');
    expect(body(calls[0]!)).toMatchObject({ model: 'magi-2', duration: 6, aspectRatio: '9:16', resolution: '1080p', generateAudio: true });
    expect(body(calls[0]!).parts[0].type).toBe('text');
    expect(await m.status(ref('987654321'))).toEqual({ state: 'succeeded', url: 'https://cdn.sand/a.mp4' });
  });

  it('Kling: model in the path, native audio, tasks query', async () => {
    const calls: Call[] = [];
    const k = new KlingVideoProvider({ apiKey: 'k5', model: 'kling-3.0', fetchImpl: fakeFetch(calls, {
      '/text-to-video/kling-3.0': { body: { code: 0, data: { id: 't1', status: 'submitted' } } },
      '/tasks?task_ids=t1': { body: { code: 0, data: [{ id: 't1', status: 'succeeded', outputs: [{ type: 'video', url: 'https://cdn.kling/a.mp4' }] }] } },
    }) });
    expect(await k.submit(input({ providerModel: 'kling-3.0' }))).toEqual({ providerJobId: 't1' });
    expect(calls[0]!.url).toBe('https://api-singapore.klingai.com/text-to-video/kling-3.0');
    expect(body(calls[0]!).settings).toEqual({ resolution: '720p', aspect_ratio: '9:16', duration: 6, audio: 'native' });
    expect(await k.status(ref('t1'))).toEqual({ state: 'succeeded', url: 'https://cdn.kling/a.mp4' });
    expect(k.models()[0]!.aspectRatios).toEqual(['9:16', '16:9', '1:1']);
  });

  it('Wan 3.0 (SandBase): model id in body, audio on, vendor prompt rewrite off', async () => {
    const calls: Call[] = [];
    const w = new WanVideoProvider({ apiKey: 'k6', model: 'alibaba/wan/3.0/text-to-video', fetchImpl: fakeFetch(calls, {
      // 실제 응답 모양 (2026-12-17 확인): outputs[]
      '/run/r1': { body: { id: 'r1', status: 'completed', outputs: [{ content_type: 'video/mp4', url: 'https://cdn.sandbase/a.mp4' }] } },
      '/run': { body: { id: 'r1', status: 'pending' } },
    }) });
    expect(await w.submit(input({ providerModel: 'alibaba/wan/3.0/text-to-video' }))).toEqual({ providerJobId: 'r1' });
    expect(body(calls[0]!)).toMatchObject({ model: 'alibaba/wan/3.0/text-to-video', generate_audio: true, prompt_extend: false, resolution: '720p' });
    expect(await w.status(ref('r1'))).toEqual({ state: 'succeeded', url: 'https://cdn.sandbase/a.mp4' });
  });

  it('turns on every vendor that has a key, VIDEO_PROVIDER first', () => {
    const p = createVideoProvider({
      VIDEO_PROVIDER: 'vivix', VIVIX_API_KEY: 'a', PRUNA_API_KEY: 'b', VIDU_API_KEY: 'c', PIXVERSE_API_KEY: 'd', SAND_API_KEY: 'e', KLING_API_KEY: 'f', SANDBASE_API_KEY: 'g',
    });
    expect(p.models().map((m) => m.id)).toEqual(['vivix', 'pruna', 'vidu', 'pixverse', 'magi', 'kling', 'wan']);
    expect(createVideoProvider({ VIDEO_PROVIDER: 'kling', VIVIX_API_KEY: 'a', KLING_API_KEY: 'f' }).models().map((m) => m.id)).toEqual(['kling', 'vivix']);
    expect(createVideoProvider({ VIDEO_PROVIDER: 'kling', VIVIX_API_KEY: 'a' }).name).toBe('none');
  });
});

describe('keeping results and Grok images in our storage', () => {
  let dir = '';
  afterAll(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  it('saves a finished video as /v1/files/video-<id>.mp4', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'nexora-vid-'));
    const url = await saveVideoFile(dir, 'cmAbC123', new Response(new Uint8Array([1, 2, 3])));
    expect(url).toBe('/v1/files/video-cmabc123.mp4');
    expect([...await readFile(path.join(dir, 'video-cmabc123.mp4'))]).toEqual([1, 2, 3]);
    await expect(saveVideoFile(dir, 'x', new Response('no', { status: 403 }))).rejects.toThrow(/403/);
    // 같은 작업을 동시에 받아도 임시 파일이 서로 부딪히지 않는다
    const both = await Promise.all([
      saveVideoFile(dir, 'same', new Response(new Uint8Array([1]))),
      saveVideoFile(dir, 'same', new Response(new Uint8Array([2]))),
    ]);
    expect(both).toEqual(['/v1/files/video-same.mp4', '/v1/files/video-same.mp4']);
  });

  it('Grok: adult fictional prompt, b64 saved locally, videos refused', async () => {
    dir ||= await mkdtemp(path.join(os.tmpdir(), 'nexora-vid-'));
    const calls: Call[] = [];
    const png = Buffer.from([137, 80, 78, 71]).toString('base64');
    const x = new XaiImageProvider({ apiKey: 'k7', model: 'grok-imagine-image-2.0', uploadsDir: dir, fetchImpl: fakeFetch(calls, {
      '/images/generations': { body: { data: [{ b64_json: png, mime_type: 'image/png' }] } },
    }) });
    const out = await x.generate({ id: 'g1', kind: 'image', prompt: 'silver hair, black coat', style: 'ILLUSTRATED', gender: 'FEMALE' });
    expect(out.url).toMatch(/^\/v1\/files\/look-[0-9a-f]{32}\.png$/);
    expect(header(calls[0]!, 'Authorization')).toBe('Bearer k7');
    const b = body(calls[0]!);
    expect(b).toMatchObject({ model: 'grok-imagine-image-2.0', n: 1, response_format: 'b64_json' });
    expect(b.prompt).toContain('fictional adult woman');
    expect(b.prompt).toContain('silver hair, black coat');
    await expect(x.generate({ id: 'g2', kind: 'video', prompt: 'x', style: 'REALISTIC' })).rejects.toThrow(/only images/);
    expect(createMediaProvider({ MEDIA_PROVIDER: 'xai' }, { uploadsDir: dir }).name).toBe('none');
    expect(createMediaProvider({ MEDIA_PROVIDER: 'xai', XAI_API_KEY: 'k' }, { uploadsDir: dir }).name).toBe('xai');
  });
});
