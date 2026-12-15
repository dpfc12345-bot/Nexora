import { VIDEO_DURATIONS, videoIdeaSchema, type VideoIdea } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import { POSSIBLE_MINOR } from '../conversation/behavior/lexicon';
import { promptBlockReason } from './prompts';
import { transcript, type SceneInput } from './scene';

/**
 * 대화 → 영상으로 만들 만한 장면 후보 몇 개 (사내 LLM).
 * 사용자가 하나를 고르면 그 설명(focus)과 길이로 장면 타임라인·프롬프트를 만든다.
 * 제목·요약은 대화 언어로 보여 주고, focus 는 장면 정리용으로 영어로 받는다.
 */

export type IdeasInput = Pick<SceneInput, 'character' | 'messages' | 'memory'> & { locale?: string };
export type IdeasResult = { ideas: VideoIdea[] } | { blocked: 'minor' | 'real_person' | 'no_scene' };

const LANGUAGE: Record<string, string> = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Chinese (Simplified)', ar: 'Arabic' };
const MAX_IDEAS = 4;

export function buildIdeasMessages(input: IdeasInput) {
  const c = input.character;
  const lang = LANGUAGE[(input.locale ?? 'en').slice(0, 2)] ?? 'English';
  const system = `You read a role-play chat between the user and ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age}, ${c.occupation}) and suggest moments that would make a good short video (10 or 15 seconds).
Suggest 3 to ${MAX_IDEAS} different ideas, most recent and most emotional first. Mix them: e.g. one exact moment from the chat, one covering a short run of moments (approach → confession → reaction), one small "what happens next" continuation that fits the chat.
Rules:
- Only things a camera can see, all in one place. ${c.name} and the user (shown as "${c.gender === 'male' ? 'his' : 'her'} partner") are adults.
- If the chat suggests anyone is under 18, return {"blocked":"minor"}.
- Everyone in the video is fictional. Never name, depict or make anyone look like a real person (celebrities, idols, actors, athletes, politicians, streamers, or anyone the chat presents as a real person). Extra people (passers-by, staff, friends) are generic and unnamed, described only by role and clothing. If the chat is about a real person or a lookalike, return {"blocked":"real_person"}.
- durationSec: 10 for a single moment, 15 for a short sequence.
- "title" (max 20 characters) and "summary" (one sentence, what the viewer sees) are written in ${lang}. The summary reads like a short scene caption (in Korean, end with a noun phrase such as "…하는 장면"), and refers to the user as "you" (Korean: "당신").
- "focus" is in English: a concrete description of the moment for the video writer (who, where, what happens in order), max 250 characters.

Return ONLY JSON, no markdown:
{"ideas": [{"title": "...", "summary": "...", "durationSec": 15, "focus": "..."}]}`;
  const user = `${input.memory ? `Earlier in the chat (summary): ${input.memory}\n\n` : ''}Chat (oldest first):\n${transcript(input)}`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: user },
  ];
}

export function parseIdeas(raw: string): IdeasResult {
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  if (!json) return { blocked: 'no_scene' };
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return { blocked: 'no_scene' };
  }
  if (data && 'blocked' in data) return { blocked: data.blocked === 'minor' ? 'minor' : data.blocked === 'real_person' ? 'real_person' : 'no_scene' };
  const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : v);
  const durations = VIDEO_DURATIONS as readonly number[];
   const ideas = (Array.isArray(data?.ideas) ? data.ideas : [])
    .map((x) => {
      const d = (x ?? {}) as Record<string, unknown>;
      const dur = Number(d.durationSec);
      return videoIdeaSchema.safeParse({
        title: clip(d.title, 80), summary: clip(d.summary, 240), focus: clip(d.focus, 300),
        durationSec: durations.includes(dur) && dur >= 10 ? dur : 10,
      });
    })
    .filter((r) => r.success)
    .map((r) => r.data)
    .filter((idea) => {
      const reason = promptBlockReason(`${idea.title} ${idea.summary} ${idea.focus}`);
      if (reason === 'minor') return false;
            return !reason;
    })
    .slice(0, MAX_IDEAS);
  if (ideas.length) return { ideas };
  return { blocked:   'no_scene' };
}

export async function suggestIdeas(llm: LlmAdapter, input: IdeasInput, signal?: AbortSignal): Promise<IdeasResult> {
  if (input.messages.some((m) => m.role === 'user' && POSSIBLE_MINOR.test(m.content))) return { blocked: 'minor' };
  const result = await llm.chat({ messages: buildIdeasMessages(input), temperature: 0.6, maxOutputTokens: 1200 }, signal);
  return parseIdeas(result.content);
}
