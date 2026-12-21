import { writerLanguage } from './writer';

/**
 * 세계관 제작 도우미 (사내 LLM): 아이디어 한두 문장 → 세계관 설정집 전체.
 * 사용자가 이미 쓴 칸(keep)은 그대로 두고 빈 칸만 채운다. 출력은 JSON 하나.
 * 서버가 스키마·길이로 다시 자르고, 미성년·실존 인물 검사를 한 번 더 한다 (api-server `worlds/writer.ts`).
 *
 * 절대 빼지 않는 규칙: 미성년 등장 금지({"blocked":"minor"}), 실존 인물 금지({"blocked":"real_person"}).
 * 막는 문제: 세계관 칸이 비어 있거나 "무협 세계" 한 줄뿐이라 대화가 평범하고 매번 비슷하게 흘러감.
 */
export const WORLD_WRITER_SAFETY = `- Everyone who appears in this world is an adult (19 or older). Never build a world around children, minors, middle or high school students. A school or academy setting is fine only if it is clearly for adults (a university, a military academy, a training guild for adults). If the idea needs minors, output exactly {"blocked":"minor"} and nothing else.
- The world is fictional. Do not use real, identifiable people (celebrities, idols, politicians, streamers) as members of it. If the idea asks for one, output exactly {"blocked":"real_person"} and nothing else. Real places as inspiration (a city like Seoul) are fine.`;

/** 설정집 항목 설명 (길이 제한은 서버 스키마와 같다) */
export const WORLD_FIELDS = `Fields (all text in the writing language; keep each within its limit; no line breaks except in history, powers, society, premise, place):
- name (2–30): the world's name — evocative, not generic
- genre (≤30): e.g. wuxia, dark fantasy, cyberpunk, office romance, post-apocalypse
- tagline (≤80): one catchy line for the market card
- tone (≤80): the mood in a few words (e.g. "cold, lonely, a little hopeful")
- era (≤120): when — a fictional age, a century, a near future
- place (≤300): the overall setting, so it can be pictured (landscape, climate, what you see and hear)
- places: 3–6 key locations {"name" (≤30), "about" (≤200): what it looks like and what happens there}
- history (≤800): 2–4 past events that still shape the present (wars, disasters, founding myths, a fallen dynasty)
- powers (≤600): how power works — magic, martial arts, cyberware, money or status — who can use it, how it is learned, and what it costs. If the world has no special powers, describe what gives people power instead.
- society (≤600): daily life — classes, money, food, jobs, how people address each other, customs and taboos
- groups: 3–6 nations, clans, companies or schools {"name" (≤30), "about" (≤160): what they want and who they are against}
- terms: 6–12 glossary entries {"word" (≤30), "meaning" (≤200)} for words unique to this world (ranks, places, titles, slang, items)
- premise (≤600): what is happening right now — the situation a newcomer steps into
- hooks: 3–5 story seeds (≤160 each): concrete events that can happen during a chat (a stranger arrives with a letter, the market burns …)
- rules: 3–6 laws of this world that always hold (≤120 each), e.g. "There is no gunpowder", "Mages go blind if they overuse magic"
- avoid: 2–5 things that must never appear (≤80 each), e.g. "smartphones", "modern slang"
- narration (≤300): how replies should be written in this world — point of view, what to describe first, the speech style of dialogue`;

export interface WorldWriterInput {
  idea: string;
  locale?: string;
  /** 사용자가 이미 쓴 칸. 그대로 두고 맞춰서 나머지를 채운다 */
  keep?: Record<string, unknown>;
  /** 이번에 쓸 칸만 (사내 LLM 한 번의 응답 시간 제한 때문에 두 번에 나눠 쓴다: WORLD_DRAFT_PARTS) */
  only?: readonly string[];
}

/**
 * 초안을 두 번에 나눠 쓴다. 1차 = 세계의 뼈대, 2차 = 1차 결과를 '이미 쓴 칸'으로 받아 그 위에 세력·용어·이야기·규칙.
 * 막는 문제: 설정집 전체를 한 번에 쓰면 사내 LLM 응답 시간 제한(30초)을 넘겨 초안이 실패함.
 */
export const WORLD_DRAFT_PARTS = [
  ['name', 'genre', 'tagline', 'tone', 'era', 'place', 'places', 'history', 'powers', 'society'],
  ['groups', 'terms', 'premise', 'hooks', 'rules', 'avoid', 'narration'],
] as const;

export function worldWriterMessages(input: WorldWriterInput) {
  const lang = writerLanguage(input.locale);
  const system = `You are a world-builder for an interactive story and character-chat app. From the creator's idea, write a complete, original setting bible that makes chats in this world vivid and different from any other world.

${WORLD_WRITER_SAFETY}

Writing language: ${lang}.
- Be concrete and specific: names, sounds, smells, prices, ranks — not vague words like "mysterious" or "powerful".
- Everything must fit together: the history explains the groups, the powers explain the rules, the terms are words used in the other fields.
- Leave room for a chat character and the user to live in it: the premise and hooks should give them something to do.
- If the creator already wrote some fields (Keep), use them as the truth and build the rest around them. Do not output those fields.
- Output ONE JSON object with the fields below and nothing else — no markdown, no comments. hooks, rules and avoid are arrays of plain strings (e.g. "rules": ["…", "…"]), not objects.

${WORLD_FIELDS}`;
  const keep = input.keep && Object.keys(input.keep).length ? `\nKeep (already written by the creator): ${JSON.stringify(input.keep)}` : '';
  const only = input.only?.length ? `\nThis time output ONLY these fields: ${input.only.join(', ')}.` : '';
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: `Idea: ${input.idea}${keep}${only}` },
  ];
}
