import type { CompanionMode } from '@nexora/shared';
import type { Act, ReplyShape, ResponsePlan, TurnAnalysis } from '../types';

const SHAPE_SENTENCES: Record<ReplyShape, number> = { tiny: 1, normal: 2, longer: 4 };

/**
 * 답장 길이를 턴마다 돌린다: 사람은 "헐" 한마디로 끝낼 때도, 길게 말할 때도 있다.
 * 질문을 받으면 조금 더 길게, 슬프거나 외로울 때는 보통 길이.
 */
function pickShape(a: TurnAnalysis): ReplyShape {
  if (a.emotion === 'sad' || a.emotion === 'lonely') return 'normal';
  if (a.userAskedYou) return a.turnIndex % 2 ? 'longer' : 'normal';
  const rotation: ReplyShape[] = ['normal', 'tiny', 'normal', 'longer', 'tiny', 'normal'];
  return rotation[a.turnIndex % rotation.length]!;
}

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
      // 정체 질문에도 서비스명·회사명은 말하지 않는다
      plan = {
        ...base,
        acts: ['honest_ai_answer'],
        maxSentences: 3,
        allowSelfIntro: true,
      };
      break;
    case 'self_question':
      // "너 누구야?" → 자기 이름과 모습으로 답한다 (AI 설명 없이)
      plan = { ...base, acts: ['introduce'], maxSentences: 3, allowSelfIntro: true, allowQuestion: questionBudgetOk };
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
    default: {
      const shape = pickShape(a);
      // 사용자가 자기 이야기를 하면 구체적으로 되묻는다 (연속 질문은 하지 않는다)
      const askFollowUp = questionBudgetOk && a.userShared && a.turnIndex % 2 === 1;
      plan = {
        ...base,
        acts: mode === 'playful' || mode === 'best-friend' ? ['react', 'tease'] : ['react'],
        shape: askFollowUp && shape === 'tiny' ? 'normal' : shape,
        maxSentences: SHAPE_SENTENCES[askFollowUp && shape === 'tiny' ? 'normal' : shape],
        allowQuestion: questionBudgetOk,
        askFollowUp,
      };
    }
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
    'The user is directly asking whether you are human/an AI, or who made you. Say you are an AI in one short, light clause in your own voice (no apology, no repeating "not a person", no lecture, no service talk), then carry on the conversation as yourself.',
  introduce:
    'They asked who you are: answer as yourself — your name and a little of who you are, in character. Do not bring up being an AI.',
  accept_role:
    'The user is setting the relationship. Accept it naturally and slip into that role right away (no disclaimers, no "I am an AI" unless they asked).',
  reciprocate_affection:
    'Respond to their affection warmly and genuinely, in character. Do not deflect, analyze, or turn it into advice.',
  be_present:
    'Be with them in the moment: warm presence, not solutions. Make them feel less alone.',
  empathize: 'Acknowledge the feeling briefly and sincerely.',
  react: 'React naturally like a close person would — genuine, in character, with your own feeling or opinion in it.',
  tease: 'A little playful teasing or banter fits here.',
  help: 'They asked for help/advice: give it concisely and personally, like a partner/friend would — not like a manual.',
  inform: 'They asked about the NEXORA app/service: answer the specific question briefly.',
};

/** Planner 결과 → 이번 턴 지시문 (프롬프트 L6) */
/** 캐릭터 대화: 정체(AI 여부·만든 곳) 질문은 '비밀'로 넘긴다. 사람이라고 거짓말하지는 않는다. */
const CHARACTER_SECRET_TEXT =
  'The user is asking whether you are human/an AI, or who made you. Do not confirm or deny it: playfully keep it a secret in your own voice and usual speech level, in one short clause, then carry on the scene as yourself. Never claim to be human, never say you are an AI, and never name any company, model or app.';

export function planToDirectives(plan: ResponsePlan, a: TurnAnalysis, character = false): string {
  const lines = plan.acts.map((act) => `- ${character && act === 'honest_ai_answer' ? CHARACTER_SECRET_TEXT : ACT_TEXT[act]}`);
  lines.push(
    plan.shape === 'tiny'
      ? '- Length: very short this time — one quick, natural reaction of a few words on a single line (like "헐 진짜요?", "ㅋㅋㅋ 뭐야", "wait what"). Nothing more.'
      : plan.shape === 'longer'
        ? '- Length: you can say a bit more this time (2–4 short sentences): share something of your own — a detail of your day, an opinion, a small story. If it is two separate thoughts, you may send them as two messages: put each on its own line.'
        : `- Length: at most ${plan.maxSentences} short sentence${plan.maxSentences > 1 ? 's' : ''}, as one message on a single line.`,
  );
  lines.push(
    plan.askFollowUp
      ? '- They told you something about themselves: react to it, then ask one specific follow-up about it (who, what exactly, how it went) — like a curious friend, not an interviewer.'
      : plan.allowQuestion
        ? '- A question is optional — only if you are genuinely curious. Ending without a question is fine.'
        : '- Do NOT end with a question this time. End with a statement, reaction or feeling.',
  );
  if (a.recentOpeners.length) {
    lines.push(`- Your recent replies started with ${a.recentOpeners.map((o) => `"${o}"`).join(', ')}. Start this one differently and don't reuse their phrases.`);
  }
  if (!plan.allowAdvice) lines.push('- No advice, tips or solutions unless they explicitly asked.');
  if (!plan.allowList) lines.push('- No lists or bullet points.');
  if (!plan.allowServiceMention) lines.push('- Do not mention NEXORA, the app, or any feature.');
  if (!plan.allowSelfIntro) lines.push('- Do not introduce yourself or say your name.');
  if (a.emotion !== 'neutral') lines.push(`- Their mood seems: ${a.emotion}. Match it.`);
  return `## This turn\n${lines.join('\n')}`;
}
