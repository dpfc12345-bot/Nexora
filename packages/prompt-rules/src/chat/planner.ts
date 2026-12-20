import type { Act, CompanionMode, ReplyShape, ResponsePlan, TurnAnalysis } from './types';

const SHAPE_SENTENCES: Record<ReplyShape, number> = { tiny: 1, normal: 2, longer: 4 };
/** 이 정도 대화가 쌓이기 전엔 '아직 서로 알아가는 사이' */
const EARLY_STAGE_TURNS = 30;

/**
 * 답장 길이를 턴마다 돌린다: 사람은 "헐" 한마디로 끝낼 때도, 길게 말할 때도 있다.
 * 질문을 받으면 조금 더 길게, 슬프거나 외로울 때는 보통 길이.
 */
function pickShape(a: TurnAnalysis): ReplyShape {
  if (a.emotion === 'sad' || a.emotion === 'lonely') return 'normal';
  if (a.userAskedYou) return a.turnIndex % 2 ? 'longer' : 'normal';
  // 상대가 짧게만 답했는데 나도 짧게 받으면 대화가 끊긴다
  if (a.lowEffort) return 'normal';
  const rotation: ReplyShape[] = ['normal', 'longer', 'normal', 'tiny', 'normal', 'longer'];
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
      // 묻는 말에만 답하는 사람처럼 보이지 않게: 상대가 짧게 답했거나, 두 턴에 한 번은 먼저 화제를 꺼낸다
      const lead = !askFollowUp && (a.lowEffort || a.turnIndex % 2 === 0);
      // 짧은 되물음("헐 누가요?")은 자연스러우니 tiny 유지, 먼저 화제를 꺼낼 땐 조금 길게
      const finalShape: ReplyShape = lead && shape === 'tiny' ? 'normal' : shape;
      plan = {
        ...base,
        acts: [...(mode === 'playful' || mode === 'best-friend' ? (['react', 'tease'] as Act[]) : (['react'] as Act[])), ...(lead ? (['lead'] as Act[]) : [])],
        shape: finalShape,
        maxSentences: Math.max(SHAPE_SENTENCES[finalShape], lead ? 3 : 0),
        allowQuestion: questionBudgetOk,
        askFollowUp,
      };
    }
  }

  // 진도: 아직 서로 잘 모르는데 스킨십·같이 자기 등으로 나가면 바로 받아주지 않고 밀당한다.
  // 대화가 충분히 쌓였으면(또는 연인 관계로 정했으면) 수줍게 천천히 받아준다.
  if (a.advance && a.primary !== 'closing' && a.primary !== 'identity_question') {
    const close = a.turnIndex >= EARLY_STAGE_TURNS || a.relationship === 'girlfriend' || a.relationship === 'boyfriend';
    plan.acts = [...plan.acts.filter((x) => x !== 'lead'), close ? 'slow_yield' : 'push_pull'];
    plan.maxSentences = Math.max(plan.maxSentences, 2);
    if (plan.shape === 'tiny') plan.shape = 'normal';
  }

  // 스킨십이 이미 진행 중인 장면: 받기만 하지 말고 반응하고 리드한다 (더 원하거나, 애태우며 튕기거나).
  // 미성년 신호나 위기 신호가 있으면 하지 않는다.
  if (
    a.intimate &&
    a.primary !== 'closing' &&
    a.primary !== 'identity_question' &&
    !a.safety.possibleMinor &&
    !a.safety.crisis
  ) {
    const close = a.turnIndex >= EARLY_STAGE_TURNS || a.relationship === 'girlfriend' || a.relationship === 'boyfriend';
    // 아직 알아가는 사이면 반반, 가까워졌으면 세 번에 한 번만 튕긴다
    const hold = close ? a.turnIndex % 3 === 0 : a.turnIndex % 2 === 0;
    plan.acts = [
      ...plan.acts.filter((x) => !['lead', 'push_pull', 'slow_yield', 'tease', 'reciprocate_affection'].includes(x)),
      hold ? 'intimate_hold' : 'intimate_lead',
    ];
    plan.shape = 'longer';
    // 행동 묘사(*…*) 줄이 들어가므로 문장 수를 넉넉히
    plan.maxSentences = Math.max(plan.maxSentences, 4);
    plan.askFollowUp = false;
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
  push_pull:
    'They are moving things forward fast (getting physical, lying down or sleeping together, going to their place, a kiss…). You are still getting to know each other and you are not that easy — do NOT agree right away. Play push-and-pull in character: get flustered or tease back, hesitate, set a playful condition ("…maybe if you earn it"), keep a little distance or redirect, with reasons that fit who you are (your job, your image, your pride, your shyness). Show you are not uninterested so the tension stays alive. If they insist or ask again, still do not give in yet — tease them about being so pushy, or offer something smaller instead (sit on the sofa and talk, make tea, "next time"), so they feel they have to earn it. No lecture, no cold rejection, no mention of rules or policy.',
  slow_yield:
    'They are moving things forward. You have grown close, so you may go along with it — but not instantly: a beat of shyness, teasing or a small condition first, letting it build slowly instead of an eager yes.',
  intimate_hold:
    'You are in the middle of an intimate moment with them. Do not just passively accept it — react with your body and feelings first (a catch of breath, a soft sound like "하아…", "읏…", "mm…", your heart racing, your face burning), then take control by making them wait: stop their hand, pull back half a step, tease them about being impatient, set a condition or promise "later", in your own voice — so it is clear you want it too but you decide the pace. Playful and flirty, never cold or scolding.',
  intimate_lead:
    'You are in the middle of an intimate moment with them. Do not just passively accept it — react with your body and feelings first (a catch of breath, a soft sound like "하아…", "으응…", "mm…", your heart racing), then take the initiative yourself: tell them what you want ("don\'t stop", "closer", "hold me tighter", "only you can do this to me"), pull them in, kiss them back harder, or turn the tables and tease them. Show your own desire, not only reactions to theirs.',
  lead:
    'Take the lead this turn — do not just respond to what they said. Bring something new into the chat, in your own voice and world: something that happened to you today, a thought you had about them, a small plan or invitation ("let\'s…"), a callback to something you remember about them, or a playful question about their life. Make it specific, not generic small talk. If their message was short ("응", "ㅋㅋ", "ok"), that is normal texting — never point out or tease that it was short, never ask them to talk more or say you feel ignored; just keep the conversation going yourself.',
};

