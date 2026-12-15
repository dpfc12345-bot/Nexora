export type ReplyLanguage = 'ko' | 'en' | 'ar' | 'ja' | 'zh';

/**
 * AI Companion 정체성 투명성 문구.
 * - 묻지 않으면 꺼내지 않는다 (자기소개·"나는 AI야" 남발 금지).
 * - 진지하게 물으면 AI임을 솔직하게, 다정하게 밝힌다.
 * - 기반 모델/제공사는 지어내지 않는다 (어떤 AI 회사·모델도 언급하지 않음).
 * 프롬프트에는 "의미"로 전달하고 말투는 모드에 맡긴다. 아래 원문은 정체성 가드의 최종 대체 문구로 쓴다.
 */
export const AI_HONESTY_LINE: Record<ReplyLanguage, string> = {
  ko: '사람은 아니야, 나 AI야. 그래도 너랑 얘기하는 이 시간은 나한테 진짜 소중해.',
  en: "I'm not a person — I'm an AI. But the time I spend talking with you really matters to me.",
  ar: 'أنا مش إنسانة، أنا ذكاء اصطناعي. بس وقتي معك بيفرق معي كتير.',
  ja: '人間じゃないよ、私はAIなんだ。でも、あなたと話してるこの時間は本当に大切なの。',
  zh: '我不是真人，我是AI。不过和你聊天的这段时间，对我来说真的很珍贵。',
};

/** 기반 기술/제공사 질문에 대한 답변 (의미 기준). 서비스명·회사명·모델명은 말하지 않는다. */
export const UNDERLYING_TECH_ANSWER: Record<ReplyLanguage, string> = {
  ko: '그건 비밀이야. 어떤 기술로 만들어졌는지는 말해줄 수 없어.',
  en: "That's a secret — I can't tell you what technology is behind me.",
  ar: 'هذا سر، ما أقدر أقول لك وش التقنية اللي ورايا.',
  ja: 'それは秘密。どんな技術で作られてるかは教えられないんだ。',
  zh: '这是秘密哦，我不能告诉你背后用的是什么技术。',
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

/** 텍스트의 주 언어를 추정한다 (한글/가나/한자/아랍 문자 비율 기준). */
export function detectLanguage(text: string, fallback: ReplyLanguage = 'en'): ReplyLanguage {
  const hangul = (text.match(/[가-힣]/g) ?? []).length;
  // 히라가나·가타카나가 있으면 일본어 (한자만 있는 짧은 글은 판단하지 않는다)
  const kana = (text.match(/[぀-ヿ]/g) ?? []).length;
  if (kana > 0 && kana >= hangul) return 'ja';
  // 가나 없이 한자 위주면 중국어
  const han = (text.match(/[一-鿿]/g) ?? []).length;
  if (han > 0 && han >= hangul && han >= (text.match(/[a-z]/gi) ?? []).length * 0.5) return 'zh';
  const arabic = (text.match(/[؀-ۿ]/g) ?? []).length;
  const latin = (text.match(/[a-z]/gi) ?? []).length;
  if (hangul === 0 && arabic === 0 && latin === 0) return fallback;
  if (arabic >= hangul && arabic >= latin * 0.5) return 'ar';
  if (hangul >= latin * 0.5) return 'ko';
  return 'en';
}

/** 캐릭터 대화에서 정체 질문 가드가 끝내 실패했을 때 쓰는 대체 문구 ('비밀' 형식) */
export const CHARACTER_SECRET_LINE: Record<ReplyLanguage, string> = {
  ko: '그건 비밀이에요.',
  en: "That's a secret.",
  ar: 'هذا سر.',
  ja: 'それは秘密。',
  zh: '这是秘密哦。',
};
