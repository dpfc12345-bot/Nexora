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
/**
 * 유저의 1인칭 표현 (되받을 때 '너/네', you, あなた, 你, -ك 로 바꿔야 하는 말). 앱이 지원하는 ko/en/ja/zh/ar.
 * near: 같이 되풀이됐는지 볼 옆 단어. 'after' = 바로 뒤 글자, 'word' = 뒤 단어(없으면 앞 단어),
 *       'none' = 표현만 (아랍어는 동사 활용이 커서 옆 단어로 비교가 안 된다. 그래서 흔한 لي·معي 는 빼고 위치·소유 표현만).
 */
const FIRST_PERSON: { re: RegExp; near: 'after' | 'word' | 'none'; stem: number }[] = [
  // ko: 내 앞에서 / 나한테 / 내 거 …
  { re: /내\s*(?:앞|옆|뒤)에서|내\s*(?:앞|옆|뒤)에|나한테|나에게|내\s*(?:거|것|방|집)/g, near: 'after', stem: 2 },
  // ja: 私の前で / 俺に / 僕の部屋 …
  { re: /(?:私|俺|僕|あたし)(?:の(?:前|隣|後ろ)で|の(?:前|隣)に|に|の(?:部屋|家|もの))/g, near: 'after', stem: 2 },
  // zh: 在我面前 / 给我 / 我的房间 …
  { re: /在我(?:面前|旁边|身边|后面)|给我|对我|我的(?:房间|家|东西)/g, near: 'after', stem: 2 },
  // en: in front of me / next to me / to me / my room …
  { re: /\b(?:in front of me|next to me|beside me|behind me|to me|for me|with me|my (?:room|place|house|desk|bed|stuff|things?))\b/gi, near: 'word', stem: 4 },
  // ar: أمامي / بجانبي / غرفتي …
  { re: /(?:أمامي|قدامي|بجانبي|جنبي|خلفي|ورائي|غرفتي|بيتي)(?=\s|$|[؟?!.،])/g, near: 'none', stem: 0 },
];

const WORD = /[\p{L}\p{M}]{2,}/gu;

/**
 * "내 앞에서 보여줘" → [{ phrase: '내 앞에서', next: '보여' }], "show it in front of me" → [{ phrase: 'in front of me', next: 'show' }].
 * 옆 단어는 앞 몇 글자만 (어미·활용이 바뀌어도 잡히게).
 */
export function firstPersonEchoes(text: string): { phrase: string; next: string }[] {
  const out: { phrase: string; next: string }[] = [];
  for (const { re, near, stem } of FIRST_PERSON) {
    for (const m of text.matchAll(re)) {
      const phrase = m[0].trim().replace(/\s+/g, ' ');
      const end = m.index! + m[0].length;
      if (near === 'none') {
        out.push({ phrase, next: '' });
        continue;
      }
      let word: string | undefined;
      if (near === 'after') {
        word = text.slice(end).match(/^\s*([\p{L}\p{M}]{2,})/u)?.[1];
      } else {
        const sentenceAfter = text.slice(end).split(/[.!?؟。！？\n]/u)[0] ?? '';
        word = sentenceAfter.match(WORD)?.[0] ?? text.slice(0, m.index).match(WORD)?.at(-1);
      }
      if (word) out.push({ phrase, next: word.slice(0, stem).toLowerCase() });
    }
  }
  return out;
}

export function openerOf(text: string): string {
  // 웹소설 형식의 "[이름] :" 은 매번 같으니 빼고 본다
  const t = text.trim().replace(/^\[[^\]\n]{1,30}\]\s*[:：]\s*/u, '').replace(/^[\s"'“”‘’(*….~-]+/u, '');
  const word = t.split(/[\s,.!?…~]/u)[0] ?? '';
  return word.slice(0, 8);
}
