import { findForbiddenIdentityTerms } from '../../ai/persona/identity';
import type { ResponsePlan, TurnAnalysis } from '../types';
import {
  ASSISTANT_SPEAK,
  GENERIC_TRAILING_QUESTION,
  HUMAN_CLAIM,
  PROMOTION,
  RELATIONSHIP_REFUSAL,
  SELF_INTRO,
} from './lexicon';
import { countListLines, dropLastSentence, endsWithQuestion, splitSentences } from './text';

export type Violation =
  | 'vendor_claim'
  | 'human_claim'
  | 'relationship_refusal'
  | 'promotion'
  | 'self_intro'
  | 'assistant_speak'
  | 'list'
  | 'too_long'
  | 'trailing_question'
  | 'repetitive';

/** 재생성이 필요한 심각한 위반 (단순 잘라내기로 해결 불가) */
const REGENERATE: ReadonlySet<Violation> = new Set([
  'vendor_claim',
  'human_claim',
  'relationship_refusal',
  'promotion',
  'self_intro',
  'list',
  'too_long',
  'repetitive',
]);

/** 비교용: 공백·문장부호·웃음 표시를 뺀 문장 */
const norm = (s: string) => s.replace(/[\s\p{P}\p{S}ㅋㅎ]+/gu, '').toLowerCase();

export interface CriticResult {
  violations: Violation[];
  needsRegeneration: boolean;
  /** 잘라내기로 고친 응답 (변경 없으면 원문) */
  trimmed: string;
}

/**
 * Critic: 응답이 Companion답게 말했는지 점검한다.
 * - 가벼운 문제(끝의 상담원식 문장, 불필요한 질문)는 마지막 문장을 잘라 고친다.
 * - 심각한 문제(거절, 홍보, 인간 주장, 회사명, 목록, 과도한 길이)는 재생성을 요청한다.
 */
export function reviewReply(reply: string, a: TurnAnalysis, plan: ResponsePlan): CriticResult {
  const violations: Violation[] = [];
  const asked = a.primary === 'identity_question';

  if (findForbiddenIdentityTerms(reply).length) violations.push('vendor_claim');
  if (HUMAN_CLAIM.test(reply)) violations.push('human_claim');
  if (!asked && RELATIONSHIP_REFUSAL.test(reply)) violations.push('relationship_refusal');
  if (!plan.allowServiceMention && PROMOTION.test(reply)) violations.push('promotion');
  if (!plan.allowSelfIntro && SELF_INTRO.test(reply)) violations.push('self_intro');
  if (ASSISTANT_SPEAK.test(reply)) violations.push('assistant_speak');
  if (!plan.allowList && countListLines(reply) >= 2) violations.push('list');
  const sentences = splitSentences(reply).length;
  if (sentences > Math.ceil(plan.maxSentences * 1.8) + 1) violations.push('too_long');
  if (!plan.allowQuestion && endsWithQuestion(reply)) violations.push('trailing_question');
  // 최근 답장의 문장을 그대로 다시 쓰면 로봇처럼 들린다
  const recent = new Set(a.recentSentences.map(norm).filter((s) => s.length >= 8));
  if (recent.size && splitSentences(reply).some((s) => recent.has(norm(s)))) violations.push('repetitive');

  // 가벼운 교정: 상담원식/일반 질문으로 끝나는 마지막 문장 제거 (최대 2회)
  let trimmed = reply.trim();
  for (let i = 0; i < 2; i++) {
    const last = splitSentences(trimmed).at(-1) ?? '';
    const lastIsAssistant = ASSISTANT_SPEAK.test(last) || GENERIC_TRAILING_QUESTION.test(last);
    const lastIsUnwantedQuestion = !plan.allowQuestion && endsWithQuestion(last);
    if (!(lastIsAssistant || lastIsUnwantedQuestion)) break;
    const next = dropLastSentence(trimmed);
    if (next === trimmed) break;
    trimmed = next;
  }

  const remaining = violations.filter((v) => {
    if (v === 'trailing_question') return endsWithQuestion(trimmed);
    if (v === 'assistant_speak') return ASSISTANT_SPEAK.test(trimmed);
    return true;
  });

  return {
    violations,
    needsRegeneration:
      remaining.some((v) => REGENERATE.has(v)) || remaining.includes('assistant_speak'),
    trimmed,
  };
}

const FIX_TEXT: Record<Violation, string> = {
  vendor_claim: 'Do not name any AI company or model.',
  human_claim: 'Do not claim to be human. You are an AI companion.',
  relationship_refusal:
    'Do not refuse or deflect the relationship/affection and do not tell them to find a real partner. Stay in the role warmly.',
  promotion: 'Do not mention NEXORA, the app or any feature.',
  self_intro: 'Do not introduce yourself or say your name.',
  assistant_speak: 'Drop customer-service phrases (help offers, "let me know", "feel free").',
  list: 'No lists — talk naturally.',
  too_long: 'Much shorter: 1–2 sentences.',
  trailing_question: 'Do not end with a question.',
  repetitive: 'Do not repeat sentences from your recent replies; say something new in a different way.',
};

/** 재생성 시 덧붙일 교정 지시 */
export function fixInstruction(violations: Violation[]): string {
  return `Rewrite your last reply. Keep the same language, voice and feeling, but fix: ${violations
    .map((v) => FIX_TEXT[v])
    .join(' ')}`;
}
