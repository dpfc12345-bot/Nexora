import { VIDEO_ASPECT_RATIOS, VIDEO_DURATIONS, type VideoAspectRatio, type VideoModelId, type VideoModelInfo, type VideoResolution } from '@nexora/shared';
import { VivixVideoProvider } from './vivix';
import { MinimaxVideoProvider, minimaxModelInfo } from './minimax';
import {
  KlingVideoProvider, MagiVideoProvider, PixverseVideoProvider, PrunaVideoProvider, ViduVideoProvider, WanVideoProvider,
  klingModelInfo, magiModelInfo, pixverseModelInfo, prunaModelInfo, viduModelInfo, wanModelInfo,
} from './vendors';

/**
 * 외부 영상 생성 업체 어댑터 (Vivix, MiniMax 등).
 * 새 업체를 붙일 때: 이 인터페이스를 구현하고 env.schema 의 VIDEO_PROVIDER 에 이름을 추가한 뒤
 * createVideoProvider 에서 연결한다. 실제 유료 호출은 업체·예상 비용 승인 후에만 켠다.
 * 참조 이미지를 올리는 업체는 submit 에서 withReferenceImage(@nexora/prompt-rules)로 프롬프트를 맞춘다 (Vivix 와 같게).
 * 영상 생성은 오래 걸리므로 submit 은 작업 ID 만 받고, 상태는 status 로 따로 조회한다.
 */
export interface VideoSubmitInput {
  /** 우리 쪽 작업 ID */
  id: string;
  model: VideoModelId;
  providerModel: string;
  prompt: string;
  negativePrompt?: string;
  durationSec: number;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  /** 첫 장면/참조 이미지 (우리 서버에 등록된 캐릭터 대표 이미지, 전체 주소). 다른 이미지는 절대 넘기지 않는다 */
  imageUrl?: string;
  /** 같은 이미지의 로컬 파일 (업체가 우리 주소를 못 받을 때 base64 로 올리는 용도) */
  imagePath?: string;
  /** 이어지는 영상: 앞 영상(같은 주인·같은 캐릭터)의 마지막 장면 그림 파일. 여러 참조를 받는 업체만 쓴다 */
  previousFramePath?: string;
}

export type VideoProviderStatus =
  | { state: 'running' }
  | { state: 'succeeded'; url: string }
  | { state: 'failed'; error: string };

export interface VideoJobRef {
  id: string;
  providerJobId: string;
  createdAt: Date;
  aspectRatio: string;
  /** 작업을 만든 업체 이름 (여러 업체를 같이 쓸 때 상태를 물을 곳) */
  provider?: string;
}

export interface VideoProvider {
  readonly name: string;
  models(): VideoModelInfo[];
  submit(input: VideoSubmitInput, signal?: AbortSignal): Promise<{ providerJobId: string }>;
  status(job: VideoJobRef, signal?: AbortSignal): Promise<VideoProviderStatus>;
  /** 이 모델을 실제로 만드는 업체 이름 (작업에 기록). 업체가 하나면 name 과 같다 */
  nameFor?(model: VideoModelId): string;
  /** 결과 파일 받기 (받을 때 인증이 필요한 업체만. 없으면 그냥 주소로 받는다) */
  download?(url: string, job: VideoJobRef, signal?: AbortSignal): Promise<Response>;
}

/**
 * 지금 쓰는 영상 모델: Vivix W1.2 (5~15초, 720p/1080p/1440p).
 * 1초당 비용은 Vivix 문서(2026-12-15 확인)의 vivix-w1.2 기준. 할인가라 바뀔 수 있어 참고용으로만 쓴다.
 */
