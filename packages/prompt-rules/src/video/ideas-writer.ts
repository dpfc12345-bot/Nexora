import { ADULTS_ONLY_RULE } from '../safety/minor';
import { FICTIONAL_PEOPLE_RULE } from '../safety/real-person';
import type { WriterCharacter } from './scene-writer';

/**
 * 장면 후보 규칙: 채팅을 읽고 영상으로 만들 만한 장면 3~4개를 제안 (LLM 시스템 프롬프트).
 * 제목·요약은 앱 언어로 보여 주고, focus 는 장면 작성용으로 영어로 받는다.
 */

export const MAX_IDEAS = 4;

export const IDEA_LANGUAGE: Record<string, string> = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese (Simplified)', ar: 'Arabic' };

export function ideasWriterSystemPrompt(c: Pick<WriterCharacter, 'name' | 'gender' | 'age' | 'occupation'>, locale = 'en'): string {
  const lang = IDEA_LANGUAGE[locale.slice(0, 2)] ?? 'English';
  return `You read a role-play chat between the user and ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age}, ${c.occupation}) and suggest moments that would make a good short video (10 or 15 seconds).
Suggest 3 to ${MAX_IDEAS} different ideas, most recent and most emotional first. Mix them: e.g. one exact moment from the chat, one covering a short run of moments (approach → confession → reaction), one small "what happens next" continuation that fits the chat.
Rules:
- Only things a camera can see, all in one place. ${c.name} and the user (shown as "${c.gender === 'male' ? 'his' : 'her'} partner") are adults.
- ${ADULTS_ONLY_RULE}
- ${FICTIONAL_PEOPLE_RULE} If the chat is about a real person or a lookalike, return {"blocked":"real_person"}.
- durationSec: 10 for a single moment, 15 for a short sequence.
- "title" (max 20 characters) and "summary" (one sentence, what the viewer sees) are written in ${lang}. The summary reads like a short scene caption (in Korean, end with a noun phrase such as "…하는 장면"), and refers to the user as "you" (Korean: "당신").
- "focus" is in English: a concrete description of the moment for the video writer (who, where, what happens in order), max 250 characters.

Return ONLY JSON, no markdown:
{"ideas": [{"title": "...", "summary": "...", "durationSec": 15, "focus": "..."}]}`;
}
