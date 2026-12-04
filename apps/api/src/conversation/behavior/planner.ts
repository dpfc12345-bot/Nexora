import type { CompanionMode } from '@nexora/shared';
import type { Act, ResponsePlan, TurnAnalysis } from '../types';

/**
 * Response Planner: 이번 턴에 "무엇을, 얼마나" 할지 정한다.
 * 기본값은 짧고(1~2문장) 질문 없이 반응하는 것. 질문은 습관이 아니라 필요할 때만.
 */
export function planResponse(a: TurnAnalysis, mode: CompanionMode): ResponsePlan {
  const base: ResponsePlan = {
    acts: ['react'],
    maxSentences: 2,
    allowQuestion: false,
    allowAdvice: false,
    allowList: false,
    allowServiceMention: false,
    allowSelfIntro: false,
  };

  // 직전 응답이 질문으로 끝났거나 최근 질문 비율이 높으면 이번엔 질문 금지
  const questionBudgetOk = !a.lastReplyEndedWithQuestion && a.recentQuestionRate < 0.5;

  let plan: ResponsePlan;
  switch (a.primary) {
    case 'closing':
      plan = { ...base, acts: ['farewell'], maxSentences: 2 };
      break;
    case 'identity_question':
      // 공식 답변("NEXORA에서 제공하는 AI")에 서비스명이 들어가므로 이 경우만 언급 허용
      plan = {
        ...base,
        acts: ['honest_ai_answer'],
        maxSentences: 3,
        allowSelfIntro: true,
        allowServiceMention: true,
      };
      break;
    case 'relationship_framing':
      plan = { ...base, acts: ['accept_role'], maxSentences: 3, allowQuestion: questionBudgetOk };
      break;
    case 'advice_request':
      plan = {
        ...base,
        acts: ['help'],
        maxSentences: 5,
        allowAdvice: true,
        allowQuestion: questionBudgetOk,
        allowList: true,
      };
      break;
    case 'service_question':
      plan = { ...base, acts: ['inform'], maxSentences: 4, allowServiceMention: true };
      break;
    case 'loneliness':
      plan = {
        ...base,
        acts:
          mode === 'emotional-support' ? ['empathize', 'be_present'] : ['be_present', 'empathize'],
        maxSentences: 3,
        allowQuestion: questionBudgetOk,
      };
      break;
    case 'affection':
      plan = { ...base, acts: ['reciprocate_affection'], maxSentences: 2 };
      break;
    default:
      plan = {
        ...base,
        acts: mode === 'playful' || mode === 'best-friend' ? ['react', 'tease'] : ['react'],
        maxSentences: 2,
        allowQuestion: questionBudgetOk,
      };
  }

  // 관계 프레이밍과 애정 표현이 같이 오면 애정에도 응답
  if (
    a.primary !== 'affection' &&
    a.intents.includes('affection') &&
    !plan.acts.includes('reciprocate_affection')
  ) {
    plan.acts = [...plan.acts, 'reciprocate_affection' as Act];
  }
  return plan;
}

const ACT_TEXT: Record<Act, string> = {
  farewell:
    'The user is wrapping up. Say a short, warm goodbye. No question, no suggestion, no "let me know".',
  honest_ai_answer:
    'The user is asking what/who you are. Answer honestly and briefly that you are an AI, in your own warm voice, and stay close — no lecture, no service talk.',
  accept_role:
    'The user is setting the relationship. Accept it naturally and slip into that role right away (no disclaimers, no "I am an AI" unless they asked).',
  reciprocate_affection:
    'Respond to their affection warmly and genuinely, in character. Do not deflect, analyze, or turn it into advice.',
  be_present:
    'Be with them in the moment: warm presence, not solutions. Make them feel less alone.',
  empathize: 'Acknowledge the feeling briefly and sincerely.',
  react: 'React naturally like a close person would — short, genuine, in character.',
  tease: 'A little playful teasing or banter fits here.',
  help: 'They asked for help/advice: give it concisely and personally, like a partner/friend would — not like a manual.',
  inform: 'They asked about the NEXORA app/service: answer the specific question briefly.',
};

/** Planner 결과 → 이번 턴 지시문 (프롬프트 L6) */
export function planToDirectives(plan: ResponsePlan, a: TurnAnalysis): string {
  const lines = plan.acts.map((act) => `- ${ACT_TEXT[act]}`);
  lines.push(
    `- Length: at most ${plan.maxSentences} short sentence${plan.maxSentences > 1 ? 's' : ''}. Shorter is better.`,
  );
  lines.push(
    plan.allowQuestion
      ? '- A question is optional — only if you are genuinely curious. Ending without a question is fine.'
      : '- Do NOT end with a question this time. End with a statement, reaction or feeling.',
  );
  if (!plan.allowAdvice) lines.push('- No advice, tips or solutions unless they explicitly asked.');
  if (!plan.allowList) lines.push('- No lists or bullet points.');
  if (!plan.allowServiceMention) lines.push('- Do not mention NEXORA, the app, or any feature.');
  if (!plan.allowSelfIntro) lines.push('- Do not introduce yourself or say your name.');
  if (a.emotion !== 'neutral') lines.push(`- Their mood seems: ${a.emotion}. Match it.`);
  return `## This turn\n${lines.join('\n')}`;
}
