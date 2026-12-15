import { readRealPersonAnswer, realPersonCheckMessages } from '@nexora/prompt-rules';
import type { LlmAdapter } from '../ai/types';

/**
 * 실존 인물 검사 (사내 LLM). 생성 직전 최종 프롬프트를 본다 — 사용자가 고친 프롬프트도 여기서 걸린다.
 * 규칙 문구는 @nexora/prompt-rules (safety/real-person.ts).
 */
export type RealPersonVerdict = 'fictional' | 'real_person';

export const buildRealPersonMessages = realPersonCheckMessages;

/** 판단이 애매하면 예외를 던진다 (만들지 않고 다시 시도하게 한다) */
export async function checkRealPerson(llm: LlmAdapter, prompt: string, fictionalNames: string[], signal?: AbortSignal): Promise<RealPersonVerdict> {
  const result = await llm.chat({ messages: realPersonCheckMessages(prompt, fictionalNames), temperature: 0, maxOutputTokens: 5 }, signal);
  const verdict = readRealPersonAnswer(result.content);
  if (!verdict) throw new Error('Unclear real-person check answer');
  return verdict;
}
