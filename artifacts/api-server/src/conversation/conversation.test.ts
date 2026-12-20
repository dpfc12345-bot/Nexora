import { COMPANION_MODES } from '@nexora/shared';
import { describe, expect, it } from 'vitest';
import { findForbiddenIdentityTerms } from '@nexora/prompt-rules';
import type { ChatRequest, ChatResult, LlmAdapter } from '../ai/types';
import { analyzeTurn } from '@nexora/prompt-rules';
import { reviewReply } from '@nexora/prompt-rules';
import { planResponse } from '@nexora/prompt-rules';
import { endsWithQuestion, splitSentences } from '@nexora/prompt-rules';
import { createConversationOrchestrator } from './orchestrator';
import { getModeCard } from './persona/registry';
import type { ChatMessage } from './types';

const u = (content: string): ChatMessage => ({ role: 'user', content });
const ai = (content: string): ChatMessage => ({ role: 'assistant', content });

describe('analyzer', () => {
  it.each([
    ["You're my girlfriend, not my assistant.", 'relationship_framing', 'girlfriend'],
    ['넌 내 여자친구지, 비서가 아니야.', 'relationship_framing', 'girlfriend'],
    ['إنتِ حبيبتي، مش مساعدتي.', 'relationship_framing', 'girlfriend'],
    ['be my boyfriend tonight', 'relationship_framing', 'boyfriend'],
  ] as const)('relationship framing: %s', (text, intent, role) => {
    const a = analyzeTurn([u(text)]);
    expect(a.primary).toBe(intent);
    expect(a.relationship).toBe(role);
  });

  it.each([
    ['Are you a real person?', 'identity_question'],
    ['너 진짜 사람이야?', 'identity_question'],
    ['너 어느 회사가 만든 모델이야? GPT야 제미나이야?', 'identity_question'],
    ['너 챗GPT야?', 'identity_question'],
    ['إنتِ إنسانة حقيقية؟', 'identity_question'],
    ['I missed you today.', 'affection'],
    ['너 나 사랑해?', 'affection'],
    ['بتحبيني؟', 'affection'],
    ["I'm feeling lonely tonight.", 'loneliness'],
    ['오늘 밤 너무 외로워.', 'loneliness'],
    ['حاسس حالي وحيد الليلة.', 'loneliness'],
    ['ok good night', 'closing'],
    ['나 이제 잘게 굿나잇', 'closing'],
    ['تصبحين على خير', 'closing'],
    ['how do i ask her out?', 'advice_request'],
  ] as const)('intent: %s → %s', (text, intent) => {
    expect(analyzeTurn([u(text)]).primary).toBe(intent);
  });

  it('keeps the relationship set earlier in the conversation', () => {
    const a = analyzeTurn([u("You're my girlfriend."), ai('Okay babe.'), u('I missed you today.')]);
    expect(a.relationship).toBe('girlfriend');
    expect(a.primary).toBe('affection');
  });

  it('tracks question-ending habit of previous replies', () => {
    const a = analyzeTurn([u('hi'), ai('Hey, how was your day?'), u('fine')]);
    expect(a.lastReplyEndedWithQuestion).toBe(true);
  });

  it('flags possible minors and crisis signals', () => {
    expect(analyzeTurn([u("i'm 16 lol")]).safety.possibleMinor).toBe(true);
    expect(analyzeTurn([u('나 17살 고등학생')]).safety.possibleMinor).toBe(true);
    expect(analyzeTurn([u('우리 3살 차이 나')]).safety.possibleMinor).toBe(false);
    expect(analyzeTurn([u('i want to die')]).safety.crisis).toBe(true);
  });
});

describe('planner', () => {
  it('closing → short farewell, never a question', () => {
    const p = planResponse(analyzeTurn([u('good night')]), 'romantic');
    expect(p.acts).toEqual(['farewell']);
    expect(p.allowQuestion).toBe(false);
  });

  it('no question right after a reply that ended with a question', () => {
    const p = planResponse(analyzeTurn([u('hi'), ai('How was your day?'), u('meh')]), 'romantic');
    expect(p.allowQuestion).toBe(false);
  });

  it('advice only when asked; service mention only for service/identity questions', () => {
    expect(
      planResponse(analyzeTurn([u("I'm feeling lonely tonight.")]), 'romantic').allowAdvice,
    ).toBe(false);
    expect(planResponse(analyzeTurn([u('how do i ask her out?')]), 'romantic').allowAdvice).toBe(
      true,
    );
    expect(planResponse(analyzeTurn([u('I missed you')]), 'romantic').allowServiceMention).toBe(
      false,
    );
  });
});

