import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { VIDEO_ASPECT_RATIOS, VIDEO_DURATIONS, type VideoModelInfo, type VideoResolution } from '@nexora/shared';
import { withReferenceImage } from '@nexora/prompt-rules';
import type { VideoProvider, VideoProviderStatus, VideoSubmitInput } from './provider';

/**
 * MiniMax 영상 생성 어댑터 (V2, MiniMax-H3 계열. 2026-12-16 문서 확인)
 *   https://platform.minimax.io/docs/api-reference/video-generation-v2-create
 *   POST /v2/video_generation                 생성 → { task_id }
 *   GET  /v2/query/video_generation/:task_id  상태: queued | running | succeeded(content.url) | failed(error.code) | cancelled
 * 실패는 HTTP 상태 + { type: 'error', error: { type, message } } 로 온다.
 * 캐릭터 대표 이미지는 role "reference_image" 로 올린다 (first_frame 으로 올리면 비율이 이미지를 따라가 버린다).
 * 결과 주소(content.url)는 시간이 지나면 막힌다 (만료 시간은 문서에 없음). 오래 보관하려면 받아서 우리 저장소에 둬야 한다.
 */

export const MINIMAX_MODELS = [
  'MiniMax-H3', 'MiniMax-H3-Highspeed', 'MiniMax-H3-Lite', 'MiniMax-H3-Max', 'MiniMax-H3-Max-Turbo', 'MiniMax-H3-MG', 'MiniMax-H3-NC',
] as const;
export type MinimaxModel = (typeof MINIMAX_MODELS)[number];

/** 우리 화질 이름 → MiniMax 화질 이름 (1440p = MiniMax 의 2K) */
const RESOLUTION: Partial<Record<VideoResolution, string>> = { '480p': '480P', '768p': '768P', '1440p': '2K' };

/** 모델마다 되는 화질 */
const MODEL_RESOLUTIONS: Record<MinimaxModel, VideoResolution[]> = {
  'MiniMax-H3': ['768p', '1440p', '480p'],
  'MiniMax-H3-Highspeed': ['768p', '480p'],
  'MiniMax-H3-Lite': ['768p', '480p'],
  'MiniMax-H3-Max': ['768p', '480p'],
  'MiniMax-H3-Max-Turbo': ['768p', '480p'],
  'MiniMax-H3-MG': ['768p', '1440p'],
  'MiniMax-H3-NC': ['768p', '480p'],
};

/** 1초당 비용 (USD, MiniMax 가격표 2026-12-16 기준, 참고용). 표에 없는 모델은 비워 둔다 */
export const MINIMAX_USD_PER_SECOND: Partial<Record<MinimaxModel, Partial<Record<VideoResolution, number>>>> = {
  'MiniMax-H3': { '768p': 0.08, '1440p': 0.13 },
  'MiniMax-H3-Highspeed': { '768p': 0.06, '480p': 0.04 },
  'MiniMax-H3-Lite': { '768p': 0.04, '480p': 0.025 },
};

const isMinimaxModel = (m: string): m is MinimaxModel => (MINIMAX_MODELS as readonly string[]).includes(m);

export function minimaxModelInfo(providerModel: string, defaultResolution: VideoResolution = '768p'): VideoModelInfo {
  const model = isMinimaxModel(providerModel) ? providerModel : 'MiniMax-H3-Lite';
  const list = MODEL_RESOLUTIONS[model];
  const first = list.includes(defaultResolution) ? defaultResolution : list[0]!;
  const usd = MINIMAX_USD_PER_SECOND[model];
  return {
    id: 'minimax', label: 'MiniMax H3', providerModel,
    // Max·Max-Turbo 는 4초가 안 되지만 우리 길이는 5초부터라 모두 된다
    durations: [...VIDEO_DURATIONS],
    aspectRatios: [...VIDEO_ASPECT_RATIOS],
    imageReference: true,
    resolutions: [first, ...list.filter((r) => r !== first)],
    ...(usd ? { usdPerSecond: usd } : {}),
  };
}

export interface MinimaxOptions {
  apiKey: string;
  model: string;
  resolution: VideoResolution;
  /** 소리 넣기 (MiniMax 기본은 켜짐. 우리는 기본 끔) */
  audio?: boolean;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class MinimaxError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
  /** 업체 심사에서 거절됨 (1026: 입력, 1027: 결과) */
  get rejectedContent() { return this.status === 422 || this.code === '1026' || this.code === '1027'; }
}

