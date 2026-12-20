import { getApiUrl } from '@/lib/query-client';

/**
 * 서버가 준 상대 주소(v1/files/…, /v1/media/…)를 앱에서 열 수 있는 전체 주소로 바꾼다.
 * 이미 전체 주소(https:, data:)면 그대로 둔다.
 */
export function mediaUri(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (/^(https?:|data:)/.test(url)) return url;
  try {
    return new URL(url.replace(/^\/+/, ''), getApiUrl()).toString();
  } catch {
    return undefined;
  }
}

/** 캐릭터 대표 이미지 (어드민이 올린 imageUrl). 없으면 undefined → 앱에 포함된 portrait 이미지를 쓴다. */
export function characterImageUri(c: { imageUrl?: string | null } | null | undefined): string | undefined {
  return mediaUri(c?.imageUrl ?? undefined);
}
