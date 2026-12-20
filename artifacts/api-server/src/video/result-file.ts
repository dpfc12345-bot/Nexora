import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * 완성된 영상을 업체에서 받아 우리 저장소(var/uploads)에 둔다.
 * 업체 주소는 1시간~30일 뒤 막히므로 (Pruna 는 받을 때 키까지 필요) 완료 즉시 받아 /v1/files/… 로 보여 준다.
 */
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export function videoFileName(jobId: string): string {
  const safe = jobId.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
  return `video-${safe || 'job'}.mp4`;
}

export async function saveVideoFile(uploadsDir: string, jobId: string, res: Response): Promise<string> {
  if (!res.ok || !res.body) throw new Error(`download failed: HTTP ${res.status}`);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_VIDEO_BYTES) throw new Error('video too large');
  await mkdir(uploadsDir, { recursive: true });
  const name = videoFileName(jobId);
  // 받는 중인 임시 파일은 매번 다른 이름 — 같은 작업을 동시에 받아도 서로 지우거나 잠그지 않는다
  const tmp = path.join(uploadsDir, `${name}.${randomUUID()}.part`);
  let seen = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      seen += chunk.length;
      cb(seen > MAX_VIDEO_BYTES ? new Error('video too large') : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(res.body as never), limit, createWriteStream(tmp));
    await rename(tmp, path.join(uploadsDir, name));
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
  return `/v1/files/${name}`;
}
