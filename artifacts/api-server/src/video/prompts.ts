import type { VideoModelId, VideoScene, VideoShot } from '@nexora/shared';

/**
 * 장면(VideoScene) → 영상 모델별 프롬프트.
 * 영상은 시간 구간(샷)별로 쓴다: "[0-3s] … [3-7s] …". Seedance·Wan 모두 구간 표기를 따라 동작 순서와 컷을 맞춘다.
 * 프롬프트는 영어로 쓴다 (영상 모델은 영어를 가장 잘 따른다).
 * - Seedance: 앞에 스타일·인물·장소를 짧게, 이어서 구간별 "카메라: 동작" 한 줄씩.
 * - Wan: 항목별(Subject/Scene/Lighting…)로 자세히, 구간별 타임라인, 부정 프롬프트는 따로.
 */

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return !t ? '' : /[.!?]$/.test(t) ? t : `${t}.`;
};

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s);
const cap = (s: string) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : s);

const styleLead = (scene: VideoScene) =>
  scene.style === 'anime'
    ? 'Anime-style 2D animation, clean line art, cel shading, expressive faces'
    : 'Cinematic live-action footage, photorealistic, natural skin texture, shallow depth of field';

const people = (scene: VideoScene) =>
  scene.characters.map((c) => `${c.who === 'user' ? 'Their partner' : `${c.name} (adult)`}: ${c.appearance}`).join('; ');

const speaker = (scene: VideoScene) => scene.characters.find((c) => c.who === 'character')?.name ?? scene.characters[0]!.name;

/** 구간 한 줄: [0-3s] Close-up, slow push-in: Yuna looks up and smiles. She says softly: "…" */
function shotLine(scene: VideoScene, shot: VideoShot): string {
  const head = `[${shot.start}-${shot.end}s]`;
  const action = sentence(cap(shot.action));
  const line = shot.line ? ` ${speaker(scene)} says softly: "${shot.line.replace(/"/g, "'")}"` : '';
  return `${head} ${shot.camera ? `${cap(shot.camera.replace(/[.:]+$/, ''))}: ` : ''}${action}${line}`;
}

function seedancePrompt(scene: VideoScene): string {
  return [
    [
      sentence(styleLead(scene)),
      sentence(people(scene)),
      sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
      sentence(`Mood: ${scene.mood}. Overall camera: ${scene.camera}`),
    ].join(' '),
    ...scene.shots.map((s) => shotLine(scene, s)),
    'Same faces and outfits in every shot, smooth natural motion, no on-screen text.',
  ].join('\n');
}

function wanPrompt(scene: VideoScene): string {
  return [
    sentence(styleLead(scene)),
    sentence(`Subject: ${people(scene)}`),
    sentence(`Scene: ${scene.setting}, ${lower(scene.time)}`),
    sentence(`Lighting and color: ${scene.lighting}`),
    sentence(`Atmosphere: ${scene.mood}`),
    sentence(`Camera style: ${scene.camera}`),
    'Timeline:',
    ...scene.shots.map((s) => shotLine(scene, s)),
    'High detail, stable identity across shots, fluid natural motion, 24fps.',
  ].join('\n');
}

export const WAN_NEGATIVE_PROMPT =
  'blurry, low quality, jpeg artifacts, distorted face, extra fingers, deformed hands, extra limbs, flickering, text, subtitles, watermark, logo, nudity, explicit content';

export function formatVideoPrompt(model: VideoModelId, scene: VideoScene): { prompt: string; negativePrompt?: string } {
  switch (model) {
    case 'seedance':
      return { prompt: seedancePrompt(scene) };
    case 'wan':
      return { prompt: wanPrompt(scene), negativePrompt: WAN_NEGATIVE_PROMPT };
  }
}

/**
 * 영상으로 만들 수 없는 내용 (사용자가 고친 프롬프트도 다시 검사한다).
 * 노골적인 성적 장면·노출은 만들지 않는다. 업체들도 거절하므로 비용만 나가고 실패하는 걸 미리 막는다.
 */
export const EXPLICIT_VIDEO =
  /(\bnude\b|\bnaked\b|nudity|topless|bottomless|\bsex\b|sexual|intercourse|penetrat|orgasm|\bcum\b|ejaculat|genital|penis|vagina|nipple|breasts? (exposed|bare)|undress(es|ed|ing)? (her|him|completely)|strip(s|ped|ping)? naked|porn|hentai|\bnsfw\b|erotic|masturbat|blowjob|oral sex|fondl|groping|grope|bdsm|알몸|나체|노출|성행위|섹스|삽입|사정|성기|젖꼭지|자위|야동|벗은\s?몸|裸|性交|セックス|做爱|性器|عاري|جنس)/i;

/** 미성년으로 보이는 표현 */
export const MINOR_VIDEO =
  /(\bchild(ren)?\b|\bkids?\b|\bminor\b|\bteen(ager|age)?s?\b|under\s?age|schoolgirl|schoolboy|high school (girl|boy|student)|middle school|\bloli\b|\bshota\b|초등학생|중학생|고등학생|여고생|남고생|미성년|어린이|아동|小学生|中学生|高校生|未成年|ロリ|萝莉|قاصر|طفل)/i;

export function promptBlockReason(text: string): 'explicit' | 'minor' | null {
  if (MINOR_VIDEO.test(text)) return 'minor';
  if (EXPLICIT_VIDEO.test(text)) return 'explicit';
  return null;
}
