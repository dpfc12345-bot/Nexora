import type { MediaKind } from '@nexora/shared';

/**
 * 외부 이미지·영상 생성 업체 어댑터.
 * 새 업체를 붙일 때: 이 인터페이스를 구현하는 어댑터를 만들고, env.schema 의 MEDIA_PROVIDER 에 이름을 추가한 뒤
 * createMediaProvider 에서 연결한다. 실제 유료 호출은 업체·예상 비용 승인 후에만 켠다.
 */
export interface MediaGenerateInput {
  /** 생성 기록 ID (업체 쪽 요청 ID·파일 이름으로 쓸 수 있다) */
  id: string;
  kind: MediaKind;
  prompt: string;
  style: 'ILLUSTRATED' | 'REALISTIC';
  gender?: 'FEMALE' | 'MALE';
}

export interface MediaProvider {
  readonly name: string;
  /** 결과 파일 주소 (https://… 또는 이 API 의 /v1/media/… 경로) */
  generate(input: MediaGenerateInput, signal?: AbortSignal): Promise<{ url: string }>;
}

/** 비용 0. 테스트용 그라데이션 이미지(SVG)를 이 API 가 직접 그려서 돌려준다. */
export class MockMediaProvider implements MediaProvider {
  readonly name = 'mock';
  async generate(input: MediaGenerateInput): Promise<{ url: string }> {
    return { url: `/v1/media/mock/${encodeURIComponent(input.id)}.svg?style=${input.style}&g=${input.gender ?? ''}` };
  }
}

/** 업체 미연결: 생성 요청은 과금 전에 거절된다 (routes 에서 name === 'none' 확인). */
export class UnconfiguredMediaProvider implements MediaProvider {
  readonly name = 'none';
  async generate(): Promise<{ url: string }> { throw new Error('No media provider is configured'); }
}

export function createMediaProvider(env: { MEDIA_PROVIDER?: 'none' | 'mock' }): MediaProvider {
  switch (env.MEDIA_PROVIDER ?? 'none') {
    case 'mock': return new MockMediaProvider();
    case 'none':
    default: return new UnconfiguredMediaProvider();
  }
}

/** mock 결과 이미지: ID 로 색을 정하는 세로형 SVG (실제 생성 결과가 아님을 표시) */
export function mockMediaSvg(id: string, style: string, gender: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const hue2 = (hue + 50) % 360;
  const label = style === 'REALISTIC' ? 'REALISTIC' : 'ILLUSTRATED';
  const hair = gender === 'FEMALE'
    ? '<path d="M115 170 C80 260 78 330 98 380 L222 380 C242 330 240 260 205 170 Z" fill="rgba(10,6,18,0.45)"/>'
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="426" viewBox="0 0 320 426">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,72%)"/><stop offset="1" stop-color="hsl(${hue2},55%,18%)"/></linearGradient></defs>
<rect width="320" height="426" fill="url(#g)"/>
${hair}<ellipse cx="160" cy="175" rx="52" ry="62" fill="rgba(10,6,18,0.5)"/>
<path d="M30 426 C40 320 95 285 160 285 C225 285 280 320 290 426 Z" fill="rgba(10,6,18,0.5)"/>
<text x="160" y="40" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="rgba(255,255,255,0.85)">AI TEST · ${label}</text>
</svg>`;
}
