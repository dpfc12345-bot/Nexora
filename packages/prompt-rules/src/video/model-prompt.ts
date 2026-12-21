import type { SceneLike, SceneShot } from './types';

/**
 * 영상 모델에 보내는 프롬프트 안에 들어가는 고정 문구들.
 * 영상 모델은 영어를 가장 잘 따르므로 모두 영어.
 */

/** 그림체 첫 문장 */
export const STYLE_LEAD = {
  anime: 'Anime-style 2D animation, clean line art, cel shading, expressive faces',
  realistic: 'Cinematic live-action footage, photorealistic, natural skin texture, shallow depth of field',
} as const;

/** 참조 이미지(대표 이미지)가 있을 때 캐릭터 외모: 글로 쓴 머리색·옷이 이미지와 엇갈리지 않게 */
export const REFERENCE_LOOK = 'exactly as in Image 1 (same face, same hair colour, hair length and hairstyle, same body and outfit)';
/**
 * 참조 이미지 + 그 이미지에 보이는 외모를 글로도 적는다 (머리색·길이·대표 의상).
 * 막는 문제: Image 1 이 분홍 단발인데 다음 영상에서 검은 머리로 나옴 (이미지만으로는 머리색이 바뀌기도 한다).
 */
export const referenceLook = (look?: string) => (look?.trim() ? `${REFERENCE_LOOK}: ${look.trim()}` : REFERENCE_LOOK);
/**
 * 대화에서 옷을 갈아입은 경우: 얼굴·머리는 Image 1 그대로, 옷만 지금 입은 것으로.
 * 막는 문제: 참조 이미지의 대표 의상이 계속 나와서, 갈아입은 옷이 영상에 반영되지 않음.
 */
export const REFERENCE_LOOK_NEW_OUTFIT = 'same face, same hair colour, hair length and hairstyle and same body as in Image 1, but NOT the outfit from Image 1 — now wearing';
export const referenceLookWithOutfit = (outfit: string) => `${REFERENCE_LOOK_NEW_OUTFIT}: ${outfit.trim()}`;
/** 인물 고정 문장에서 참조 이미지를 가리키는 말 / 이미지를 못 올린 업체에서 대신 쓰는 말 */
export const CAST_FROM_IMAGE = 'has the appearance from Image 1';
export const CAST_NO_IMAGE = 'has the main character\'s appearance';
/** 참조 이미지를 못 올렸을 때 REFERENCE_LOOK 대신 쓰는 말 (없는 이미지를 가리키지 않게) */
export const NO_REFERENCE_LOOK = 'consistent look throughout';

/** Vivix: 참조 이미지를 올렸을 때 프롬프트 맨 앞에 붙인다. Image 1 은 캐릭터에게만 쓴다 (상대역 복제 방지) */
export const REFERENCE_IMAGE_PREFIX =
  'Image 1 shows ONLY the main character: use that face, hair and outfit for the main character and for no one else. Any other person has a clearly different face, hair and clothes.';

/**
 * 이어지는 영상: 앞 영상의 마지막 장면 그림을 참조 이미지로 함께 보낸다 (여러 장을 받는 업체만).
 * 막는 문제: 이어지는 영상에서 상대역 얼굴이 바뀌고, 누워 있던 두 사람이 갑자기 앉아 있고, 묶은 머리 위치가 달라짐.
 * n: 그 그림의 번호 (캐릭터 대표 이미지가 Image 1 이면 2)
 */
export function previousFrameNote(n: number): string {
  const img = `Image ${n}`;
  return `${img} is the last moment of the previous clip of this story. Shot 1 continues straight from ${img}: same place, same lighting, and the same positions and body poses — whoever is lying, sitting or standing there stays that way until a shot says they move. Every person looks exactly as in ${img}: the partner has the same face, hair, build and clothes, and the main character keeps the same hairstyle (including where the hair is tied), hair length and clothes, unless a shot says someone changes clothes.`;
}

/** 옷을 갈아입은 장면: 이미지에서는 얼굴·머리만 가져오고 옷은 글을 따른다 */
export const REFERENCE_IMAGE_PREFIX_NEW_OUTFIT =
  'Image 1 shows ONLY the main character: use that face and hair for the main character and for no one else; the main character\'s clothes follow the text, not the image. Any other person has a clearly different face, hair and clothes.';

