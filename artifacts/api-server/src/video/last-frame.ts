import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * 완성된 영상의 마지막 장면을 그림(jpg)으로 뽑는다 (ffmpeg). 영상 기억의 '시각 기억'으로 남기고,
 * 앞으로 다음 영상의 시작 장면으로 쓸 수 있게 한다 (업체별 지원은 따로 확인).
 * ffmpeg 가 없거나 실패하면 null — 영상 자체에는 영향이 없다.
 */
export const lastFrameName = (videoFile: string) => videoFile.replace(/\.mp4$/i, '') + '-last.jpg';

export async function extractLastFrame(uploadsDir: string, videoUrl: string, ffmpegPath = 'ffmpeg', timeoutMs = 20_000): Promise<string | null> {
  const m = /^\/v1\/files\/([A-Za-z0-9._-]+\.mp4)$/.exec(videoUrl);
  if (!m) return null;
  const input = path.join(uploadsDir, m[1]!);
  const outName = lastFrameName(m[1]!);
  const output = path.join(uploadsDir, outName);
  // 끝에서 1초 구간을 읽으며 같은 파일에 덮어써서 마지막 프레임이 남게 한다
  const ok = await new Promise<boolean>((resolve) => {
    execFile(ffmpegPath, ['-y', '-loglevel', 'error', '-sseof', '-1', '-i', input, '-update', '1', '-q:v', '3', output], { timeout: timeoutMs, windowsHide: true }, (err) => resolve(!err));
  });
  if (!ok) return null;
  const size = await stat(output).then((s) => s.size, () => 0);
  return size > 0 ? `/v1/files/${outName}` : null;
}
