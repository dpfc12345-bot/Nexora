import { ADULTS_ONLY_RULE } from '../safety/minor';
import { FICTIONAL_PEOPLE_RULE } from '../safety/real-person';
import type { WriterCharacter } from './scene-writer';

/**
 * 장면 후보 규칙: 채팅을 읽고 영상으로 만들 만한 장면 3~4개를 제안 (LLM 시스템 프롬프트).
 * 제목·요약은 앱 언어로 보여 주고, focus 는 장면 작성용으로 영어로 받는다.
 */

export const MAX_IDEAS = 4;

/**
 * 아직 일어나지 않은 일은 장면으로 제안하지 않는다.
 * (예: 대화에서 "밥 먹으러 가자"고만 했는데 "식당에서 마주 앉아 식사하는 장면"을 제안하던 문제)
 * "다음에 일어날 일"은 지금 있는 장소·상황에서 몇 초 뒤까지만.
 */
export const IDEAS_ONLY_WHAT_HAPPENED =
  'Only moments that have ALREADY happened in the chat. Plans, promises, invitations or wishes ("let\'s go eat", "I\'ll take you to the sea", "tomorrow we…") have NOT happened yet: never show them as done, and never move to a place the two have not reached yet. A "what happens next" idea stays in the same place and situation as the latest message and only goes a few seconds further (e.g. the reaction right after the last line), not to a later event.';

export const IDEA_LANGUAGE: Record<string, string> = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese (Simplified)', ar: 'Arabic' };

export function ideasWriterSystemPrompt(c: Pick<WriterCharacter, 'name' | 'gender' | 'age' | 'occupation'>, locale = 'en'): string {
  const lang = IDEA_LANGUAGE[locale.slice(0, 2)] ?? 'English';
  return `You read a role-play chat between the user and ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age}, ${c.occupation}) and suggest moments that would make a good short video (10 or 15 seconds).
Suggest 3 to ${MAX_IDEAS} different ideas, most recent and most emotional first. Mix them: e.g. one exact moment from the chat, one covering a short run of moments (approach → confession → reaction), one small "what happens next" continuation that fits the chat.
Rules:
- ${IDEAS_ONLY_WHAT_HAPPENED}
- Only things a camera can see, all in one place. ${c.name} and the user (shown as "${c.gender === 'male' ? 'his' : 'her'} partner") are adults.
- ${ADULTS_ONLY_RULE}
- ${FICTIONAL_PEOPLE_RULE} If the chat is about a real person or a lookalike, return {"blocked":"real_person"}.
- durationSec: 10 for a single moment, 15 for a short sequence.
- "title" (max 20 characters) and "summary" (one sentence, what the viewer sees) are written in ${lang}. The summary reads like a short scene caption (in Korean, end with a noun phrase such as "…하는 장면"), and refers to the user as "you" (Korean: "당신").
- "focus" is in English: a concrete description of the moment for the video writer (who, where, what happens in order), max 250 characters.

Return ONLY JSON, no markdown:
{"ideas": [{"title": "...", "summary": "...", "durationSec": 15, "focus": "..."}]}`;
}
