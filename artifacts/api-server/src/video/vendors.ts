import { randomUUID } from 'node:crypto';
import { VIDEO_ASPECT_RATIOS, VIDEO_DURATIONS, type VideoAspectRatio, type VideoModelId, type VideoModelInfo, type VideoResolution } from '@nexora/shared';
import { withReferenceImage } from '@nexora/prompt-rules';
import type { VideoJobRef, VideoProvider, VideoProviderStatus, VideoSubmitInput } from './provider';
import { VIDEO_DECLINED, VIDEO_FAILED, VideoVendorError, dataUrl, readJson, readReferenceImage } from './vendor-common';

/**
 * 새 영상 업체 어댑터 (2026-12-17 각 업체 공식 문서 확인). 모두 소리(오디오) 켜짐이 기본.
 *   Pruna P-Video   https://docs.api.pruna.ai          헤더 apikey, 결과는 1시간 뒤 삭제 + 받을 때도 키 필요
 *   Vidu Q3         https://platform.vidu.com/docs     헤더 Authorization: Token, 결과 24시간
 *   PixVerse V6     https://docs.platform.pixverse.ai  헤더 API-KEY + Ai-trace-id, HTTP 200 이어도 ErrCode 확인
 *   MAGI-2          https://platform.sand.ai/docs      Bearer, 1080p 만, 결과 60분
 *   Kling 3.0       https://kling.ai/document-api      Bearer (API Key 방식), 결과 30일
 *   Wan 3.0         https://www.sandbase.ai (SandBase) Bearer, 결과 7일, 부정 프롬프트 없음
 * 결과 주소는 금방 만료되므로 service 가 완료 즉시 우리 저장소로 받아 둔다 (download).
 * 참조 이미지는 '참조'로 받는 업체(Vidu·MAGI-2)만 쓴다. 첫 장면으로만 받는 업체는 영상이 대표 이미지 그대로 시작하고
 * 비율도 이미지를 따라가 버려서 쓰지 않는다.
 */

type Usd = Partial<Record<VideoResolution, number>>;

function info(
  id: VideoModelId, label: string, providerModel: string, resolutions: VideoResolution[], defaultResolution: VideoResolution | undefined,
  opts: { aspectRatios?: readonly VideoAspectRatio[]; imageReference?: boolean; usd?: Usd } = {},
): VideoModelInfo {
  const first = defaultResolution && resolutions.includes(defaultResolution) ? defaultResolution : resolutions[0]!;
  return {
    id, label, providerModel,
    durations: [...VIDEO_DURATIONS],
    aspectRatios: [...(opts.aspectRatios ?? VIDEO_ASPECT_RATIOS)],
    imageReference: opts.imageReference ?? false,
    resolutions: [first, ...resolutions.filter((r) => r !== first)],
    ...(opts.usd ? { usdPerSecond: opts.usd } : {}),
  };
}