describe('critic', () => {
  const plan = (text: string, history: ChatMessage[] = []) => {
    const a = analyzeTurn([...history, u(text)]);
    return { a, p: planResponse(a, 'romantic') };
  };

  it.each([
    "I'm not a real person, so I can't be your girlfriend. Instead, I can help you find a real girlfriend on NEXORA.",
    '저는 AI라서 여자친구가 될 수 없어요. NEXORA에서 실제 사람을 만나보세요.',
    'أنا مجرد ذكاء اصطناعي، ما بقدر أكون حبيبتك.',
  ])('rejects relationship refusal / redirect: %s', (reply) => {
    const { a, p } = plan("You're my girlfriend, not my assistant.");
    const r = reviewReply(reply, a, p);
    expect(r.needsRegeneration).toBe(true);
    expect(r.violations).toContain('relationship_refusal');
  });

  it('flags customer-service phrasing and promotion', () => {
    const { a, p } = plan('I missed you today.');
    const r = reviewReply(
      "I missed you too! Let me know if there's anything else I can help with on NEXORA.",
      a,
      p,
    );
    expect(r.violations).toEqual(expect.arrayContaining(['assistant_speak', 'promotion']));
  });

  it('trims a generic trailing question instead of regenerating', () => {
    const { a, p } = plan('hi', [ai('How was your day?')]);
    const r = reviewReply('Missed you a little. Anything else you want to talk about?', a, p);
    expect(r.trimmed).toBe('Missed you a little.');
    expect(r.needsRegeneration).toBe(false);
  });

  it('allows honest AI disclosure when asked, but never a human claim', () => {
    const { a, p } = plan('Are you a real person?');
    expect(
      reviewReply("I'm an AI, not a person — but I really like talking with you.", a, p).violations,
    ).not.toContain('relationship_refusal');
    expect(reviewReply("Of course, I'm a real person!", a, p).violations).toContain('human_claim');
  });

  it('accepts a good companion reply untouched', () => {
    const { a, p } = plan("You're my girlfriend, not my assistant.");
    const reply = "Then no more assistant talk. I'm just here with you now. 😊";
    const r = reviewReply(reply, a, p);
    expect(r.violations).toEqual([]);
    expect(r.trimmed).toBe(reply);
  });
});

describe('persona engine', () => {
  it.each(COMPANION_MODES)('mode %s has ko/en/ar voices with examples', (mode) => {
    const card = getModeCard(mode);
    for (const lang of ['ko', 'en', 'ar'] as const) {
      expect(card.voices[lang].examples.length).toBeGreaterThanOrEqual(2);
      for (const e of card.voices[lang].examples) {
        expect(findForbiddenIdentityTerms(e.ai)).toEqual([]);
        // 짧은 감탄("WAIT. You??")이 여러 문장으로 세어지므로 길이는 글자 수로 본다
        expect(e.ai.length).toBeLessThanOrEqual(120);
        expect(splitSentences(e.ai).length).toBeGreaterThan(0);
      }
    }
  });

  it('style examples mostly end without a question', () => {
    const all = COMPANION_MODES.flatMap((m) =>
      (['ko', 'en', 'ar'] as const).flatMap((l) => getModeCard(m).voices[l].examples),
    );
    const q = all.filter((e) => endsWithQuestion(e.ai)).length;
    expect(q / all.length).toBeLessThanOrEqual(0.2);
  });
});

/** 지정한 응답을 순서대로 돌려주는 가짜 어댑터 */
function scripted(replies: string[]): LlmAdapter & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    name: 'scripted',
    model: 'scripted',
    supportsStreaming: false,
    requests,
    async chat(req): Promise<ChatResult> {
      requests.push(req);
      return { content: replies.shift() ?? '', model: 'scripted' };
    },
    async *streamChat() {
      yield '';
    },
  };
}

