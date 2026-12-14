import type { VideoModelId, VideoScene } from '@nexora/shared';

/**
 * 장면(VideoScene) → 영상 모델별 프롬프트.
 * 모델마다 잘 먹히는 쓰기 방식이 달라서 따로 만든다. 프롬프트는 영어로 쓴다 (영상 모델은 영어를 가장 잘 따른다).
 * - Seedance: 짧고 영화적인 한 문단. 주체 → 동작 순서("then") → 카메라 지시 → 분위기.
 * - Wan: 주체 + 장소 + 움직임 + 미적 요소(조명·샷 크기·색감) + 스타일을 자세히, 부정 프롬프트를 따로.
 */

const sentence = (s: string) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return !t ? '' : /[.!?]$/.test(t) ? t : `${t}.`;
};

/** 문장 중간에 이어 붙일 때: 대명사·관사로 시작하면 소문자로 (이름은 그대로) */
const midSentence = (s: string) =>
  /^(She|He|They|The|A|An|Her|His|Their|It|Both)\b/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s;
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s);

const styleLead = (scene: VideoScene) =>
  scene.style === 'anime'
    ? 'Anime-style 2D animation, clean line art, cel shading, expressive faces'
    : 'Cinematic live-action footage, photorealistic, natural skin texture, shallow depth of field';

const people = (scene: VideoScene) =>
  scene.characters.map((c) => `${c.who === 'user' ? 'Their partner' : `${c.name} (adult)`}: ${c.appearance}`).join('; ');

function seedancePrompt(scene: VideoScene): string {
  const beats = scene.beats.map((b, i) => (i === 0 ? b.replace(/[.!]+$/, '') : `then ${midSentence(b.replace(/[.!]+$/, ''))}`)).join(', ');
  return [
    sentence(styleLead(scene)),
    sentence(people(scene)),
    sentence(`${scene.setting}, ${lower(scene.time)}, ${lower(scene.lighting)}`),
    sentence(beats),
    scene.line ? sentence(`${scene.characters[0]!.name} says softly: "${scene.line}"`) : '',
    sentence(`Camera: ${scene.camera}`),
    sentence(`Mood: ${scene.mood}`),
    'Consistent faces and outfits throughout, smooth natural motion.',
  ].filter(Boolean).join(' ');
}

function wanPrompt(scene: VideoScene): string {
  return [
    sentence(styleLead(scene)),
    sentence(`Subject: ${people(scene)}`),
    sentence(`Scene: ${scene.setting}, ${lower(scene.time)}`),
    sentence(`Motion: ${scene.beats.join('; ')}`),
    scene.line ? sentence(`Dialogue: ${scene.characters[0]!.name} softly says "${scene.line}"`) : '',
    sentence(`Camera: ${scene.camera}`),
    sentence(`Lighting and color: ${scene.lighting}`),
    sentence(`Atmosphere: ${scene.mood}`),
    'High detail, stable identity, fluid natural motion, 24fps.',
  ].filter(Boolean).join(' ');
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