export interface VendorOptions {
  apiKey: string;
  model: string;
  resolution?: VideoResolution;
  /** 소리 넣기 (기본 켜짐) */
  audio?: boolean;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/** 공통: JSON 요청 + 실패를 VideoVendorError 로 */
abstract class JsonVendor implements VideoProvider {
  abstract readonly name: string;
  protected readonly base: string;
  protected readonly fetch: typeof fetch;
  protected readonly audio: boolean;
  constructor(protected readonly opts: VendorOptions, defaultBase: string) {
    this.base = (opts.baseUrl ?? defaultBase).replace(/\/+$/, '');
    this.fetch = opts.fetchImpl ?? fetch;
    this.audio = opts.audio ?? true;
  }
  abstract models(): VideoModelInfo[];
  abstract submit(input: VideoSubmitInput, signal?: AbortSignal): Promise<{ providerJobId: string }>;
  abstract status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus>;
  protected abstract headers(): Record<string, string>;
  /** 오류 본문에서 업체 오류 코드 꺼내기 */
  protected errorCode(body: unknown): string {
    const b = (body ?? {}) as Record<string, unknown>;
    const e = (b.error ?? {}) as Record<string, unknown>;
    // Vidu 는 code 에 HTTP 숫자(400)만, 진짜 이유는 reason(+metadata.fields)에 담는다 — 이유를 먼저 본다
    if (typeof b.reason === 'string' && b.reason) {
      const fields = ((b.metadata ?? {}) as Record<string, unknown>).fields;
      return (typeof fields === 'string' && fields ? `${b.reason}(${fields})` : b.reason).slice(0, 60);
    }
    const c = e.code ?? b.code ?? b.err_code ?? b.ErrCode ?? e.type ?? '';
    return typeof c === 'string' || typeof c === 'number' ? String(c).slice(0, 60) : '';
  }
  protected async call<T>(url: string, init: RequestInit & { what: string }, signal?: AbortSignal): Promise<T> {
    const { what, ...rest } = init;
    const res = await this.fetch(url.startsWith('http') ? url : `${this.base}${url}`, {
      ...rest,
      headers: { ...this.headers(), ...(rest.body && !(rest.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(rest.headers ?? {}) },
      signal: signal ?? AbortSignal.timeout(30_000),
    });
    const body = await readJson(res);
    if (!res.ok || body == null) throw new VideoVendorError(this.name, res.status, this.errorCode(body), what);
    return body as T;
  }
}

// ── Pruna P-Video ─────────────────────────────────────────

export const PRUNA_USD_PER_SECOND: Record<string, Usd> = {
  'p-video': { '720p': 0.02, '1080p': 0.04 },
  'p-video-2': { '720p': 0.025, '1080p': 0.05 },
};

export function prunaModelInfo(model = 'p-video-2', resolution?: VideoResolution): VideoModelInfo {
  const usd = PRUNA_USD_PER_SECOND[model];
  return info('pruna', 'Pruna P-Video', model, ['720p', '1080p'], resolution, usd ? { usd } : {});
}

export class PrunaVideoProvider extends JsonVendor {
  readonly name = 'pruna';
  constructor(opts: VendorOptions) { super(opts, 'https://api.pruna.ai/v1'); }
  models() { return [prunaModelInfo(this.opts.model, this.opts.resolution)]; }
  protected headers() { return { apikey: this.opts.apiKey }; }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const data = await this.call<{ id?: string }>('/predictions', {
      what: 'create', method: 'POST',
      headers: { Model: input.providerModel },
      body: JSON.stringify({
        input: {
          prompt: withReferenceImage(input.prompt, false),
          duration: input.durationSec,
          resolution: input.resolution,
          aspect_ratio: input.aspectRatio,
          save_audio: this.audio,
        },
      }),
    }, signal);
    if (!data.id) throw new VideoVendorError(this.name, 500, '', 'create (no id)');
    return { providerJobId: String(data.id) };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const s = await this.call<{ status?: string; generation_url?: string; status_code?: number; moderation?: { blocked?: boolean } }>(
      `/predictions/status/${encodeURIComponent(job.providerJobId)}`, { what: 'status', method: 'GET' }, signal,
    );
    if (s.status === 'succeeded' && s.generation_url) return { state: 'succeeded', url: s.generation_url };
    if (s.status === 'failed' || s.status === 'canceled') {
      return { state: 'failed', error: s.moderation?.blocked || s.status_code === 422 ? VIDEO_DECLINED : VIDEO_FAILED };
    }
    return { state: 'running' };
  }
  /** 결과 파일도 키를 붙여야 받을 수 있다 */
  download(url: string, _job: VideoJobRef, signal?: AbortSignal) {
    return this.fetch(url, { headers: { apikey: this.opts.apiKey }, signal: signal ?? AbortSignal.timeout(120_000) });
  }
}

// ── Vidu Q3 ───────────────────────────────────────────────

export const VIDU_USD_PER_SECOND: Record<string, Usd> = {
  'viduq3-turbo': { '540p': 0.035, '720p': 0.06, '1080p': 0.065 },
  'viduq3-pro': { '540p': 0.045, '720p': 0.1 },
};

export function viduModelInfo(model = 'viduq3-turbo', resolution?: VideoResolution): VideoModelInfo {
  const usd = VIDU_USD_PER_SECOND[model];
  return info('vidu', 'Vidu Q3 Turbo', model, ['720p', '540p', '1080p'], resolution, { imageReference: true, ...(usd ? { usd } : {}) });
}

const VIDU_DECLINED = /PolicyViolation|Audit|PhotoAuditNotPass/i;

export class ViduVideoProvider extends JsonVendor {
  readonly name = 'vidu';
  constructor(opts: VendorOptions) { super(opts, 'https://api.vidu.com/ent/v2'); }
  models() { return [viduModelInfo(this.opts.model, this.opts.resolution)]; }
  protected headers() { return { Authorization: `Token ${this.opts.apiKey}` }; }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const ref = input.imageUrl || input.imagePath ? await readReferenceImage(input, this.fetch, signal) : undefined;
    const common = {
      model: input.providerModel,
      prompt: withReferenceImage(input.prompt, !!ref),
      duration: input.durationSec,
      aspect_ratio: input.aspectRatio,
      resolution: input.resolution,
      audio: this.audio,
    };
    // 참조 이미지가 있으면 reference2video (캐릭터 얼굴을 참조로만 쓰고 첫 장면으로 쓰지 않는다)
    const data = await this.call<{ task_id?: string | number }>(ref ? '/reference2video' : '/text2video', {
      what: 'create', method: 'POST',
      body: JSON.stringify(ref ? { ...common, subjects: [{ name: 'character', images: [dataUrl(ref)] }] } : common),
    }, signal);
    if (data.task_id == null) throw new VideoVendorError(this.name, 500, '', 'create (no task id)');
    return { providerJobId: String(data.task_id) };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const s = await this.call<{ state?: string; err_code?: string; creations?: { url?: string }[] }>(
      `/tasks/${encodeURIComponent(job.providerJobId)}/creations`, { what: 'status', method: 'GET' }, signal,
    );
    const url = s.creations?.[0]?.url;
    if (s.state === 'success' && url) return { state: 'succeeded', url };
    if (s.state === 'failed') return { state: 'failed', error: VIDU_DECLINED.test(s.err_code ?? '') ? VIDEO_DECLINED : VIDEO_FAILED };
    return { state: 'running' };
  }
}

// ── PixVerse V6 ───────────────────────────────────────────

/** 소리 켰을 때 1초당 (225 크레딧 = $1) */
export const PIXVERSE_USD_PER_SECOND: Record<string, Usd> = {
  v6: { '540p': 0.04, '720p': 0.053, '1080p': 0.102 },
};

export function pixverseModelInfo(model = 'v6', resolution?: VideoResolution): VideoModelInfo {
  const usd = PIXVERSE_USD_PER_SECOND[model];
  return info('pixverse', 'PixVerse V6', model, ['720p', '540p', '1080p'], resolution, usd ? { usd } : {});
}

type PixverseBody<T> = { ErrCode?: number; Resp?: T };
const PIXVERSE_DECLINED = new Set([500052, 500054, 500063]);

export class PixverseVideoProvider extends JsonVendor {
  readonly name = 'pixverse';
  constructor(opts: VendorOptions) { super(opts, 'https://app-api.pixverse.ai'); }
  models() { return [pixverseModelInfo(this.opts.model, this.opts.resolution)]; }
  /** Ai-trace-id 는 요청마다 새로 (같은 값을 다시 보내면 작업이 두 번 생길 수 있다) */
  protected headers() { return { 'API-KEY': this.opts.apiKey, 'Ai-trace-id': randomUUID() }; }
  private async pix<T>(url: string, init: RequestInit & { what: string }, signal?: AbortSignal): Promise<T> {
    const body = await this.call<PixverseBody<T>>(url, init, signal);
    // HTTP 200 이어도 ErrCode 가 0 이 아니면 실패
    if (body.ErrCode !== 0 || !body.Resp) throw new VideoVendorError(this.name, 200, String(body.ErrCode ?? ''), init.what);
    return body.Resp;
  }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const resp = await this.pix<{ video_id?: number | string }>('/openapi/v2/video/text/generate', {
      what: 'create', method: 'POST',
      body: JSON.stringify({
        model: input.providerModel,
        prompt: withReferenceImage(input.prompt, false),
        duration: input.durationSec,
        quality: input.resolution,
        aspect_ratio: input.aspectRatio,
        generate_audio_switch: this.audio,
        seed: 0,
      }),
    }, signal);
    if (resp.video_id == null) throw new VideoVendorError(this.name, 500, '', 'create (no video id)');
    return { providerJobId: String(resp.video_id) };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const r = await this.pix<{ status?: number; url?: string }>(
      `/openapi/v2/video/result/${encodeURIComponent(job.providerJobId)}`, { what: 'status', method: 'GET' }, signal,
    );
    if (r.status === 1 && r.url) return { state: 'succeeded', url: r.url };
    if (r.status === 7) return { state: 'failed', error: VIDEO_DECLINED };
    if (r.status === 8) return { state: 'failed', error: VIDEO_FAILED };
    return { state: 'running' };
  }
  protected override errorCode(body: unknown) {
    const c = (body as { ErrCode?: number } | null)?.ErrCode;
    return c != null ? String(c) : super.errorCode(body);
  }
  static declined(code: string) { return PIXVERSE_DECLINED.has(Number(code)); }
}

