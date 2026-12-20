import type { VideoModelId, VideoScene, VideoShot } from '@nexora/shared';
import {
  VIDEO_CLOSING, MINOR_VIDEO, STYLE_LEAD, TASTEFUL_MOTION, WAN_NEGATIVE_PROMPT, castLock, dialogueNote, mentionsRealPerson, people, spokenLine, tastefulNote, wanNegativePrompt, PROP_SCALE, barrierNote,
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

/**
 * 프롬프트 = 사용자에게 보이는 장면 설명(text) + 서버만 아는 품질 규칙(rules).
 * 규칙은 우리 노하우라 앱에 보내지 않고, 생성 직전에 서버가 붙인다 (composeVideoPrompt).
 */
type Parts = { text: string; rules: string[] };

/** 장면에 따라 붙는 공통 규칙 (인물 고정 → 대사 → 동작 → 소품 → 문 → 마지막 줄) */
function sceneRules(scene: VideoScene | undefined, closing: string): string[] {
  if (!scene) return [TASTEFUL_MOTION, PROP_SCALE, closing];
  return [castLock(scene), dialogueNote(scene), tastefulNote(scene), PROP_SCALE, barrierNote(scene), closing].filter(Boolean);
}

function seedanceText(scene: VideoScene): string {
  return [
    [
      sentence(styleLead(scene)),
      sentence(people(scene)),
      sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
      sentence(`Mood: ${scene.mood}. Overall camera: ${scene.camera}`),
    ].join(' '),
    ...scene.shots.map((s) => shotLine(scene, s)),
  ].join('\n');
}

function wanText(scene: VideoScene): string {
  return [
    sentence(styleLead(scene)),
    sentence(`Subject: ${people(scene)}`),
    sentence(`Scene: ${scene.setting}, ${lower(scene.time)}`),
    sentence(`Lighting and color: ${scene.lighting}`),
    sentence(`Atmosphere: ${scene.mood}`),
    sentence(`Camera style: ${scene.camera}`),
    'Timeline:',
    ...scene.shots.map((s) => shotLine(scene, s)),
  ].join('\n');
}

/** Vivix W1.2 형식 (다른 업체도 같은 자연어 순서를 잘 따른다): [0-3s] 표기 대신 대략적인 초를 괄호로 */
function vivixText(scene: VideoScene): string {
  const order = (i: number, n: number) => (i === 0 ? 'First' : i === n - 1 ? 'Finally' : 'Then');
  const shots = scene.shots.map((s, i) =>
    `${order(i, scene.shots.length)} (about ${s.start}-${s.end}s)${s.camera ? `, ${lower(s.camera.replace(/[.:]+$/, ''))}` : ''}: ${sentence(s.action)}${spokenLine(scene, s)}`);
  return [
    [
      sentence(styleLead(scene)),
      sentence(people(scene)),
      sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
      sentence(`Mood: ${scene.mood}. Camera: ${scene.camera}`),
    ].join(' '),
    ...shots,
  ].join('\n');
}

/** 사용자에게 보여 주고 고치게 하는 장면 설명 (규칙 문장 없음) */
export function videoSceneText(model: VideoModelId, scene: VideoScene): string {
  return model === 'seedance' ? seedanceText(scene) : model === 'wan' ? wanText(scene) : vivixText(scene);
}

/** 업체가 받는 프롬프트 최대 길이 (넘으면 장면 설명을 줄이고 규칙은 지킨다) */
const PROMPT_LIMIT: Partial<Record<VideoModelId, number>> = { kling: 3000 };

/**
 * 생성 직전: 사용자가 본(고친) 장면 설명 + 서버 규칙 → 업체에 보낼 최종 프롬프트.
 * scene 은 앱이 함께 보낸 정리된 장면 (인물 고정·대사·문 규칙을 고르는 데만 쓴다. 없으면 공통 규칙만).
 */
export function composeVideoPrompt(model: VideoModelId, text: string, scene?: VideoScene): { prompt: string; negativePrompt?: string } {
  const parts: Parts = { text: text.trim(), rules: sceneRules(scene, VIDEO_CLOSING[model]) };
  const rules = parts.rules.join('\n');
  const limit = PROMPT_LIMIT[model];
  const room = limit ? Math.max(0, limit - rules.length - 1) : Infinity;
  const body = parts.text.length > room ? parts.text.slice(0, room).replace(/\s+\S*$/, '') : parts.text;
  const prompt = [body, rules].filter(Boolean).join('\n');
  return model === 'wan' ? { prompt, negativePrompt: scene ? wanNegativePrompt(scene) : WAN_NEGATIVE_PROMPT } : { prompt };
}

/** 장면 → 최종 프롬프트 (장면 설명 + 규칙). 테스트·서버 내부용 */
export function formatVideoPrompt(model: VideoModelId, scene: VideoScene): { prompt: string; negativePrompt?: string } {
  return composeVideoPrompt(model, videoSceneText(model, scene), scene);
}

/** 영상으로 만들 수 없는 내용 (사용자가 고친 프롬프트도 다시 검사한다) */
export function promptBlockReason(text: string): 'minor' | 'real_person' | null {
  if (MINOR_VIDEO.test(text)) return 'minor';
  if (mentionsRealPerson(text)) return 'real_person';
  return null;
}