/** 모든 모델 공통 마지막 줄 (인물 유지 + 화면 글자 금지) */
const COMMON_CLOSING = 'Same faces and outfits throughout, smooth natural motion. No on-screen text, subtitles, watermarks or logos.';
/** 모델별 마지막 줄: 공통 문장 + 모델에 맞는 짧은 덧붙임 */
export const VIDEO_CLOSING = {
  seedance: COMMON_CLOSING,
  wan: `${COMMON_CLOSING} High detail, 24fps.`,
  vivix: COMMON_CLOSING,
  minimax: COMMON_CLOSING,
  pruna: COMMON_CLOSING,
  vidu: COMMON_CLOSING,
  pixverse: COMMON_CLOSING,
  magi: COMMON_CLOSING,
  kling: COMMON_CLOSING,
} as const;

/**
 * 업체에 참조 이미지를 실제로 올렸는지에 따라 프롬프트를 맞춘다 (모든 업체 어댑터가 같이 쓴다).
 * 올렸으면 맨 앞에 "Image 1 은 캐릭터에게만" 문장, 못 올렸으면 없는 이미지를 가리키지 않게 "Image 1" 언급을 바꾼다.
 */
export function withReferenceImage(prompt: string, uploaded: boolean): string {
  if (uploaded) return `${prompt.includes(REFERENCE_LOOK_NEW_OUTFIT) ? REFERENCE_IMAGE_PREFIX_NEW_OUTFIT : REFERENCE_IMAGE_PREFIX}\n${prompt}`;
  // 이미지를 못 올린 업체: 없는 이미지를 가리키지 않게 (갈아입은 옷 설명은 남긴다)
  return prompt.split(REFERENCE_LOOK).join(NO_REFERENCE_LOOK).split(`${REFERENCE_LOOK_NEW_OUTFIT}:`).join('wearing:').split(CAST_FROM_IMAGE).join(CAST_NO_IMAGE);
}

/** Wan 부정 프롬프트 */
export const WAN_NEGATIVE_PROMPT =
  'blurry, low quality, jpeg artifacts, distorted face, extra fingers, deformed hands, extra limbs, flickering, text, subtitles, watermark, logo, nudity';

/**
 * 기괴한 동작 금지: 혀 내밀기, 핥기, 침, 일그러진 입, 신체 변형 같은 장면.
 * 막는 문제: 키스 장면이 혀를 길게 내민 기괴한 영상으로 나옴. 손에 든 물건이 촉수·튜브처럼 휘어지고 몸에 붉은 액체가 튄 영상.
 * 사용자가 직접 요청해서 장면(동작·대사·장소)에 이미 들어 있으면 막지 않는다.
 */
export const GROTESQUE_ACTION =
  /\b(tongues?|lick(s|ed|ing)?|drool(s|ed|ing)?|saliva|spit(s|ting)?|slobber\w*|vomit\w*|gore|gory|body[- ]horror|mutilat\w*|disfigur\w*|grotesque)\b|혀|핥|침을?\s*흘|군침|토하|구토|기괴|엽기/i;
export const TASTEFUL_MOTION =
  'Faces and bodies stay natural and tasteful: no tongues sticking out, no licking, no drool or saliva, no gaping or distorted mouths, no grotesque or body-horror close-ups; kisses are gentle, closed-mouth lip kisses. Objects keep a simple, solid, recognizable shape: nothing bends, melts, stretches or turns into tubes or tentacles, and no strange red or sticky liquid splatters on skin or clothes. No grotesque or bizarre body features.';
const WAN_TASTEFUL_NEGATIVE = 'tongue out, licking, drool, saliva, gaping mouth, distorted mouth, grotesque, body horror, tentacles, melting objects, warped objects, splattered liquid';

const sceneText = (scene: SceneLike) =>
  [scene.setting ?? '', ...scene.shots.flatMap((s) => [s.action, s.line ?? ''])].join(' ');