// ── MAGI-2 (Sand AI) ──────────────────────────────────────

export function magiModelInfo(model = 'magi-2'): VideoModelInfo {
  return info('magi', 'MAGI-2', model, ['1080p'], '1080p', { imageReference: true, usd: { '1080p': 0.08 } });
}

export class MagiVideoProvider extends JsonVendor {
  readonly name = 'magi';
  constructor(opts: VendorOptions) { super(opts, 'https://api.sand.ai'); }
  models() { return [magiModelInfo(this.opts.model)]; }
  protected headers() { return { Authorization: `Bearer ${this.opts.apiKey}` }; }
  /** 참조 이미지를 업체 저장소에 올린다 → asset id (64비트 숫자라 글자 그대로 꺼낸다) */
  private async uploadAsset(input: VideoSubmitInput, signal?: AbortSignal): Promise<string | undefined> {
    const img = await readReferenceImage(input, this.fetch, signal);
    if (!img) return undefined;
    const form = new FormData();
    form.append('file', new Blob([img.bytes], { type: img.type }), `character.${img.ext}`);
    const res = await this.fetch(`${this.base}/v1/assets`, { method: 'POST', headers: this.headers(), body: form, signal: signal ?? AbortSignal.timeout(60_000) });
    const text = await res.text();
    if (!res.ok) throw new VideoVendorError(this.name, res.status, '', 'asset upload');
    return /"id"\s*:\s*"?(\d+)/.exec(text)?.[1];
  }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const assetId = input.imageUrl || input.imagePath ? await this.uploadAsset(input, signal) : undefined;
    const data = await this.call<{ id?: string | number }>('/v2/generations', {
      what: 'create', method: 'POST',
      body: JSON.stringify({
        model: input.providerModel,
        parts: [
          { type: 'text', text: withReferenceImage(input.prompt, !!assetId) },
          ...(assetId ? [{ type: 'reference_image', image: { assetId } }] : []),
        ],
        duration: input.durationSec,
        aspectRatio: input.aspectRatio,
        resolution: '1080p',
        generateAudio: this.audio,
      }),
    }, signal);
    if (data.id == null) throw new VideoVendorError(this.name, 500, '', 'create (no id)');
    return { providerJobId: String(data.id) };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const s = await this.call<{ status?: string; output?: { videoUrl?: string }; error?: { code?: string } }>(
      `/v2/generations/${encodeURIComponent(job.providerJobId)}`, { what: 'status', method: 'GET' }, signal,
    );
    if (s.status === 'succeeded' && s.output?.videoUrl) return { state: 'succeeded', url: s.output.videoUrl };
    if (s.status === 'failed' || s.status === 'canceled') {
      return { state: 'failed', error: s.error?.code === 'content_policy_violation' ? VIDEO_DECLINED : VIDEO_FAILED };
    }
    return { state: 'running' };
  }
}