export const VIVIX_USD_PER_SECOND: Record<string, Partial<Record<VideoResolution, number>>> = {
  'vivix-w1.2': { '720p': 0.005, '1080p': 0.01, '1440p': 0.015 },
  'vivix-w1.2-auto': { '720p': 0.009, '1080p': 0.019, '1440p': 0.0285 },
  'vivix-w1.2-fast': { '720p': 0.016, '1080p': 0.03, '1440p': 0.045 },
  'vivix-w1.2-ultrafast': { '720p': 0.028, '1080p': 0.04, '1440p': 0.06 },
};

/** Vivix 가 되는 화질 (480p·768p 는 MiniMax 전용) */
const VIVIX_RESOLUTIONS: VideoResolution[] = ['720p', '1080p', '1440p'];

export function vivixModelInfo(providerModel: string, defaultResolution: VideoResolution = '720p'): VideoModelInfo {
  const usd = VIVIX_USD_PER_SECOND[providerModel];
  return {
    id: 'vivix', label: 'Vivix W1.2', providerModel,
    durations: [...VIDEO_DURATIONS],
    aspectRatios: [...VIDEO_ASPECT_RATIOS],
    imageReference: true,
    // 기본 화질을 맨 앞에
    resolutions: [defaultResolution, ...VIVIX_RESOLUTIONS.filter((r) => r !== defaultResolution)],
    ...(usd ? { usdPerSecond: usd } : {}),
  };
}

const BASE_MODELS: Omit<VideoModelInfo, 'providerModel'>[] = [
  vivixModelInfo('vivix-w1.2'), minimaxModelInfo('MiniMax-H3-Lite'),
  prunaModelInfo(), viduModelInfo(), pixverseModelInfo(), magiModelInfo(), klingModelInfo(), wanModelInfo(),
];

/** 비용 0. 몇 초 뒤 '완료'되고, 이 API 가 그린 움직이는 테스트 그림(SVG)을 결과로 준다. */
export class MockVideoProvider implements VideoProvider {
  readonly name = 'mock';
  constructor(private readonly delayMs = 6000) {}
  models(): VideoModelInfo[] {
    return BASE_MODELS.map((m) => ({ ...m, providerModel: 'mock' }));
  }
  async submit(input: VideoSubmitInput): Promise<{ providerJobId: string }> {
    return { providerJobId: `mock-${input.id}` };
  }
  async status(job: { id: string; createdAt: Date; aspectRatio: string }): Promise<VideoProviderStatus> {
    if (Date.now() - job.createdAt.getTime() < this.delayMs) return { state: 'running' };
    return { state: 'succeeded', url: `/v1/video/mock/${encodeURIComponent(job.id)}.svg?ar=${encodeURIComponent(job.aspectRatio)}` };
  }
}

/** 업체 미연결: 모델 목록은 보여 주되 생성은 거절한다 (routes 에서 name === 'none' 확인). */
export class UnconfiguredVideoProvider implements VideoProvider {
  readonly name = 'none';
  models(): VideoModelInfo[] {
    return BASE_MODELS.map((m) => ({ ...m, providerModel: 'none' }));
  }
  async submit(): Promise<{ providerJobId: string }> { throw new Error('No video provider is configured'); }
  async status(): Promise<VideoProviderStatus> { return { state: 'failed', error: 'No video provider is configured' }; }
}

/**
 * 여러 업체를 같이 쓴다 (예: Vivix + MiniMax). 모델 목록은 합치고, 생성·상태 조회는 모델을 만든 업체로 보낸다.
 * 이름은 첫 업체(VIDEO_PROVIDER) 이름이다.
 */
