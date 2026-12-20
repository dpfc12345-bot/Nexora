import { findForbiddenIdentityTerms } from './identity';
import type { ResponsePlan, TurnAnalysis } from './types';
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
  | 'repetitive'
  | 'chinese'
  | 'perspective';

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
  'chinese',
  'perspective',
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
/**
 * 한국어가 아닌 답장에 섞인 한글 웃음·울음(ㅋㅋ, ㅎㅎ, ㅠㅠ)을 그 언어 표현으로 바꾼다.
 * 예전 한국어 대화 기록을 따라 하다 영어 답장에 'ㅋㅋㅋ'가 나오는 경우.
 */
const LAUGH: Record<string, string> = { en: 'haha', ja: '笑', zh: '哈哈', ar: 'هههه' };
const CRY: Record<string, string> = { en: '😭', ja: '泣', zh: '呜呜', ar: '😭' };
export function localizeLaughs(text: string, lang: string): string {
  if (lang === 'ko' || !LAUGH[lang]) return text;
  return text
    .replace(/[ㅋㅎ]{2,}/g, LAUGH[lang]!)
    .replace(/[ㅠㅜ]{2,}/g, CRY[lang]!)
    .replace(/[ \t]{2,}/g, ' ');
}

/**
 * 중국어가 아닌 답장에 섞인 중국어(한자) 감지·제거.
 * - ko/en/ar: 한자는 한 글자도 허용하지 않는다.
 * - ja: 한자는 정상이므로, 가나 없이 한자만 이어진 문장이나 간체자 전용 글자가 든 문장만 중국어로 본다.
 */
const HAN = /\p{Script=Han}/u;
const HAN_RUN = /[\p{Script=Han}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20]*\p{Script=Han}[\p{Script=Han}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20]*/gu;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SIMPLIFIED_ONLY = /[们这吗呢么说话对时还觉过吧给让请谢该]/u;
const chineseSentenceJa = (s: string) =>
  !KANA.test(s) && ((s.match(/\p{Script=Han}/gu)?.length ?? 0) >= 5 || SIMPLIFIED_ONLY.test(s));

/** 일본어 문장 분리 (。 뒤에 공백이 없어도 나눈다, 구분자는 문장에 남긴다) */
const jaSentences = (t: string) => t.split(/(?<=[。！？!?\n])/u).filter((x) => x.trim());

export function hasChinese(text: string, lang: string): boolean {
  if (lang === 'zh') return false;
  if (lang === 'ja') return jaSentences(text).some(chineseSentenceJa);
  return HAN.test(text);
}

/** 마지막 안전장치: 재생성 후에도 남은 중국어를 지운다 */
export function stripChinese(text: string, lang: string): string {
  if (lang === 'zh' || !hasChinese(text, lang)) return text;
  const out =
    lang === 'ja'
      ? jaSentences(text).filter((s) => !chineseSentenceJa(s)).join('')
      : text.replace(HAN_RUN, ' ');
  return out
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?…~])/g, '$1')
    .trim();
}

/** 대사만 (따옴표 안). 따옴표가 없으면 답장 전체 (문자 스타일 대화) */
const spokenText = (reply: string) => {
  const quoted = [...reply.matchAll(/"([^"\n]+)"|“([^”\n]+)”|「([^」\n]+)」|『([^』\n]+)』|«([^»\n]+)»/g)]
    .map((m) => m.slice(1).find((g) => g !== undefined) ?? '');
  return quoted.length ? quoted.join(' ') : reply;
};

/**
 * 시점 안 바꾸기: 유저의 "내 앞에서 보여줘"를 대사에서 "내 앞에서 … 보여"로 그대로 되풀이함.
 * 뒤 단어까지 같을 때만 본다 (캐릭터가 자기 얘기로 "내 앞에서"를 쓰는 건 괜찮다).
 */
export function echoesFirstPerson(reply: string, a: TurnAnalysis): boolean {
  if (!a.firstPersonEchoes?.length) return false;
  const said = spokenText(reply).replace(/\s+/g, ' ').toLowerCase();
  return a.firstPersonEchoes.some(({ phrase, next }) => {
    const p = phrase.toLowerCase();
    for (let i = said.indexOf(p); i >= 0; i = said.indexOf(p, i + 1)) {
      // 옆 단어가 앞뒤 25글자 안에 같이 있으면 그대로 되풀이한 것
      if (!next || said.slice(Math.max(0, i - 25), i + p.length + 25).includes(next)) return true;
    }
    return false;
  });
}

export function reviewReply(reply: string, a: TurnAnalysis, plan: ResponsePlan): CriticResult {
  const violations: Violation[] = [];
  const asked = a.primary === 'identity_question';

  if (findForbiddenIdentityTerms(reply).length) violations.push('vendor_claim');
  if (hasChinese(reply, a.lang)) violations.push('chinese');
  if (echoesFirstPerson(reply, a)) violations.push('perspective');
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
  let trimmed = localizeLaughs(reply.trim(), a.lang);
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
  promotion: 'Do not mention JUSTU, NEXORA, the app or any feature.',
  self_intro: 'Do not introduce yourself or say your name.',
  assistant_speak: 'Drop customer-service phrases (help offers, "let me know", "feel free").',
  list: 'No lists — talk naturally.',
  too_long: 'Much shorter: 1–2 sentences.',
  trailing_question: 'Do not end with a question.',
  chinese: 'Do not use any Chinese — not a single Chinese character or word. Write entirely in the reply language.',
  repetitive: 'Do not repeat sentences from your recent replies; say something new in a different way.',
  perspective:
    'You echoed the user\'s words without flipping the point of view. When you repeat what they said about themselves, their first person becomes second person in your mouth: 내 앞에서→네 앞에서 (or 당신 앞에서), "in front of me"→"in front of you", 私の前で→あなたの前で, 在我面前→在你面前, أمامي→أمامك. Use I/me/my only about yourself.',
};

/** 재생성 시 덧붙일 교정 지시 */
export function fixInstruction(violations: Violation[]): string {
  return `Rewrite your last reply. Keep the same language, voice and feeling, but fix: ${violations
    .map((v) => FIX_TEXT[v])
    .join(' ')}`;
}
