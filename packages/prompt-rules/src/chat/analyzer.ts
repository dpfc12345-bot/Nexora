import { detectLanguage } from './identity';
import type { ChatMessage, Emotion, Intent, Lang, RelationshipRole, TurnAnalysis } from './types';
import {
  ADVANCE,
  ADVICE_REQUEST,
  AFFECTION,
  CLOSING,
  CRISIS,
  IDENTITY_QUESTION,
  INTIMATE,
  LONELINESS,
  POSSIBLE_MINOR,
  RELATIONSHIP_ASSIGNMENT,
  RELATIONSHIP_FRAMING,
  SELF_QUESTION,
  SERVICE_QUESTION,
} from './lexicon';
import { endsWithQuestion, splitSentences } from './text';

/** 의도 우선순위 (앞일수록 우선) */
const PRIORITY: Intent[] = [
  'closing',
  'identity_question',
  'self_question',
  'relationship_framing',
  'advice_request',
  'service_question',
  'loneliness',
  'affection',
  'smalltalk',
];

function detectRelationship(text: string): RelationshipRole | undefined {
  if (!RELATIONSHIP_ASSIGNMENT.test(text)) return undefined;
  for (const [re, role] of RELATIONSHIP_FRAMING) if (re.test(text)) return role;
  return undefined;
}

/**
 * Turn Analyzer (규칙 기반).
 * 마지막 사용자 메시지로 이번 턴의 의도/감정/언어를, 대화 내역 전체로 관계 설정과
 * AI의 질문 습관(최근 질문 종료 비율)을 판단한다.
 * DB가 없는 1단계에서는 관계 상태를 대화 내역에서 매번 복원한다.
 */
export function analyzeTurn(messages: ChatMessage[], appLocale: Lang = 'en'): TurnAnalysis {
  const userMessages = messages.filter((m) => m.role === 'user');
  const last = userMessages.at(-1)?.content ?? '';
  const lang = detectLanguage(last, appLocale);

  const intents: Intent[] = [];
  const thisTurnRelationship = detectRelationship(last);
  if (CLOSING.test(last) && last.length < 80) intents.push('closing');
  if (IDENTITY_QUESTION.test(last)) intents.push('identity_question');
  if (SELF_QUESTION.test(last)) intents.push('self_question');
  if (thisTurnRelationship) intents.push('relationship_framing');
  if (ADVICE_REQUEST.test(last)) intents.push('advice_request');
  if (SERVICE_QUESTION.test(last)) intents.push('service_question');
  if (LONELINESS.test(last)) intents.push('loneliness');
  if (AFFECTION.test(last)) intents.push('affection');
  if (intents.length === 0) intents.push('smalltalk');
  const primary = PRIORITY.find((p) => intents.includes(p)) ?? 'smalltalk';

  // 관계: 가장 최근에 설정된 것 (예전 메시지에서 정했어도 유지)
  let relationship: RelationshipRole | undefined;
  for (const m of userMessages) relationship = detectRelationship(m.content) ?? relationship;

  const emotion: Emotion = LONELINESS.test(last)
    ? /(슬퍼|우울|울고|sad|depressed|cry|حزين|حزينة)/i.test(last)
      ? 'sad'
      : 'lonely'
    : AFFECTION.test(last)
      ? 'affectionate'
      : /(ㅋㅋ|ㅎㅎ|haha|lol|😂|😊|😍|هههه)/i.test(last)
        ? 'happy'
        : 'neutral';

  const aiReplies = messages.filter((m) => m.role === 'assistant').slice(-3);
  const questionEndings = aiReplies.filter((m) => endsWithQuestion(m.content)).length;
  const userAskedYou = endsWithQuestion(last);
  const substance = last.replace(/[\s\p{P}\p{S}ㅋㅎㅠㅜ]+/gu, '');

  return {
    lang,
    primary,
    intents,
    emotion,
    relationship,
    recentQuestionRate: aiReplies.length ? questionEndings / aiReplies.length : 0,
    lastReplyEndedWithQuestion: aiReplies.length
      ? endsWithQuestion(aiReplies.at(-1)!.content)
      : false,
    turnIndex: userMessages.length,
    userShared: !userAskedYou && substance.length >= 6,
    userAskedYou,
    // 직전 메시지가 진도 얘기였으면 "옆에서 잠깐만 같이 쉴게요" 같은 이어지는 말도 같은 흐름으로 본다
    advance:
      ADVANCE.test(last) ||
      (ADVANCE.test(userMessages.at(-2)?.content ?? '') && /(같이|옆|붙어|잠깐|잠시|그냥|조금만|에이|together|next to|just|一緒|ちょっと|一起|就)/i.test(last)),
    // 스킨십이 이미 진행 중인 장면 (직전에 시작됐고 이번 말이 짧게 이어지는 경우 포함)
    intimate:
      INTIMATE.test(last) ||
      (INTIMATE.test(userMessages.at(-2)?.content ?? '') && last.length <= 40 && !CLOSING.test(last)),
    lowEffort:
      !userAskedYou &&
      (substance.length <= 2 ||
        /^(응+|어+|ㅇㅇ|ㅇㅋ|ㄱㄱ|그래|그냥|그렇구나|그치|맞아|오+|아하|헐|ok|okay|yeah|yep|yes|lol|hmm+|cool|nice|نعم|اوكي|تمام|うん|そっか|なるほど|嗯+|哦+|好的?)$/i.test(substance)),
    recentOpeners: aiReplies.map((m) => openerOf(m.content)).filter(Boolean),
    recentSentences: aiReplies.flatMap((m) => splitSentences(m.content)),
    firstPersonEchoes: firstPersonEchoes(last),
    safety: {
      possibleMinor: userMessages.some((m) => POSSIBLE_MINOR.test(m.content)),
      crisis: CRISIS.test(last),
    },
  };
}

/** 답장의 첫 마디 (따옴표·말줄임 제외, 최대 8글자) */
/** 유저의 1인칭 표현 (되받을 때 '너/네'로 바꿔야 하는 말) */
const FIRST_PERSON = /(내\s*(?:앞|옆|뒤)에서|내\s*(?:앞|옆|뒤)에|나한테|나에게|내\s*(?:거|것|방|집))\s*([가-힣]{2,})?/g;

/** "내 앞에서 보여줘" → [{ phrase: '내 앞에서', next: '보여' }] (뒤 단어는 앞 두 글자만, 어미가 바뀌어도 잡히게) */
export function firstPersonEchoes(text: string): { phrase: string; next: string }[] {
  return [...text.matchAll(FIRST_PERSON)]
    .filter((m) => m[2])
    .map((m) => ({ phrase: m[1]!.replace(/\s+/g, ' '), next: m[2]!.slice(0, 2) }));
}

export function openerOf(text: string): string {
  // 웹소설 형식의 "[이름] :" 은 매번 같으니 빼고 본다
  const t = text.trim().replace(/^\[[^\]\n]{1,30}\]\s*[:：]\s*/u, '').replace(/^[\s"'“”‘’(*….~-]+/u, '');
  const word = t.split(/[\s,.!?…~]/u)[0] ?? '';
  return word.slice(0, 8);
}