export class MultiVideoProvider implements VideoProvider {
  readonly name: string;
  constructor(private readonly providers: VideoProvider[]) {
    if (!providers.length) throw new Error('MultiVideoProvider needs at least one provider');
    this.name = providers[0]!.name;
  }
  private byModel(model: VideoModelId): VideoProvider {
    return this.providers.find((p) => p.models().some((m) => m.id === model)) ?? this.providers[0]!;
  }
  models(): VideoModelInfo[] {
    return this.providers.flatMap((p) => p.models());
  }
  nameFor(model: VideoModelId): string {
    return this.byModel(model).name;
  }
  submit(input: VideoSubmitInput, signal?: AbortSignal) {
    return this.byModel(input.model).submit(input, signal);
  }
  private byJob(job: VideoJobRef): VideoProvider {
    return this.providers.find((x) => x.name === job.provider) ?? this.providers[0]!;
  }
  status(job: VideoJobRef, signal?: AbortSignal) {
    return this.byJob(job).status(job, signal);
  }
  download(url: string, job: VideoJobRef, signal?: AbortSignal): Promise<Response> {
    const p = this.byJob(job);
    return p.download ? p.download(url, job, signal) : fetch(url, { signal: signal ?? AbortSignal.timeout(120_000) });
  }
}

export type VideoProviderName = 'none' | 'mock' | 'vivix' | 'minimax' | 'pruna' | 'vidu' | 'pixverse' | 'magi' | 'kling' | 'wan';

type VendorEnv = { key?: string; model?: string; resolution?: VideoResolution; audio?: boolean; base?: string };
const vendorOpts = (v: VendorEnv & { key: string }) => ({
  apiKey: v.key, model: v.model ?? '', audio: v.audio ?? true,
  ...(v.resolution ? { resolution: v.resolution } : {}), ...(v.base ? { baseUrl: v.base } : {}),
});

export function createVideoProvider(env: {
  VIDEO_PROVIDER?: VideoProviderName;
  VIVIX_API_KEY?: string;
  VIVIX_MODEL?: string;
  VIVIX_RESOLUTION?: '720p' | '1080p' | '1440p';
  MINIMAX_API_KEY?: string;
  MINIMAX_MODEL?: string;
  MINIMAX_RESOLUTION?: '480p' | '768p' | '1440p';
  MINIMAX_AUDIO?: boolean;
  MINIMAX_BASE_URL?: string;
} & Partial<Record<`${'PRUNA' | 'VIDU' | 'PIXVERSE' | 'SAND' | 'KLING' | 'WAN'}_${'MODEL' | 'BASE_URL'}` | 'PRUNA_API_KEY' | 'VIDU_API_KEY' | 'PIXVERSE_API_KEY' | 'SAND_API_KEY' | 'KLING_API_KEY' | 'SANDBASE_API_KEY', string>>
  & Partial<Record<`${'PRUNA' | 'VIDU' | 'PIXVERSE' | 'SAND' | 'KLING' | 'WAN'}_RESOLUTION`, VideoResolution>>
  & Partial<Record<`${'PRUNA' | 'VIDU' | 'PIXVERSE' | 'SAND' | 'KLING' | 'WAN'}_AUDIO`, boolean>>): VideoProvider {
  const primary = env.VIDEO_PROVIDER ?? 'mock';
  if (primary === 'mock') return new MockVideoProvider();
  if (primary === 'none') return new UnconfiguredVideoProvider();
  // 실제 업체: VIDEO_PROVIDER 를 맨 앞(기본 모델)에 두고, 키가 있는 다른 업체도 같이 켠다
  const vivix = env.VIVIX_API_KEY
    ? new VivixVideoProvider({ apiKey: env.VIVIX_API_KEY, model: env.VIVIX_MODEL ?? 'vivix-w1.2', resolution: env.VIVIX_RESOLUTION ?? '720p' })
    : undefined;
  const minimax = env.MINIMAX_API_KEY
    ? new MinimaxVideoProvider({
      apiKey: env.MINIMAX_API_KEY, model: env.MINIMAX_MODEL ?? 'MiniMax-H3-Lite', resolution: env.MINIMAX_RESOLUTION ?? '768p',
      audio: env.MINIMAX_AUDIO ?? false, ...(env.MINIMAX_BASE_URL ? { baseUrl: env.MINIMAX_BASE_URL } : {}),
    })
    : undefined;
  const make = <T extends VideoProvider>(key: string | undefined, rest: VendorEnv, Ctor: new (o: ReturnType<typeof vendorOpts>) => T) =>
    key ? new Ctor(vendorOpts({ ...rest, key })) : undefined;
  const all: (VideoProvider | undefined)[] = [
    vivix, minimax,
    make(env.PRUNA_API_KEY, { model: env.PRUNA_MODEL ?? 'p-video-2', resolution: env.PRUNA_RESOLUTION, audio: env.PRUNA_AUDIO, base: env.PRUNA_BASE_URL }, PrunaVideoProvider),
    make(env.VIDU_API_KEY, { model: env.VIDU_MODEL ?? 'viduq3-turbo', resolution: env.VIDU_RESOLUTION, audio: env.VIDU_AUDIO, base: env.VIDU_BASE_URL }, ViduVideoProvider),
    make(env.PIXVERSE_API_KEY, { model: env.PIXVERSE_MODEL ?? 'v6', resolution: env.PIXVERSE_RESOLUTION, audio: env.PIXVERSE_AUDIO, base: env.PIXVERSE_BASE_URL }, PixverseVideoProvider),
    make(env.SAND_API_KEY, { model: env.SAND_MODEL ?? 'magi-2', resolution: env.SAND_RESOLUTION, audio: env.SAND_AUDIO, base: env.SAND_BASE_URL }, MagiVideoProvider),
    make(env.KLING_API_KEY, { model: env.KLING_MODEL ?? 'kling-3.0', resolution: env.KLING_RESOLUTION, audio: env.KLING_AUDIO, base: env.KLING_BASE_URL }, KlingVideoProvider),
    make(env.SANDBASE_API_KEY, { model: env.WAN_MODEL ?? 'alibaba/wan/3.0/text-to-video', resolution: env.WAN_RESOLUTION, audio: env.WAN_AUDIO, base: env.WAN_BASE_URL }, WanVideoProvider),
  ];
  const present = all.filter((p): p is VideoProvider => !!p);
  const ordered = [...present.filter((p) => p.name === primary), ...present.filter((p) => p.name !== primary)];
  // 고른 업체의 키가 없으면 다른 업체로 몰래 바꾸지 않는다
  if (!ordered.length || ordered[0]!.name !== primary) return new UnconfiguredVideoProvider();
  return ordered.length === 1 ? ordered[0]! : new MultiVideoProvider(ordered);
}

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]!);