/** 사용자에게 보여 줄 실패 이유 (업체 메시지는 그대로 보내지 않는다) */
const FRIENDLY: Record<string, string> = {
  '1026': 'The video was declined by the video service’s content check.',
  '1027': 'The video was declined by the video service’s content check.',
  cancelled: 'The video was cancelled.',
  default: 'The video could not be generated.',
};

const MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

type TaskBody = { status?: string; content?: { url?: string } | null; error?: { code?: string | number } | null };

export class MinimaxVideoProvider implements VideoProvider {
  readonly name = 'minimax';
  private readonly base: string;
  private readonly fetch: typeof fetch;

  constructor(private readonly opts: MinimaxOptions) {
    this.base = (opts.baseUrl ?? 'https://api.minimax.io').replace(/\/+$/, '');
    this.fetch = opts.fetchImpl ?? fetch;
  }

  models(): VideoModelInfo[] {
    return [minimaxModelInfo(this.opts.model, this.opts.resolution)];
  }

  private async call<T>(pathname: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
    const res = await this.fetch(`${this.base}${pathname}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.opts.apiKey}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: signal ?? AbortSignal.timeout(30_000),
    });
    let body: unknown = null;
    try { body = await res.json(); } catch { /* 본문 없음 */ }
    if (!res.ok || (body as { type?: string } | null)?.type === 'error' || body == null) {
      const message = (body as { error?: { message?: string } } | null)?.error?.message ?? '';
      const code = /\((\d{4})\)\s*$/.exec(message)?.[1] ?? '';
      // 업체 메시지는 로그에도 남기지 않는다 (프롬프트 일부가 들어 있을 수 있다)
      throw new MinimaxError(res.status, code, `MiniMax ${pathname.split('/').slice(0, 3).join('/')} failed: HTTP ${res.status}${code ? ` code ${code}` : ''}`);
    }
    return body as T;
  }

  /** 대표 이미지를 data URL 로 만든다 (업체가 우리 서버 주소에 접근하지 못할 수 있다) */
  private async referenceDataUrl(input: VideoSubmitInput, signal?: AbortSignal): Promise<string | undefined> {
    let bytes: Uint8Array | undefined;
    let type: string | undefined;
    if (input.imagePath) {
      bytes = await readFile(input.imagePath);
      type = MIME[path.extname(input.imagePath).toLowerCase()];
    } else if (input.imageUrl) {
      const res = await this.fetch(input.imageUrl, { signal: signal ?? AbortSignal.timeout(15_000) });
      if (!res.ok) return undefined;
      type = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    if (!bytes || !type || bytes.byteLength > MAX_IMAGE_BYTES || !Object.values(MIME).includes(type)) return undefined;
    return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  }

  async submit(input: VideoSubmitInput, signal?: AbortSignal): Promise<{ providerJobId: string }> {
    const resolution = RESOLUTION[input.resolution];
    if (!resolution) throw new MinimaxError(400, '', `MiniMax does not support ${input.resolution}`);
    const ref = input.imageUrl || input.imagePath ? await this.referenceDataUrl(input, signal) : undefined;
    const prompt = withReferenceImage(input.prompt, !!ref);
    const data = await this.call<{ task_id?: string }>('/v2/video_generation', {
      method: 'POST',
      body: JSON.stringify({
        model: input.providerModel,
        content: [
          { type: 'text', text: prompt },
          ...(ref ? [{ type: 'image_url', image_url: { url: ref }, role: 'reference_image' }] : []),
        ],
        resolution,
        duration: input.durationSec,
        ratio: input.aspectRatio,
        generate_audio: this.opts.audio ?? false,
      }),
    }, signal);
    if (!data.task_id) throw new MinimaxError(500, '', 'MiniMax create returned no task id');
    return { providerJobId: String(data.task_id) };
  }

  async status(job: { providerJobId: string }, signal?: AbortSignal): Promise<VideoProviderStatus> {
    const body = await this.call<{ task?: TaskBody } & TaskBody>(
      `/v2/query/video_generation/${encodeURIComponent(job.providerJobId)}`, { method: 'GET' }, signal,
    );
    const task = body.task ?? body;
    if (task.status === 'succeeded' && task.content?.url) return { state: 'succeeded', url: task.content.url };
    if (task.status === 'failed') return { state: 'failed', error: FRIENDLY[String(task.error?.code ?? '')] ?? FRIENDLY.default! };
    if (task.status === 'cancelled') return { state: 'failed', error: FRIENDLY.cancelled! };
    return { state: 'running' };
  }
}
