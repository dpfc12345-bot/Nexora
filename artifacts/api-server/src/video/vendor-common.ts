import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { VideoSubmitInput } from './provider';

/**
 * 영상 업체 어댑터들이 같이 쓰는 것: 오류 형식, 사용자용 실패 문구, 참조 이미지 읽기.
 * 업체 오류 메시지는 로그에도 그대로 남기지 않는다 (프롬프트 일부가 들어 있을 수 있다).
 */

export class VideoVendorError extends Error {
  constructor(readonly vendor: string, readonly status: number, readonly code: string, what: string) {
    super(`${vendor} ${what} failed: HTTP ${status}${code ? ` code ${code}` : ''}`);
  }
}

export const VIDEO_FAILED = 'The video could not be generated.';
export const VIDEO_DECLINED = 'The video was declined by the video service’s content check.';

const MIME: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/** 캐릭터 대표 이미지 (우리 서버의 파일 또는 주소). 못 읽거나 형식이 안 맞으면 undefined */
export async function readReferenceImage(
  input: Pick<VideoSubmitInput, 'imagePath' | 'imageUrl'>, fetchImpl: typeof fetch, signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; type: string; ext: string } | undefined> {
  let bytes: Uint8Array | undefined;
  let type: string | undefined;
  if (input.imagePath) {
    bytes = await readFile(input.imagePath);
    type = MIME[path.extname(input.imagePath).toLowerCase()];
  } else if (input.imageUrl) {
    const res = await fetchImpl(input.imageUrl, { signal: signal ?? AbortSignal.timeout(15_000) });
    if (!res.ok) return undefined;
    type = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  if (!bytes || !type || bytes.byteLength > MAX_IMAGE_BYTES || !Object.values(MIME).includes(type)) return undefined;
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, type, ext };
}

export const dataUrl = (img: { bytes: Uint8Array; type: string }) => `data:${img.type};base64,${Buffer.from(img.bytes).toString('base64')}`;

/** JSON 본문 읽기 (없거나 깨졌으면 null) */
export async function readJson(res: Response): Promise<unknown> {
  try { return await res.json(); } catch { return null; }
}