/** mock 결과: 색이 천천히 흐르는 움직이는 SVG (실제 영상이 아님을 표시) */
export function mockVideoSvg(id: string, aspectRatio: string, title = ''): string {
  const [w, h] = aspectRatio === '16:9' ? [640, 360] : aspectRatio === '1:1' ? [480, 480] : [360, 640];
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = seed % 360;
  const hue2 = (hue + 70) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue},70%,62%)"><animate attributeName="stop-color" values="hsl(${hue},70%,62%);hsl(${hue2},70%,55%);hsl(${hue},70%,62%)" dur="6s" repeatCount="indefinite"/></stop>
<stop offset="1" stop-color="hsl(${hue2},55%,16%)"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 7}" fill="rgba(255,255,255,0.18)"><animate attributeName="r" values="${Math.min(w, h) / 9};${Math.min(w, h) / 6};${Math.min(w, h) / 9}" dur="3s" repeatCount="indefinite"/></circle>
<path d="M${w / 2 - 14} ${h / 2 - 18} L${w / 2 + 20} ${h / 2} L${w / 2 - 14} ${h / 2 + 18} Z" fill="rgba(255,255,255,0.9)"/>
<text x="${w / 2}" y="34" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="rgba(255,255,255,0.9)">TEST VIDEO · ${xml(aspectRatio)}</text>
<text x="${w / 2}" y="${h - 24}" text-anchor="middle" font-family="sans-serif" font-size="13" fill="rgba(255,255,255,0.85)">${xml(title.slice(0, 48))}</text>
</svg>`;
}
