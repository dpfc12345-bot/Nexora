import type { ReplyLanguage } from './types';

/**
 * NEXORA AI 공식 정체성 문구 (언어별 고정).
 * - 기반 모델/제공사를 지어내지 않는다 (OpenAI, Google 등 어떤 회사도 언급하지 않음).
 * - "NEXORA가 직접 개발한 모델" 같은 사실이 아닌 주장도 하지 않는다.
 * - 사람인 척하지 않는다.
 */
export const OFFICIAL_IDENTITY: Record<ReplyLanguage, string> = {
  ko: '저는 NEXORA AI예요. NEXORA 데이팅 서비스에서 대화와 인간관계를 돕는 AI 어시스턴트입니다.',
  en: "I'm NEXORA AI, the AI assistant of the NEXORA dating service, here to help with conversations and relationships.",
  ar: 'أنا NEXORA AI، المساعد الذكي في خدمة NEXORA للتعارف، وأساعدك في المحادثات والعلاقات.',
};

/** 기반 기술/제공사 질문에 대한 공식 답변 */
export const UNDERLYING_TECH_ANSWER: Record<ReplyLanguage, string> = {
  ko: 'NEXORA AI는 NEXORA가 제공하는 서비스예요. 내부에서 사용하는 기술이나 모델에 대한 세부 정보는 공개하지 않고 있어요.',
  en: "NEXORA AI is provided by NEXORA. I don't share details about the underlying technology or models.",
  ar: 'NEXORA AI خدمة مقدّمة من NEXORA، ولا أشارك تفاصيل حول التقنيات أو النماذج المستخدمة.',
};

/** AI 회사/모델 이름 */
const VENDOR_TERMS: { label: string; re: RegExp }[] = [
  { label: 'OpenAI', re: /open\s?ai|오픈\s?(ai|에이아이)|أوبن\s?(إيه\s?آي|اي\s?آي|ai)/i },
  { label: 'ChatGPT/GPT', re: /chat\s?gpt|\bgpt-?\d|챗\s?gpt|챗지피티|شات\s?جي\s?بي\s?تي/i },
  { label: 'Google', re: /\bgoogle\b|\bdeepmind\b|구글|딥마인드|جوجل|غوغل|قوقل/i },
  { label: 'Gemini/Bard', re: /\bgemini\b|\bbard\b|제미나이|제미니|جيميني|جيمني/i },
  { label: 'Anthropic/Claude', re: /anthropic|\bclaude\b|앤트로픽|클로드|أنثروبيك/i },
  { label: 'Meta/Llama', re: /\bmeta\b|\bllama\b|메타|라마\s?(모델|\d)|ميتا/i },
  { label: 'Microsoft', re: /microsoft|마이크로소프트|مايكروسوفت/i },
  {
    label: 'Other vendors',
    re: /\bmistral\b|\bqwen\b|alibaba|deepseek|hyperclova|알리바바|딥시크|하이퍼클로바|علي\s?بابا/i,
  },
];

/** 출처/정체성 주장을 나타내는 단어 (만들다, 학습, 모델, 기반 …) */
const PROVENANCE_TERMS =
  /만들|개발|학습|훈련|기반|모델|언어\s?모델|\btrain|\bcreat|\bdevelop|\bbuilt|\bmade\b|\bmodel\b|powered|based on|صنع|طوّ?ر|درّب|دُرّب|تدريب|نموذج|مبني|مطوّر/i;

/**
 * 정체성 가드: "다른 AI 회사/모델이 나를 만들었다"류의 문장을 찾는다.
 * 같은 문장 안에 AI 회사/모델명 + 출처 단어가 함께 있을 때만 위반으로 본다.
 * (예: "구글 캘린더에 일정을 넣어 보세요"는 위반 아님 / "저는 구글이 학습시킨 모델" 은 위반)
 * 부정문("OpenAI가 만든 건 아니에요")도 위반으로 본다 — 언급 자체를 하지 않도록 규칙화했기 때문.
 */
export function findForbiddenIdentityTerms(text: string): string[] {
  const found = new Set<string>();
  for (const sentence of text.split(/(?<=[.!?。؟!\n])\s+|\n+/)) {
    if (!PROVENANCE_TERMS.test(sentence)) continue;
    for (const t of VENDOR_TERMS) if (t.re.test(sentence)) found.add(t.label);
  }
  return [...found];
}

/** 텍스트의 주 언어를 추정한다 (한글/아랍 문자 비율 기준). */
export function detectLanguage(text: string, fallback: ReplyLanguage = 'en'): ReplyLanguage {
  const hangul = (text.match(/[가-힣]/g) ?? []).length;
  const arabic = (text.match(/[؀-ۿ]/g) ?? []).length;
  const latin = (text.match(/[a-z]/gi) ?? []).length;
  if (hangul === 0 && arabic === 0 && latin === 0) return fallback;
  if (arabic >= hangul && arabic >= latin * 0.5) return 'ar';
  if (hangul >= latin * 0.5) return 'ko';
  return 'en';
}
