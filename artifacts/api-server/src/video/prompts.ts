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

/**
 * 인물 고정: 몇 명인지, 참조 이미지(Image 1)는 누구에게만 쓰는지, 상대역은 다른 사람이라는 걸 못 박는다.
 * (두 사람이 붙는 장면에서 영상 모델이 상대역 얼굴을 캐릭터 얼굴로 바꿔 버리는 걸 막는다)
 */
const castLock = (scene: VideoScene) => {
  const main = characterName(scene);
  const others = scene.characters.filter((c) => c.who !== 'character');
  if (!others.length) return `Only one person in this video: ${main}.`;
  const usesRef = scene.characters.some((c) => c.who === 'character' && /Image 1/.test(c.appearance));
  const otherNames = others.map((c) => (c.who === 'user' ? 'the partner' : c.name)).join(' and ');
  return [
    `Exactly ${scene.characters.length} different people in this video, the same people in every shot; nobody changes identity or is duplicated.`,
    usesRef ? `Only ${main} has the appearance from Image 1; ${otherNames} must NOT share ${main}'s hairstyle, outfit or facial features.` : `${otherNames} must NOT share ${main}'s hairstyle, outfit or facial features.`,
    screenSides(scene),
  ].join(' ');
};

/**
 * 화면 좌우 고정 (180도 규칙): 캐릭터는 왼쪽, 상대역은 오른쪽. 카메라가 반대편으로 넘어가 자리가 뒤바뀌는 걸 막는다.
 * 두 사람일 때만 (세 명 이상은 자리를 정하기 어려워 '넘어가지 말 것'만 쓴다).
 */
const screenSides = (scene: VideoScene) => {
  if (scene.characters.length < 2) return '';
  const main = characterName(scene);
  const other = scene.characters.find((c) => c.who !== 'character')!;
  const otherName = other.who === 'user' ? 'the partner' : other.name;
  const sides = scene.characters.length === 2
    ? `Screen positions never change: ${main} is always on the LEFT side of the frame and ${otherName} on the RIGHT, in every shot. `
    : '';
  return `${sides}The camera stays on the same side of the two people for the whole video (never crosses the line), filmed as one continuous take with smooth camera moves instead of hard cuts.`;
};

const people = (scene: VideoScene) =>
  scene.characters.map((c) => `${c.who === 'user' ? 'Their partner' : `${c.name} (adult)`}: ${c.appearance}`).join('; ');

const characterName = (scene: VideoScene) => scene.characters.find((c) => c.who === 'character')?.name ?? scene.characters[0]!.name;
/** 대사 한 줄: 누가, 무슨 언어로 말하는지 붙인다 (상대역의 대사를 캐릭터가 말하지 않게) */
const spoken = (scene: VideoScene, shot: VideoShot) =>
  shot.line
    ? ` ${shot.speaker === 'partner' ? 'Their partner' : characterName(scene)} says softly${scene.dialogueLanguage ? ` in ${scene.dialogueLanguage}` : ''}: "${shot.line.replace(/"/g, "'")}"`
    : '';

/** 대사가 있으면 언어·발음·입 모양을 못 박는다 */
const dialogueNote = (scene: VideoScene) =>
  scene.dialogueLanguage && scene.shots.some((s) => s.line)
    ? `All spoken dialogue is in ${scene.dialogueLanguage}, exactly as written in quotes, with natural native ${scene.dialogueLanguage} pronunciation and matching lip sync.`
    : '';

/** 구간 한 줄: [0-3s] Close-up, slow push-in: Yuna looks up and smiles. She says softly: "…" */
function shotLine(scene: VideoScene, shot: VideoShot): string {
  const head = `[${shot.start}-${shot.end}s]`;
  const action = sentence(cap(shot.action));
  const line = spoken(scene, shot);
  return `${head} ${shot.camera ? `${cap(shot.camera.replace(/[.:]+$/, ''))}: ` : ''}${action}${line}`;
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
    'Same faces and outfits in every shot, smooth natural motion, no on-screen text.',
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
    'High detail, stable identity across shots, fluid natural motion, 24fps.',
  ].filter(Boolean).join('\n');
}

/**
 * Vivix W1.2: 문서 권장대로 자연어로 "First / Then / Finally" 순서를 쓴다.
 * (구간 표기 [0-3s] 는 문서에 없어서 대략적인 초는 괄호로만 붙인다.) 부정 프롬프트 칸이 없어 금지 사항은 본문 끝에 쓴다.
 */
function vivixPrompt(scene: VideoScene): string {
  const order = (i: number, n: number) => (i === 0 ? 'First' : i === n - 1 ? 'Finally' : 'Then');
  const shots = scene.shots.map((s, i) => {
    const line = spoken(scene, s);
    return `${order(i, scene.shots.length)} (about ${s.start}-${s.end}s)${s.camera ? `, ${lower(s.camera.replace(/[.:]+$/, ''))}` : ''}: ${sentence(s.action)}${line}`;
  });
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
    'Same faces and outfits throughout, smooth natural motion. No on-screen text, subtitles, watermarks or logos.',
  ].filter(Boolean).join('\n');
}

