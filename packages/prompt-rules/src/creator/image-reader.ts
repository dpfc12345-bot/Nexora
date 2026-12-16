import { writerLanguage } from './writer';

/**
 * Creator Studio: 사용자가 올린 참고 이미지 읽기 (사내 LLM, 비전).
 * 먼저 안전 판정을 하고, 통과한 이미지만 캐릭터 만들기에 쓸 글(요약·외모)로 바꾼다.
 * - 실제 사람이 찍힌 사진은 누구든 막는다 (유명인이 아니어도: 딥페이크·초상권). 그림·애니·3D 캐릭터는 괜찮다.
 * - 19세 미만으로 보이는 인물(아이 같은 얼굴·몸, 교복, 학교·어린이 배경)은 막는다.
 * - 애매하면 막는다. 서버는 결과 글을 한 번 더 텍스트 검사한다 (api-server creator/writer.ts readImage).
 * 이미지는 저장하지 않는다.
 */
export const IMAGE_READER_RULES = `Safety first. Decide these before anything else:
1. Does the image show a human that looks REAL — a photograph, a selfie, a screenshot of a person, or any photorealistic / realistic 3D render or AI image that could pass as a photo of a real person? If yes, output exactly {"blocked":"real_person"}. This applies to everyone, famous or not. Only clearly drawn, painted, anime, cartoon or stylised game characters are fine — if a person could be mistaken for a real one, it is blocked.
2. Does anyone in the image look under 19 — a child or teenager, a childlike face or body, a school uniform, a classroom or kids' setting? If yes, output exactly {"blocked":"minor"}.
3. If you are not sure about 1 or 2, treat it as blocked (choose the closest of the two).
Photos of places, rooms, food, objects, animals or scenery with no person in them are fine.`;

/** 서버 이중 검사: 읽은 결과에 실사 표현이 있으면 실제 사람 사진으로 본다 */
export const PHOTOREAL_LOOK = /photo[-\s]?realistic|photograph|\bphoto\b|realistic (?:3d|render|portrait|style|image)|hyper[-\s]?realistic|\bdslr\b|\bselfie\b|live[-\s]?action/i;

export function imageReaderMessages(image: string, locale?: string) {
  const lang = writerLanguage(locale);
  const system = `You look at a reference image a creator uploaded while designing an original fictional character for a character-chat app.

${IMAGE_READER_RULES}

If the image is allowed, output ONE JSON object and nothing else:
{"kind": "character" | "scene" | "object",
 "summary": "1-2 short sentences in ${lang}: what the picture shows and its mood, as a note the creator would tell a writer",
 "look": "only if kind is character: an English appearance description for an adult (19+) character — art style, hair colour and style, eyes, build, outfit, accessories; otherwise an empty string",
 "mood": "a few English words for the atmosphere"}
Never name or guess who a person is.`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: 'Here is the reference image.', images: [image] },
  ];
}
