import { videoSceneSchema } from '@nexora/shared';
import type { VideoJobRow } from './store';

/**
 * 완성된 영상 → 장기 기억 한 줄. 캐릭터가 대화에서 "함께 찍은 장면"을 알고 이어 갈 수 있게 한다.
 * 영상에 실제로 무엇이 찍혔는지는 알 수 없으므로 "이런 장면으로 영상을 만들었다"(의도한 장면)라고 적는다.
 */
export function videoMemoryText(job: Pick<VideoJobRow, 'scene'>): string | null {
  const parsed = videoSceneSchema.safeParse(job.scene);
  if (!parsed.success) return null;
  const s = parsed.data;
  const last = s.shots[s.shots.length - 1];
  const clean = (t: string) => t.replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '');
  return `A video was made of this moment — "${clean(s.title)}": ${clean(s.setting)}, ${clean(s.time)}. It ended with: ${clean(last?.action ?? '')}.`.slice(0, 300);
}