// ── Kling 3.0 ─────────────────────────────────────────────

/** 소리 켰을 때 1초당 */
export const KLING_USD_PER_SECOND: Record<string, Usd> = {
  'kling-3.0': { '720p': 0.126, '1080p': 0.168 },
  'kling-3.0-turbo': { '720p': 0.112, '1080p': 0.14 },
};

/** Kling 3.0 프롬프트 최대 길이 (3.0 Turbo 문서 3072자). 넘으면 앞에서부터 자른다 */
const KLING_MAX_PROMPT = 3000;

export function klingModelInfo(model = 'kling-3.0', resolution?: VideoResolution): VideoModelInfo {
  const usd = KLING_USD_PER_SECOND[model];
  return info('kling', 'Kling 3.0', model, ['720p', '1080p'], resolution, { aspectRatios: ['9:16', '16:9', '1:1'], ...(usd ? { usd } : {}) });
}

type KlingTask = { id?: string; status?: string; message?: string; outputs?: { type?: string; url?: string }[] };

export class KlingVideoProvider extends JsonVendor {
  readonly name = 'kling';
  constructor(opts: VendorOptions) { super(opts, 'https://api-singapore.klingai.com'); }
  models() { return [klingModelInfo(this.opts.model, this.opts.resolution)]; }
  protected headers() { return { Authorization: `Bearer ${this.opts.apiKey}` }; }
  private async kling<T>(url: string, init: RequestInit & { what: string }, signal?: AbortSignal): Promise<T> {
    const body = await this.call<{ code?: number; data?: T }>(url, init, signal);
    if (body.code !== 0 || body.data == null) throw new VideoVendorError(this.name, 200, String(body.code ?? ''), init.what);
    return body.data;
  }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const data = await this.kling<{ id?: string }>(`/text-to-video/${encodeURIComponent(input.providerModel)}`, {
      what: 'create', method: 'POST',
      body: JSON.stringify({
        prompt: withReferenceImage(input.prompt, false).slice(0, KLING_MAX_PROMPT),
        settings: {
          resolution: input.resolution,
          aspect_ratio: input.aspectRatio,
          duration: input.durationSec,
          audio: this.audio ? 'native' : 'off',
        },
      }),
    }, signal);
    if (!data.id) throw new VideoVendorError(this.name, 500, '', 'create (no id)');
    return { providerJobId: data.id };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const list = await this.kling<KlingTask[]>(`/tasks?task_ids=${encodeURIComponent(job.providerJobId)}`, { what: 'status', method: 'GET' }, signal);
    const t = list[0];
    const url = t?.outputs?.find((o) => o.type === 'video' || o.url)?.url;
    if (t?.status === 'succeeded' && url) return { state: 'succeeded', url };
    if (t?.status === 'failed') return { state: 'failed', error: VIDEO_FAILED };
    return { state: 'running' };
  }
}