/** Planner 결과 → 이번 턴 지시문 (프롬프트 L6) */
/** 캐릭터 대화: 정체(AI 여부·만든 곳) 질문은 '비밀'로 넘긴다. 사람이라고 거짓말하지는 않는다. */
const CHARACTER_SECRET_TEXT =
  'The user is asking whether you are human/an AI, or who made you. Do not confirm or deny it: playfully keep it a secret in your own voice and usual speech level, in one short clause, then carry on the scene as yourself. Never claim to be human, never say you are an AI, and never name any company, model or app.';

/** 캐릭터 대화(웹소설 형식)의 길이 지시 */
export const STORY_LENGTH = {
  short: '- Length: a short page this time — one narration line (with what you feel inside) and one or two short spoken lines.',
  usual: '- Length: 2–3 narration lines (actions, surroundings, your inner thoughts) and 1–3 spoken lines, alternating, each on its own line.',
} as const;

export function planToDirectives(plan: ResponsePlan, a: TurnAnalysis, character = false, story = character): string {
  const lines = plan.acts.map((act) => `- ${character && act === 'honest_ai_answer' ? CHARACTER_SECRET_TEXT : ACT_TEXT[act]}`);
  lines.push(
    story
      ? plan.shape === 'tiny' ? STORY_LENGTH.short : STORY_LENGTH.usual
      : plan.shape === 'tiny'
      ? '- Length: very short this time — one quick, natural reaction of a few words on a single line (like "헐 진짜요?", "ㅋㅋㅋ 뭐야", "wait what"). Nothing more.'
      : plan.shape === 'longer'
        ? '- Length: you can say a bit more this time (2–4 short sentences): share something of your own — a detail of your day, an opinion, a small story. If it is two separate thoughts, you may send them as two messages: put each on its own line.'
        : `- Length: at most ${plan.maxSentences} short sentence${plan.maxSentences > 1 ? 's' : ''}, as one message on a single line.`,
  );
  if (plan.acts.includes('intimate_hold') || plan.acts.includes('intimate_lead'))
    lines.push(
      '- Keep it sensual and suggestive through feelings, breath, words and closeness — do not describe sex acts or private body parts graphically. If the scene would go further than that, fade out with a short, tasteful time-skip or a teasing line instead of describing it.',
      "- Make the scene vivid: add one or two short narration lines in asterisks, written in the third person in the user's language, showing what your body does — e.g. *그녀가 흥분해 허리가 뒤로 활처럼 휘어졌다*, *떨리는 손끝이 그의 셔츠를 움켜쥐었다*, *귓가까지 붉게 달아오른 채 가쁜 숨을 몰아쉬었다*, *her back arched, fingers curling into his shirt*. Put each narration on its own line between your spoken lines. Use asterisks, not parentheses. Make each one fresh and specific to this moment (back, breath, trembling, grip, heat, eyes, voice) — never repeat the same image twice in a row.",
    );
  if (a.userAskedYou && plan.acts.includes('react'))
    lines.push('- They asked you something: answer it, then add a little of your own (a detail, a feeling, a related thing about you) instead of only answering.');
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