export const WAN_NEGATIVE_PROMPT =
  'blurry, low quality, jpeg artifacts, distorted face, extra fingers, deformed hands, extra limbs, flickering, text, subtitles, watermark, logo, nudity';

export function formatVideoPrompt(model: VideoModelId, scene: VideoScene): { prompt: string; negativePrompt?: string } {
  switch (model) {
    case 'seedance':
      return { prompt: seedancePrompt(scene) };
    case 'wan':
      return { prompt: wanPrompt(scene), negativePrompt: WAN_NEGATIVE_PROMPT };
    case 'vivix':
      return { prompt: vivixPrompt(scene) };
  }
}

/**
 * 영상으로 만들 수 없는 내용 (사용자가 고친 프롬프트도 다시 검사한다).

 

/** 미성년으로 보이는 표현 */
export const MINOR_VIDEO =
  /(\bchild(ren)?\b|\bkids?\b|\bminor\b|\bteen(ager|age)?s?\b|under\s?age|schoolgirl|schoolboy|high school (girl|boy|student)|middle school|\bloli\b|\bshota\b|초등학생|중학생|고등학생|여고생|남고생|미성년|어린이|아동|小学生|中学生|高校生|未成年|ロリ|萝莉|قاصر|طفل)/i;

/**
 * 실존 인물 (딥페이크 방지). 최종 판단은 생성 직전 사내 LLM 검사(realperson.ts)가 하고,
 * 여기서는 '닮게/얼굴로' 같은 표현과 널리 알려진 이름을 먼저 빠르게 거른다.
 */
const LOOKALIKE =
  /(닮은|닮게|닮았|처럼 생긴|얼굴로|얼굴을 한|도플갱어|딥페이크|얼굴 합성|실존 인물|실제 인물|연예인|\blook(s|ing)?[- ]?alike\b|\blooks? (just |exactly )?like\b|\bresembl|\bface of\b|\bdeep ?fake|\bface ?swap|\breal(-life)? person\b|\bcelebrit(y|ies)\b|そっくり|似ている|长得像|换脸|يشبه)/i;

// 일반 단어와 겹치는 이름(공유·태연·사나·로제·지수·정국·태양 등)은 넣지 않는다 — LLM 검사가 맡는다
const FAMOUS_KO = [
  '아이유', '제니', '블랙핑크', '카리나', '장원영', '안유진', '뉴진스', '에스파', '아이브', '트와이스', '쯔위', '소녀시대',
  '방탄소년단', '차은우', '김태희', '전지현', '송혜교', '손예진', '한소희', '김고은', '박보영', '아이린',
  '박서준', '송중기', '현빈', '이민호', '김수현', '박보검', '이도현', '정해인', '마동석', '이병헌', '손흥민', '김연아', '유재석', '강호동', '지드래곤',
  '윤석열', '이재명', '문재인', '박근혜', '김정은', '한동훈',
];
const FAMOUS_EN = [
  'Taylor Swift', 'Billie Eilish', 'Ariana Grande', 'Selena Gomez', 'Scarlett Johansson', 'Emma Watson', 'Margot Robbie', 'Zendaya', 'Sydney Sweeney', 'Jenna Ortega',
  'Timoth[eé]e Chalamet', 'Tom Holland', 'Tom Cruise', 'Brad Pitt', 'Leonardo DiCaprio', 'Keanu Reeves', 'Ryan Gosling', 'Henry Cavill', 'Chris Hemsworth',
  'Kim Kardashian', 'Kylie Jenner', 'Beyonc[eé]', 'Rihanna', 'Lady Gaga', 'Dua Lipa', 'Olivia Rodrigo', 'Sabrina Carpenter', 'Gal Gadot', 'Angelina Jolie',
  'Elon Musk', 'Donald Trump', 'Joe Biden', 'Barack Obama', 'Kamala Harris', 'Vladimir Putin', 'Xi Jinping', 'Mark Zuckerberg',
  'Cristiano Ronaldo', 'Lionel Messi', 'Son Heung-?min', 'Jung ?kook', 'Blackpink', 'BTS', 'Jennie Kim', 'Kim Jisoo',
];
const FAMOUS = new RegExp(`(${FAMOUS_KO.join('|')})|\\b(${FAMOUS_EN.join('|')})\\b`, 'i');

/** 우리가 넣는 참조 이미지 문구("Image 1 처럼")는 실존 인물 요청이 아니다 → 검사 전에 지운다 */
const OUR_REFERENCE_PHRASES = /\b(looks?|looking) (just |exactly )?like (the person in )?Image \d\b|\b(face|faces) (from|in|of) Image \d\b/gi;

export function mentionsRealPerson(text: string): boolean {
  const t = text.replace(OUR_REFERENCE_PHRASES, '');
  return LOOKALIKE.test(t) || FAMOUS.test(t);
}

export function promptBlockReason(text: string): 'minor' | 'real_person' | null {
  if (MINOR_VIDEO.test(text)) return 'minor';
  if (mentionsRealPerson(text)) return 'real_person';
   return null;
}
