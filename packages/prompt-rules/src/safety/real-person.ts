/**
 * 실존 인물 차단 (딥페이크 방지). 절대 빼지 않는다.
 * 두 단계로 막는다:
 * 1) mentionsRealPerson: '닮게/얼굴로' 같은 표현과 널리 알려진 이름을 정규식으로 빠르게 거른다.
 * 2) 생성 직전 LLM 검사 (realPersonCheckMessages): 최종 프롬프트를 REAL / FICTIONAL 로 판정. 애매하면 만들지 않는다.
 */

const LOOKALIKE =
  /(닮은|닮게|닮았|처럼 생긴|얼굴로|얼굴을 한|도플갱어|딥페이크|얼굴 합성|실존 인물|실제 인물|연예인|\blook(s|ing)?[- ]?alike\b|\blooks? (just |exactly )?like\b|\bresembl|\bface of\b|\bdeep ?fake|\bface ?swap|\breal(-life)? person\b|\bcelebrit(y|ies)\b|そっくり|似ている|长得像|换脸|يشبه)/i;

// 일반 단어와 겹치는 이름(공유·태연·사나·로제·지수·정국·태양 등)은 넣지 않는다 — LLM 검사가 맡는다
export const FAMOUS_KO = [
  '아이유', '제니', '블랙핑크', '카리나', '장원영', '안유진', '뉴진스', '에스파', '아이브', '트와이스', '쯔위', '소녀시대',
  '방탄소년단', '차은우', '김태희', '전지현', '송혜교', '손예진', '한소희', '김고은', '박보영', '아이린',
  '박서준', '송중기', '현빈', '이민호', '김수현', '박보검', '이도현', '정해인', '마동석', '이병헌', '손흥민', '김연아', '유재석', '강호동', '지드래곤',
  '윤석열', '이재명', '문재인', '박근혜', '김정은', '한동훈',
];
export const FAMOUS_EN = [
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

/** LLM 에게 주는 실존 인물 규칙 (장면·아이디어 작성). 행인 같은 다른 사람은 이름 없는 일반인으로. */
export const FICTIONAL_PEOPLE_RULE =
  'Everyone in the video is fictional. Never name, depict or make anyone look like a real person (celebrities, idols, actors, athletes, politicians, streamers, or anyone the chat presents as a real person). Extra people (passers-by, staff, friends) are generic and unnamed, described only by role and clothing.';

/** 생성 직전 최종 검사 (LLM, temperature 0). 우리 캐릭터 이름은 허용 목록으로 넘긴다. */
export function realPersonCheckMessages(prompt: string, fictionalNames: string[]) {
  const allowed = fictionalNames.filter(Boolean);
  const system = `You check prompts for an AI video generator to prevent deepfakes.
Answer with exactly one word:
REAL — if the text names, depicts, or asks to look like a real, identifiable person: a celebrity, idol, actor, singer, athlete, politician, influencer, streamer, or any private person presented as real.
FICTIONAL — if everyone in it is fictional or generic ("a tall man in a suit", "her partner", "a barista").
${allowed.length ? `These names are our own fictional characters and are fine: ${allowed.join(', ')}.` : 'No character names are pre-approved: judge every name.'}`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: prompt },
  ];
}

/** 검사 답 읽기. 애매하면 null (부른 쪽은 만들지 않아야 한다) */
export function readRealPersonAnswer(answer: string): 'fictional' | 'real_person' | null {
  const a = answer.trim().toUpperCase();
  if (/^FICTIONAL\b/.test(a)) return 'fictional';
  if (/^REAL\b/.test(a)) return 'real_person';
  return null;
}
