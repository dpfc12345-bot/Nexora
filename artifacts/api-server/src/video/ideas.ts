import { VIDEO_DURATIONS, videoIdeaSchema, type VideoIdea } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import { MAX_IDEAS, POSSIBLE_MINOR, ideasWriterSystemPrompt } from '@nexora/prompt-rules';
import { promptBlockReason } from './prompts';
import { transcript, type SceneInput } from './scene';

/**
 * 대화 → 영상으로 만들 만한 장면 후보 몇 개 (사내 LLM).
 * 사용자가 하나를 고르면 그 설명(focus)과 길이로 장면 타임라인·프롬프트를 만든다.
 * 규칙 문구는 @nexora/prompt-rules (video/ideas-writer.ts).
 */

export type IdeasInput = Pick<SceneInput, 'character' | 'messages' | 'memory'> & { locale?: string };
export type IdeasResult = { ideas: VideoIdea[] } | { blocked: 'minor' | 'real_person' | 'no_scene' };

export function buildIdeasMessages(input: IdeasInput) {
  const system = ideasWriterSystemPrompt(input.character, input.locale);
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
      return !reason;
    })
    .slice(0, MAX_IDEAS);
  if (ideas.length) return { ideas };
  return { blocked: 'no_scene' };
}

export async function suggestIdeas(llm: LlmAdapter, input: IdeasInput, signal?: AbortSignal): Promise<IdeasResult> {
  if (input.messages.some((m) => m.role === 'user' && POSSIBLE_MINOR.test(m.content))) return { blocked: 'minor' };
  const result = await llm.chat({ messages: buildIdeasMessages(input), temperature: 0.6, maxOutputTokens: 1200 }, signal);
  return parseIdeas(result.content);
}