/** 사용자가 그런 동작을 요청했는지 (장면에 이미 들어 있는지) */
export const asksForGrotesque = (scene: SceneLike) => GROTESQUE_ACTION.test(sceneText(scene));
/** 요청이 없으면 기괴한 동작 금지 문장, 요청했으면 빈 문자열 */
export const tastefulNote = (scene: SceneLike) => (asksForGrotesque(scene) ? '' : TASTEFUL_MOTION);
/** Wan 부정 프롬프트: 요청이 없으면 기괴한 동작도 뺀다 */
export const wanNegativePrompt = (scene: SceneLike) =>
  asksForGrotesque(scene) ? WAN_NEGATIVE_PROMPT : `${WAN_NEGATIVE_PROMPT}, ${WAN_TASTEFUL_NEGATIVE}`;

/**
 * 소품 크기: 손에 드는 작은 물건은 실제 크기로.
 * 막는 문제: 립스틱이 손전등·텀블러만 하게 커지는 등, 영상 모델이 소품을 실제보다 크게 그림.
 */
export const PROP_SCALE =
  'Every object keeps its real-world size and proportions: small handheld items (a lipstick, a ring, a key, a phone, a cup) are small and fit inside the hand, never oversized.';

/**
 * 닫힌 문(창문·대문) 사이로 나누는 장면: 문은 끝까지 닫혀 있고 두 사람은 문 양쪽에 있다.
 * 막는 문제: 닫힌 문 앞에서 열어 달라고 소리치며 문 너머로 대화하는 장면인데, 영상에서는 문이 처음부터 열려 있음.
 * 장면에 닫힌 문이 있을 때만 넣는다 (프롬프트가 쓸데없이 길어지지 않게). 장면에서 문을 여는 동작이 있으면 그 장면부터는 열어도 된다.
 */
export const CLOSED_BARRIER =
  /\b(closed|shut|locked|bolted)\s+(front\s+|bedroom\s+|bathroom\s+|apartment\s+|glass\s+|wooden\s+|metal\s+)?(doors?|gates?|windows?)\b|\bthrough\s+the\s+(closed\s+|locked\s+)?(doors?|gates?|windows?|wall)\b|\b(doors?|gates?|windows?)\s+(stays?|remains?|is|are|still)\s+(closed|shut|locked)\b|\bbehind\s+the\s+(closed\s+|locked\s+)?doors?\b|닫힌\s*(현관)?문|잠긴\s*(현관)?문|문(이|을)?\s*(닫|잠)|문\s*(너머|사이|건너|밖에서|안에서)|문을\s*사이에/i;
export const OPENS_BARRIER = /\b(opens?|opened|opening|unlocks?|unlocked|unlocking|swings?\s+open|bursts?\s+open|flings?\s+open)\b[^.]{0,30}\b(doors?|gates?|windows?)\b|\b(doors?|gates?|windows?)\b[^.]{0,20}\b(opens|swings open|bursts open|creaks open)\b|문(을|이)?\s*(열|벌컥)/i;
export const CLOSED_BARRIER_RULE =
  'The closed door (or window, gate) between them stays fully CLOSED for the whole video: never show it open or ajar, the two people stay on opposite sides and talk through it, each seen on their own side.';
export const CLOSED_BARRIER_UNTIL_OPENED =
  'The closed door (or window, gate) between them starts fully CLOSED and stays closed, with the two people on opposite sides talking through it, until the exact moment a shot above says it opens — never open or ajar before that.';
/** 장면에 닫힌 문이 있으면 문 규칙 한 줄, 없으면 빈 문자열 */
export function barrierNote(scene: SceneLike): string {
  const all = sceneText(scene);
  if (!CLOSED_BARRIER.test(all)) return '';
  return OPENS_BARRIER.test(scene.shots.map((s) => s.action).join(' ')) ? CLOSED_BARRIER_UNTIL_OPENED : CLOSED_BARRIER_RULE;
}

export const characterName =(scene: SceneLike) => scene.characters.find((c) => c.who === 'character')?.name ?? scene.characters[0]!.name;
const partnerLabel = (p: { who: string; name: string }) => (p.who === 'user' ? 'the partner' : p.name);

/**
 * 자리 고정: 샷에 적힌 자리 그대로. 침대·소파·욕조에는 샷이 그렇다고 한 사람만.
 * 막는 문제: 캐릭터 혼자 침대에 눕고 상대역은 옆에 서 있어야 하는데, 투샷을 맞추려고 상대역까지 침대에 같이 눕힘.
 */