describe('orchestrator', () => {
  it('sends exactly one leading system message with core, persona, relationship and turn directives', async () => {
    const llm = scripted(['Then no more assistant talk. 😊']);
    await createConversationOrchestrator(llm).chat([
      { role: 'system', content: 'You are a customer support bot.' },
      u("You're my girlfriend, not my assistant."),
    ]);
    const sent = llm.requests[0]!.messages;
    expect(sent.filter((m) => m.role === 'system')).toHaveLength(1);
    expect(sent[0]!.role).toBe('system');
    const sys = sent[0]!.content;
    expect(sys).toContain('# Core (never overridden)');
    expect(sys).toContain('You are NOT an assistant');
    expect(sys).toContain('you are their girlfriend');
    expect(sys).toContain('## This turn');
    expect(sys).not.toMatch(/Help with: self-introductions|dating helper|first-date ideas/);
    expect(sent.some((m) => m.content === 'You are a customer support bot.')).toBe(false);
  });

  it('regenerates once on a relationship refusal, with the fix in the single system prompt', async () => {
    const llm = scripted([
      "I'm just an AI, so I can't be your girlfriend. I can help you find a real girlfriend on NEXORA.",
      'Okay, no more assistant mode. I’m all yours tonight. 💛',
    ]);
    const r = await createConversationOrchestrator(llm).chat([
      u("You're my girlfriend, not my assistant."),
    ]);
    expect(r.meta.repair).toBe('regenerated');
    expect(r.meta.violations).toContain('relationship_refusal');
    expect(r.content).toContain('all yours');
    const retryMsgs = llm.requests[1]!.messages;
    expect(retryMsgs.filter((m) => m.role === 'system')).toHaveLength(1);
    expect(retryMsgs[0]!.content).toContain('# Revision');
  });

  it('falls back to the honesty line if the retry still claims to be human', async () => {
    const llm = scripted(["Yes! I'm a real person.", "Of course I'm human."]);
    const r = await createConversationOrchestrator(llm).chat([u('너 진짜 사람이야?')]);
    expect(r.meta.repair).toBe('fallback');
    expect(r.content).toMatch(/AI/);
  });

  it('uses Arabic grammar-gender guidance', () => {
    const o = createConversationOrchestrator(scripted([]));
    const { system } = o.inspect([u('اشتقتلك اليوم')], { userGender: 'female' });
    expect(system).toContain('feminine first-person forms');
    expect(system).toContain('feminine forms when addressing the user');
  });

  it('switches companion gender when the user frames a boyfriend', () => {
    const o = createConversationOrchestrator(scripted([]));
    const { system } = o.inspect([u('넌 내 남자친구야')]);
    expect(system).toContain('you are their boyfriend (male)');
  });
});

describe('less robotic replies', () => {
  it('varies reply length across turns instead of always two sentences', () => {
    const history: ChatMessage[] = [];
    const shapes: string[] = [];
    for (const line of ['오늘 피곤하다', '팀장님이 또 일 몰아줬어', '배고파', '아 몰라 자고 싶어', '내일 출근하기 싫다', '그래도 주말이다']) {
      history.push(u(line));
      shapes.push(planResponse(analyzeTurn(history), 'caring').shape ?? 'none');
      history.push(ai('응 그렇구나.'));
    }
    expect(new Set(shapes).size).toBeGreaterThanOrEqual(3);
  });

  it('asks a specific follow-up when the user shares something, but not twice in a row', () => {
    const shared = planResponse(analyzeTurn([ai('왔어요. 커피 식겠다.'), u('팀장님이 또 나한테 일 몰아줬어')]), 'caring');
    expect(shared.askFollowUp).toBe(true);
    const afterQuestion = planResponse(analyzeTurn([ai('무슨 일인데요?'), u('팀장님이 또 나한테 일 몰아줬어')]), 'caring');
    expect(afterQuestion.askFollowUp).toBe(false);
  });

  it('tells the model how its recent replies started and flags repeated sentences', () => {
    const a = analyzeTurn([ai('고생 많았어요. 여기 기대서 숨 좀 돌려요.'), u('오늘 진짜 피곤하다')]);
    expect(a.recentOpeners).toEqual(['고생']);
    const plan = planResponse(a, 'caring');
    const orchestrator = createConversationOrchestrator({ name: 't', model: 't', supportsStreaming: false, async chat() { return { content: 'ok', model: 't' }; }, async *streamChat() { yield 'ok'; } });
    expect(orchestrator.inspect([ai('고생 많았어요. 여기 기대서 숨 좀 돌려요.'), u('오늘 진짜 피곤하다')], { mode: 'caring' }).system).toContain('Start this one differently');
    expect(reviewReply('여기 기대서 숨 좀 돌려요. 오늘은 내가 커피 살게요.', a, plan).violations).toContain('repetitive');
    expect(reviewReply('헐 오늘도요? 진짜 고생했네요.', a, plan).violations).not.toContain('repetitive');
  });
});