// ── Wan 3.0 (SandBase) ────────────────────────────────────

export const WAN_USD_PER_SECOND: Usd = { '480p': 0.05, '720p': 0.1, '1080p': 0.2 };

export function wanModelInfo(model = 'alibaba/wan/3.0/text-to-video', resolution?: VideoResolution): VideoModelInfo {
  return info('wan', 'Wan 3.0', model, ['720p', '480p', '1080p'], resolution, { usd: WAN_USD_PER_SECOND });
}

export class WanVideoProvider extends JsonVendor {
  readonly name = 'wan';
  constructor(opts: VendorOptions) { super(opts, 'https://api.sandbase.ai/v1'); }
  models() { return [wanModelInfo(this.opts.model, this.opts.resolution)]; }
  protected headers() { return { Authorization: `Bearer ${this.opts.apiKey}` }; }
  async submit(input: VideoSubmitInput, signal?: AbortSignal) {
    const data = await this.call<{ id?: string }>('/run', {
      what: 'create', method: 'POST',
      body: JSON.stringify({
        model: input.providerModel,
        prompt: withReferenceImage(input.prompt, false),
        duration: input.durationSec,
        resolution: input.resolution,
        aspect_ratio: input.aspectRatio,
        generate_audio: this.audio,
        // 업체 LLM 이 프롬프트를 고쳐 쓰면 우리 규칙(닫힌 문, 기괴한 동작 금지 등)이 빠질 수 있다
        prompt_extend: false,
      }),
    }, signal);
    if (!data.id) throw new VideoVendorError(this.name, 500, '', 'create (no id)');
    return { providerJobId: data.id };
  }
  async status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus> {
    type Out = { url?: string };
    const s = await this.call<{ status?: string; outputs?: Out[] | Out; output?: Out[] | Out }>(
      `/run/${encodeURIComponent(job.providerJobId)}`, { what: 'status', method: 'GET' }, signal,
    );
    // 실제 응답은 outputs[] (문서 예시는 output) — 둘 다 읽는다
    const raw = s.outputs ?? s.output;
    const out = Array.isArray(raw) ? raw[0] : raw;
    if (s.status === 'completed' && out?.url) return { state: 'succeeded', url: out.url };
    if (s.status === 'failed' || s.status === 'timeout') return { state: 'failed', error: VIDEO_FAILED };
    return { state: 'running' };
  }
}
