import type { VideoAspectRatio, VideoModelId, VideoModelInfo } from '@nexora/shared';

/**
 * 외부 영상 생성 업체 어댑터 (Seedance, Wan 등).
 * 새 업체를 붙일 때: 이 인터페이스를 구현하고 env.schema 의 VIDEO_PROVIDER 에 이름을 추가한 뒤
 * createVideoProvider 에서 연결한다. 실제 유료 호출은 업체·예상 비용 승인 후에만 켠다.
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
  /** 첫 장면/참조 이미지 (캐릭터 대표 이미지, 전체 주소) */
  imageUrl?: string;
}

export type VideoProviderStatus =
  | { state: 'running' }
  | { state: 'succeeded'; url: string }
  | { state: 'failed'; error: string };

export interface VideoProvider {
  readonly name: string;
  models(): VideoModelInfo[];
  submit(input: VideoSubmitInput, signal?: AbortSignal): Promise<{ providerJobId: string }>;
  status(job: { id: string; providerJobId: string; createdAt: Date; aspectRatio: string }, signal?: AbortSignal): Promise<VideoProviderStatus>;
}

const BASE_MODELS: Omit<VideoModelInfo, 'providerModel'>[] = [
  { id: 'seedance', label: 'Seedance', durations: [5, 10, 15], aspectRatios: ['9:16', '16:9', '1:1'], imageReference: true },
  { id: 'wan', label: 'Wan', durations: [5, 10, 15], aspectRatios: ['9:16', '16:9', '1:1'], imageReference: true },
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

export function createVideoProvider(env: { VIDEO_PROVIDER?: 'none' | 'mock' }): VideoProvider {
  switch (env.VIDEO_PROVIDER ?? 'mock') {
    case 'mock': return new MockVideoProvider();
    case 'none':
    default: return new UnconfiguredVideoProvider();
  }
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
