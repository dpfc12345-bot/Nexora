import type { LlmAdapter } from '../ai/types';

/**
 * 실존 인물 검사 (사내 LLM). 생성 직전 최종 프롬프트를 본다 — 사용자가 고친 프롬프트도 여기서 걸린다.
 * 유명인·공인·실제 사람(이름이 나오거나 닮게 해 달라는 것)이 나오면 만들지 않는다.
 * 우리 캐릭터 이름은 허용 목록으로 넘긴다 (우연히 실존 인물과 이름이 같아도 가상 캐릭터).
 */
export type RealPersonVerdict = 'fictional' | 'real_person';

export function buildRealPersonMessages(prompt: string, fictionalNames: string[]) {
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

/** 판단이 애매하면 예외를 던진다 (만들지 않고 다시 시도하게 한다) */
export async function checkRealPerson(llm: LlmAdapter, prompt: string, fictionalNames: string[], signal?: AbortSignal): Promise<RealPersonVerdict> {
  const result = await llm.chat({ messages: buildRealPersonMessages(prompt, fictionalNames), temperature: 0, maxOutputTokens: 5 }, signal);
  const answer = result.content.trim().toUpperCase();
  if (/^FICTIONAL\b/.test(answer)) return 'fictional';
  if (/^REAL\b/.test(answer)) return 'real_person';
  throw new Error('Unclear real-person check answer');
}