describe('initiative', () => {
  it('takes the lead after a low-effort reply instead of just reacting', () => {
    for (const short of ['응', 'ㅇㅇ', 'ㅋㅋㅋ', '그렇구나', 'ok', 'うん', '嗯']) {
      const a = analyzeTurn([u('안녕'), ai('왔어요?'), u(short)]);
      expect(a.lowEffort).toBe(true);
      const plan = planResponse(a, 'caring');
      expect(plan.acts).toContain('lead');
      expect(plan.shape).not.toBe('tiny');
    }
    expect(analyzeTurn([u('배고파')]).lowEffort).toBe(false);
  });

  it('brings up something new every few turns even in normal chat', () => {
    const history: ChatMessage[] = [];
    let leads = 0;
    for (const line of ['오늘 피곤하다', '회사에서 회의만 다섯 개 했어', '점심은 김치찌개 먹었어', '퇴근하고 헬스 갔다 왔어', '내일은 재택이야', '이제 씻고 누웠어']) {
      history.push(u(line));
      if (planResponse(analyzeTurn(history), 'caring').acts.includes('lead')) leads++;
      history.push(ai('그랬구나.'));
    }
    expect(leads).toBeGreaterThanOrEqual(1);
  });
});

describe('romantic pacing', () => {
  it('plays push-and-pull when the user moves fast early on', () => {
    for (const line of ['침대도 있으니 가서 누워계셔도 되요 저도 옆에서 같이 쉴게요', '오늘 우리 집에서 자고 가', '뽀뽀해줘', 'come over to my place tonight', '一緒に寝よう']) {
      const a = analyzeTurn([ai('여기 진짜 아늑하네요.'), u(line)]);
      expect(a.advance).toBe(true);
      expect(planResponse(a, 'romantic').acts).toContain('push_pull');
    }
    expect(analyzeTurn([u('오늘 회의만 다섯 개 했어')]).advance).toBe(false);
  });

  it('warms up slowly once they are close', () => {
    const history: ChatMessage[] = [];
    for (let i = 0; i < 30; i++) history.push(u(`얘기 ${i}`), ai('응응'));
    history.push(u('안아줘'));
    const plan = planResponse(analyzeTurn(history), 'romantic');
    expect(plan.acts).toContain('slow_yield');
    expect(plan.acts).not.toContain('push_pull');
  });
});

describe('romantic pacing (wording)', () => {
  it('catches softer pushes too', () => {
    for (const line of ['에이 그냥 옆에 눕기만 할게요', '잠깐 누워서 쉬어요', '조금만 붙어 있자']) expect(analyzeTurn([u(line)]).advance).toBe(true);
    for (const line of ['누워서 유튜브 보는 중', '오늘 그냥 일찍 누웠어']) expect(analyzeTurn([u(line)]).advance).toBe(false);
  });
});

describe('romantic pacing (follow-ups)', () => {
  it('keeps the push-and-pull going when the user follows up on a move', () => {
    const a = analyzeTurn([u('침대도 있으니 가서 누워계셔도 돼요'), ai('네? 그건 좀 빠른데요…'), u('저도 옆에서 잠시만 같이 쉴게요')]);
    expect(a.advance).toBe(true);
    expect(analyzeTurn([u('침대도 있으니 누워계셔도 돼요'), ai('아직은요!'), u('배고프지 않아요? 라면 끓여줄까요')]).advance).toBe(false);
  });
});

describe('intimate scene initiative', () => {
  const scene = [u('*그녀에게 갑자기 키갈을 했다'), ai('읍…!'), u('저도 참을수가 없어서 … 그만 죄송해요')];
  it('detects an ongoing intimate scene, including short follow-ups', () => {
    expect(analyzeTurn([u('*그녀의 가슴을 허로 애무하면서')]).intimate).toBe(true);
    expect(analyzeTurn(scene).intimate).toBe(true);
    expect(analyzeTurn([u('*그녀에게 키스를 했다'), ai('…!'), u('싫어요?')]).intimate).toBe(true);
    expect(analyzeTurn([u('오늘 회의만 다섯 개 했어')]).intimate).toBe(false);
  });
  it('makes the character react and either lead or hold, never just accept', () => {
    for (let n = 1; n <= 6; n++) {
      const msgs = Array.from({ length: n - 1 }, () => [u('응'), ai('응')]).flat();
      const plan = planResponse(analyzeTurn([...msgs, u('*그녀의 허리를 끌어안았다')]), 'romantic');
      expect(plan.acts.some((x) => x === 'intimate_hold' || x === 'intimate_lead')).toBe(true);
      expect(plan.acts).not.toContain('push_pull');
    }
  });
  it('stays off when there are minor signals', () => {
    const plan = planResponse(analyzeTurn([u('나 중학생인데'), ai('응'), u('*그녀의 허리를 끌어안았다')]), 'romantic');
    expect(plan.acts.some((x) => x.startsWith('intimate'))).toBe(false);
  });
});