export const PLACEMENT_RULE =
  'Everyone stays exactly where the shots place them: only a person a shot says is lying, sitting or getting onto a bed, sofa or bath is on it; anyone else stays standing or sitting where the shots put them, never lying beside them. A shot that does not mention a person does not show them.';

/**
 * 인물 고정: 몇 명인지, 참조 이미지(Image 1)는 누구에게만 쓰는지, 상대역은 다른 사람이라는 걸 못 박는다.
 * 막는 문제: 두 사람이 붙는 장면(키스 등)에서 상대역 얼굴이 캐릭터 얼굴로 바뀌어 '자기가 자기랑' 있는 영상.
 */
export function castLock(scene: SceneLike): string {
  const main = characterName(scene);
  const others = scene.characters.filter((c) => c.who !== 'character');
  if (!others.length) return `Only one person in this video: ${main}.`;
  const usesRef = scene.characters.some((c) => c.who === 'character' && /Image 1/.test(c.appearance));
  const otherNames = others.map(partnerLabel).join(' and ');
  return [
    `Exactly ${scene.characters.length} different people in this video, the same people throughout (a shot may show only one of them); nobody changes identity or is duplicated, and each keeps the same hair length, hairstyle, hair colour and outfit from the first frame to the last.`,
    usesRef
      ? `Only ${main} ${CAST_FROM_IMAGE}; ${otherNames} must NOT share ${main}'s hairstyle, outfit or facial features.`
      : `${otherNames} must NOT share ${main}'s hairstyle, outfit or facial features.`,
    PLACEMENT_RULE,
    screenSides(scene),
  ].filter(Boolean).join(' ');
}

/**
 * 화면 좌우 고정 (180도 규칙): 캐릭터는 왼쪽, 상대역은 오른쪽.
 * 막는 문제: 컷이 바뀔 때 카메라가 반대편으로 넘어가 두 사람 자리가 뒤바뀌는 것.
 * 두 사람일 때만 좌우를 정한다 (세 명 이상은 '넘어가지 말 것'만).
 */
export function screenSides(scene: SceneLike): string {
  if (scene.characters.length < 2) return '';
  const main = characterName(scene);
  const other = scene.characters.find((c) => c.who !== 'character')!;
  const sides = scene.characters.length === 2
    ? `Screen positions never change: ${main} is always on the LEFT side of the frame and ${partnerLabel(other)} on the RIGHT whenever both are in frame. `
    : '';
  return `${sides}The camera stays on the same side of the two people for the whole video (never crosses the line), filmed as one continuous take with smooth camera moves instead of hard cuts.`;
}

/** 인물 소개 한 줄 */
export const people = (scene: SceneLike) =>
  scene.characters.map((c) => `${c.who === 'user' ? 'Their partner' : `${c.name} (adult)`}: ${c.appearance}`).join('; ');

/**
 * 대사 한 줄: 누가, 무슨 언어로 말하는지 붙인다.
 * 막는 문제: 상대역의 대사를 캐릭터가 말하는 것.
 */
export const spokenLine = (scene: SceneLike, shot: SceneShot) =>
  shot.line
    ? ` ${shot.speaker === 'partner' ? 'Their partner' : characterName(scene)} says${shot.delivery ? ` (${shot.delivery.replace(/[()"]/g, '')})` : ''}${scene.dialogueLanguage ? ` in ${scene.dialogueLanguage}` : ''}: "${shot.line.replace(/"/g, "'")}"`
    : '';

/** 대사가 있으면 언어·발음·입 모양을 못 박는다 (한국어 채팅 → 한국어 대사) */
export const dialogueNote = (scene: SceneLike) =>
  scene.dialogueLanguage && scene.shots.some((s) => s.line)
    ? `All spoken dialogue is in ${scene.dialogueLanguage}, exactly as written in quotes, with natural native ${scene.dialogueLanguage} pronunciation and matching lip sync. People talk like real people in a drama, not reading aloud: natural rhythm, small pauses and breaths, the emotion of each line in the voice as described in brackets; the two voices clearly differ.`
    : '';
