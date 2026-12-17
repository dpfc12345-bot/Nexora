import type { VideoModelId, VideoScene, VideoShot } from '@nexora/shared';
import {
  VIDEO_CLOSING, MINOR_VIDEO, STYLE_LEAD, WAN_NEGATIVE_PROMPT, castLock, dialogueNote, mentionsRealPerson, people, spokenLine, tastefulNote, wanNegativePrompt, PROP_SCALE, barrierNote,
} from '@nexora/prompt-rules';

/**
 * 장면(VideoScene) → 영상 모델별 프롬프트 (조립만 한다).
 * 규칙 문구는 모두 @nexora/prompt-rules 에 있다 (packages/prompt-rules/README.md).
 * - Seedance: 앞에 스타일·인물·장소를 짧게, 이어서 구간별 "[0-3s] 카메라: 동작" 한 줄씩.
 * - Wan: 항목별(Subject/Scene/Lighting…)로 자세히, 구간별 타임라인, 부정 프롬프트는 따로.
 * - Vivix: 문서 권장대로 "First / Then / Finally" 자연어 순서.
 */

export { MINOR_VIDEO, WAN_NEGATIVE_PROMPT, mentionsRealPerson };

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return !t ? '' : /[.!?]$/.test(t) ? t : `${t}.`;
};

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s);
const cap = (s: string) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : s);

const styleLead = (scene: VideoScene) => STYLE_LEAD[scene.style];

/** 구간 한 줄: [0-3s] Close-up, slow push-in: Yuna looks up and smiles. She says softly: "…" */
function shotLine(scene: VideoScene, shot: VideoShot): string {
  const head = `[${shot.start}-${shot.end}s]`;
  const action = sentence(cap(shot.action));
  return `${head} ${shot.camera ? `${cap(shot.camera.replace(/[.:]+$/, ''))}: ` : ''}${action}${spokenLine(scene, shot)}`;
}

function seedancePrompt(scene: VideoScene): string {
  return [
    [
      sentence(styleLead(scene)),
      sentence(people(scene)),
      castLock(scene),
      sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
      sentence(`Mood: ${scene.mood}. Overall camera: ${scene.camera}`),
    ].join(' '),
    ...scene.shots.map((s) => shotLine(scene, s)),
    dialogueNote(scene),
    tastefulNote(scene),
    PROP_SCALE,
    barrierNote(scene),
    VIDEO_CLOSING.seedance,
  ].filter(Boolean).join('\n');
}

function wanPrompt(scene: VideoScene): string {
  return [
    sentence(styleLead(scene)),
    sentence(`Subject: ${people(scene)}`),
    castLock(scene),
    sentence(`Scene: ${scene.setting}, ${lower(scene.time)}`),
    sentence(`Lighting and color: ${scene.lighting}`),
    sentence(`Atmosphere: ${scene.mood}`),
    sentence(`Camera style: ${scene.camera}`),
    'Timeline:',
    ...scene.shots.map((s) => shotLine(scene, s)),
    dialogueNote(scene),
    tastefulNote(scene),
    PROP_SCALE,
    barrierNote(scene),
    VIDEO_CLOSING.wan,
  ].filter(Boolean).join('\n');
}

/** Vivix W1.2: [0-3s] 표기는 문서에 없어서 대략적인 초는 괄호로만. 부정 프롬프트 칸이 없어 금지 사항은 끝에 쓴다. */
function vivixPrompt(scene: VideoScene, closing: string = VIDEO_CLOSING.vivix): string {
  const order = (i: number, n: number) => (i === 0 ? 'First' : i === n - 1 ? 'Finally' : 'Then');
  const shots = scene.shots.map((s, i) =>
    `${order(i, scene.shots.length)} (about ${s.start}-${s.end}s)${s.camera ? `, ${lower(s.camera.replace(/[.:]+$/, ''))}` : ''}: ${sentence(s.action)}${spokenLine(scene, s)}`);
  return [
    [
      sentence(styleLead(scene)),
      sentence(people(scene)),
      castLock(scene),
      sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
      sentence(`Mood: ${scene.mood}. Camera: ${scene.camera}`),
    ].join(' '),
    ...shots,
    dialogueNote(scene),
    tastefulNote(scene),
    PROP_SCALE,
    barrierNote(scene),
    closing,
  ].filter(Boolean).join('\n');
}

export function formatVideoPrompt(model: VideoModelId, scene: VideoScene): { prompt: string; negativePrompt?: string } {
  switch (model) {
    case 'seedance':
      return { prompt: seedancePrompt(scene) };
    case 'wan':
      return { prompt: wanPrompt(scene), negativePrompt: wanNegativePrompt(scene) };
    case 'vivix':
      return { prompt: vivixPrompt(scene) };
    case 'minimax':
      // MiniMax 도 Vivix 처럼 자연스러운 문장 프롬프트를 잘 따른다
      return { prompt: vivixPrompt(scene, VIDEO_CLOSING.minimax) };
    case 'pruna':
    case 'vidu':
    case 'pixverse':
    case 'magi':
    case 'kling':
      // 새 업체들도 같은 자연어 장면 프롬프트를 쓴다 (규칙은 모든 업체 공통)
      return { prompt: vivixPrompt(scene, VIDEO_CLOSING[model]) };
  }
}

/** 영상으로 만들 수 없는 내용 (사용자가 고친 프롬프트도 다시 검사한다) */
export function promptBlockReason(text: string): 'minor' | 'real_person' | null {
  if (MINOR_VIDEO.test(text)) return 'minor';
  if (mentionsRealPerson(text)) return 'real_person';
  return null;
}
