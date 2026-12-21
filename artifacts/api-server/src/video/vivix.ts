import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { VideoModelInfo } from '@nexora/shared';
import { previousFrameNote, withReferenceImage } from '@nexora/prompt-rules';
import { vivixModelInfo, type VideoProvider, type VideoProviderStatus, type VideoSubmitInput } from './provider';

/**
 * Vivix W1.2 영상 생성 어댑터 (https://docs.vivix.ai/video-generation/w-video-generation)
 *   POST /v1/files/images      참조 이미지 올리기 (multipart "file") → data.url
 *   POST /v1/videos/jobs       생성 (요청 하나에 작업 하나) → data.results[0].job_id
 *   GET  /v1/videos/jobs/:id   상태: queued | processing | succeeded(video_url) | failed(error.code)
 * 응답은 { code, message, data } 형태이고 code 0 이 성공이다.
 * 참조 이미지는 우리 서버에 등록된 캐릭터 대표 이미지 하나만 올린다 (VideoSubmitInput 참고).
 */

export interface VivixOptions {
  apiKey: string;
  model: string;
  resolution: '720p' | '1080p' | '1440p';
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

type Envelope<T> = { code: number; message?: string; data: T | null };

/** 사용자에게 보여 줄 실패 이유 (업체 내부 메시지는 그대로 보내지 않는다) */
const FRIENDLY: Record<string, string> = {
  generation_failed: 'The video could not be generated.',
  generation_timeout: 'The video took too long.',
  generation_cancelled: 'The video was cancelled.',
};

export class VivixError extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
  /** 업체 심사에서 거절됨 (다시 시도해도 같다) */
  get rejectedContent() { return this.code === 30001 || this.code === 30009; }
}

const MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

export class VivixVideoProvider implements VideoProvider {
  readonly name = 'vivix';
  private readonly base: string;
  private readonly fetch: typeof fetch;

  constructor(private readonly opts: VivixOptions) {
    this.base = (opts.baseUrl ?? 'https://api.vivix.ai').replace(/\/+$/, '');
    this.fetch = opts.fetchImpl ?? fetch;
  }

  models(): VideoModelInfo[] {
    return [vivixModelInfo(this.opts.model, this.opts.resolution)];
  }

  private async call<T>(pathname: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
    const res = await this.fetch(`${this.base}${pathname}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.opts.apiKey}`, ...(init.headers ?? {}) },
      signal: signal ?? AbortSignal.timeout(30_000),
    });
    let body: Envelope<T> | null = null;
    try { body = (await res.json()) as Envelope<T>; } catch { /* 본문 없음 */ }
    if (!body || body.code !== 0 || body.data == null) {
      const code = body?.code ?? res.status;
      throw new VivixError(code, `Vivix ${pathname.split('/').slice(0, 3).join('/')} failed: code ${code}`);
    }
    return body.data;
  }

  /** 대표 이미지를 Vivix 에 올리고 주소를 받는다 (업체는 우리 서버 주소에 접근할 수 없을 수 있다) */
  private async uploadReference(input: { imageUrl?: string; imagePath?: string }, signal?: AbortSignal): Promise<string | undefined> {
    let bytes: Uint8Array | undefined;
    let type = 'image/png';
    let name = 'reference.png';
    if (input.imagePath) {
      bytes = await readFile(input.imagePath);
      const ext = path.extname(input.imagePath).toLowerCase();
      type = MIME[ext] ?? type;
      name = `reference${ext}`;
    } else if (input.imageUrl) {
      const res = await this.fetch(input.imageUrl, { signal: signal ?? AbortSignal.timeout(15_000) });
      if (!res.ok) return undefined;
      type = res.headers.get('content-type')?.split(';')[0] ?? type;
      name = `reference.${type.split('/')[1] ?? 'png'}`;
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    if (!bytes || bytes.byteLength > 10 * 1024 * 1024 || !Object.values(MIME).includes(type)) return undefined;
    const form = new FormData();
    form.append('file', new Blob([bytes], { type }), name);
    const data = await this.call<{ url: string }>('/v1/files/images', { method: 'POST', body: form }, signal);
    return data.url;
  }

  async submit(input: VideoSubmitInput, signal?: AbortSignal): Promise<{ providerJobId: string }> {
    const ref = input.imageUrl || input.imagePath ? await this.uploadReference(input, signal) : undefined;
    // 이어지는 영상: 앞 영상의 마지막 장면 그림도 올린다 (못 올리면 없이 만든다)
    const frame = input.previousFramePath ? await this.uploadReference({ imagePath: input.previousFramePath }, signal).catch(() => undefined) : undefined;
    // 참조 이미지를 쓰면 프롬프트에 "Image 1" 로 가리킨다 (문서 권장)
    // 이미지를 못 올렸으면 "Image 1" 언급을 빼서 없는 이미지를 가리키지 않게 한다
    const base = withReferenceImage(input.prompt, !!ref);
    const prompt = frame ? `${base}\n${previousFrameNote(ref ? 2 : 1)}` : base;
    const refImages = [ref, frame].filter((u): u is string => !!u).map((url) => ({ url }));
    const data = await this.call<{ results: { job_id: string; status: string }[] }>('/v1/videos/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: input.providerModel,
        jobs: [{
          prompt,
          duration: input.durationSec,
          aspect_ratio: input.aspectRatio,
          resolution: input.resolution,
          output_format: 'mp4',
          ...(refImages.length ? { ref_images: refImages } : {}),
        }],
      }),
    }, signal);
    const jobId = data.results?.[0]?.job_id;
    if (!jobId) throw new VivixError(-1, 'Vivix create returned no job id');
    return { providerJobId: jobId };
  }

  async status(job: { providerJobId: string }, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const data = await this.call<{ status: string; video_url?: string | null; error?: { code?: string } | null }>(
      `/v1/videos/jobs/${encodeURIComponent(job.providerJobId)}`, { method: 'GET' }, signal,
    );
    if (data.status === 'succeeded' && data.video_url) return { state: 'succeeded', url: data.video_url };
    if (data.status === 'failed') return { state: 'failed', error: FRIENDLY[data.error?.code ?? ''] ?? FRIENDLY.generation_failed! };
    return { state: 'running' };
  }
}
