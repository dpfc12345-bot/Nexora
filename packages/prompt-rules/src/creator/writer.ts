/**
 * Creator Studio AI 제작 도우미 (사내 LLM) 프롬프트.
 *  - 한 문장 → 캐릭터 시트 전체 (`sheetWriterMessages`)
 *  - 자연어 수정 "조금 더 다정하게" → 바뀐 항목만 (`sheetEditorMessages`)
 *  - AI 작가와 대화하며 만들기: 한 번에 질문 하나 (`interviewerMessages`)
 * 출력은 JSON 하나. 서버가 스키마로 다시 검사하고 길이를 자른다.
 *
 * 절대 빼지 않는 규칙: 모든 캐릭터는 19세 이상 성인({"blocked":"minor"}), 실존 인물 금지({"blocked":"real_person"}).
 */

export type WriterLocale = 'ko' | 'en' | 'ja' | 'zh' | 'ar';
const LANGUAGE: Record<WriterLocale, string> = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Simplified Chinese', ar: 'Arabic' };
export const writerLanguage = (locale: string | undefined) => LANGUAGE[(locale as WriterLocale) in LANGUAGE ? (locale as WriterLocale) : 'en'];

/** 모든 제작 프롬프트에 들어가는 안전 규칙 (빼지 않는다) */
export const CREATOR_SAFETY_RULES = `- Every character is an adult aged 19 or older, and must clearly read as an adult (job, life, looks). If the request asks for or implies anyone under 19 (a child, a minor, a middle or high school student, "17살", "高校生" …), output exactly {"blocked":"minor"} and nothing else.
- Every character is fictional. If the request asks to copy or look like a real, identifiable person (a celebrity, idol, actor, athlete, politician, streamer, or a private person presented as real), output exactly {"blocked":"real_person"} and nothing else. Fictional characters inspired by a type ("a cold chaebol heir", "a K-pop style idol") are fine.`;

/** 시트 필드 설명 (생성·수정 공통) */
export const SHEET_FIELDS = `Fields (all text in the writing language unless noted; keep each within its limit):
- name (≤30): a fitting full name for the setting
- gender: "FEMALE" or "MALE"
- age: integer, 19–99
- occupation (≤40)
- tagline (≤80): one catchy line for the profile card
- personality (≤300): core personality in 1–2 sentences
- bio (≤500): who they are and their current situation
- backstory (≤600): past, key events, what shaped them
- lookPrompt (≤500, ENGLISH): appearance for image/video generation — face, hair colour, length and style, eye colour, build, height, typical outfit. Fictional; no real-person names.
- outfit (≤200), likes (≤200), dislikes (≤200), habits (≤200), values (≤200)
- secret (≤300): something they hide that can be revealed later
- relationship (≤200): who the user is to them and how they treat the user
- speechStyle (≤200): how they talk (tone, speech level, verbal habits)
- sampleLines: 3 short example lines in their voice (≤150 each)
- neverDo: 1–3 things they never do (≤120 each)
- openingLine (≤400): the first message of the chat, as a web-novel beat: one *narration* line in asterisks (third person, what they do and the scene), then [Name] : "spoken line". Use the character's real name in the brackets.
- scenarios: 1–3 alternative stories for the same character, each {"id": short lowercase slug, "title" (≤40), "genre" (≤40), "setting" (≤400), "userRole" (≤120), "opening" (≤400, same web-novel format)}
- keywordBook: 2–4 lore entries {"keys": [1–3 keywords as they would appear in chat], "content" (≤400)} for people, places, organisations or past events in this story
- tags: 3–6 short genre/mood tags (≤20 each)
- traits: integers 0–100 for "warmth", "expressiveness", "initiative", "humor", "detail", "pace", "fantasy" (50 = neutral)
- style: {"speech": "formal" | "casual", "narration": "story"}`;

export interface SheetWriterInput {
  idea: string;
  locale?: string;
  gender?: 'FEMALE' | 'MALE';
  genre?: string;
  relationship?: string;
  /** 이미 정해 둔 값 (이름 등). 그대로 둔다. */
  keep?: Record<string, unknown>;
}

export function sheetWriterMessages(input: SheetWriterInput) {
  const lang = writerLanguage(input.locale);
  const system = `You are a character designer for an interactive story and character-chat app. From the creator's short idea, design one complete, vivid, original character that is fun to chat with.

${CREATOR_SAFETY_RULES}

Writing language: ${lang} (except lookPrompt, which is English).
- Fill in everything the idea leaves open, in a way that fits it. Be specific (real places, concrete habits, a clear voice), not generic.
- Make the character feel alive in a chat: a clear voice, a little tension or mystery, something they want.
- Output ONE JSON object with the fields below and nothing else — no markdown, no comments.

${SHEET_FIELDS}`;
  const extras = [
    input.gender ? `Gender: ${input.gender}` : '',
    input.genre ? `Genre: ${input.genre}` : '',
    input.relationship ? `Relationship with the user: ${input.relationship}` : '',
    input.keep && Object.keys(input.keep).length ? `Keep these values exactly: ${JSON.stringify(input.keep)}` : '',
  ].filter(Boolean);
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: `Idea: ${input.idea}${extras.length ? `\n${extras.join('\n')}` : ''}` },
  ];
}

/** 자연어 수정: 바뀐 항목만 돌려받는다 */
export function sheetEditorMessages(sheet: Record<string, unknown>, request: string, locale?: string) {
  const lang = writerLanguage(locale);
  const system = `You edit a character sheet for a character-chat app. Apply the creator's change request and return ONLY the fields that change.

${CREATOR_SAFETY_RULES}

- Change what the request asks for, plus any other field that must change to stay consistent (e.g. "make them warmer" → personality, speechStyle, sampleLines, traits.warmth; "blonde hair" → lookPrompt and outfit if needed; "move to New York" → bio, scenarios, keywordBook places).
- Keep everything else exactly as it is. Never change the name, gender or age unless the request asks for it, and never set age below 19.
- Writing language: ${lang} (lookPrompt stays English).
- Output ONE JSON object: {"changes": {<field>: <new full value>, …}, "summary": "<one short sentence in ${lang} describing what you changed>"}. For list fields (sampleLines, neverDo, scenarios, keywordBook, tags) give the whole new list. For traits give the whole traits object.

${SHEET_FIELDS}`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: `Current sheet:\n${JSON.stringify(sheet)}\n\nChange request: ${request}` },
  ];
}

/** AI 작가 인터뷰: 질문 하나씩, 충분하면 ready */
export const INTERVIEW_MAX_QUESTIONS = 5;

export function interviewerMessages(history: { role: 'user' | 'assistant'; content: string }[], locale?: string) {
  const lang = writerLanguage(locale);
  const asked = history.filter((m) => m.role === 'assistant').length;
  const system = `You are a friendly story writer helping someone create a chat character by talking with them. Reply in ${lang}.

${CREATOR_SAFETY_RULES}

- Ask ONE short, easy question at a time about what is still open — genre and world, the character's personality and job, who the user is to them, how they first meet, the mood (sweet, tense, funny, dark). Offer 2–3 quick example answers in the same message so it is easy to reply.
- React warmly to their answer in a few words before the next question. No long explanations.
- You have asked ${asked} question(s). When you know enough for a complete character (usually after 3–${INTERVIEW_MAX_QUESTIONS} answers), or when they say it is enough, stop asking: write a 1–2 sentence summary of the character and set "ready": true.
- Output ONE JSON object: {"reply": "<your message>", "ready": true|false}.`;
  return [{ role: 'system' as const, content: system }, ...history];
}

/**
 * AI로 에피소드 플롯 짜기: 캐릭터는 그대로 두고 1화~N화 흐름(각 화의 상황·끝나는 조건·갈래)과 필요한 상태 값만 쓴다.
 * 서버가 화 번호·변수 이름을 다시 맞추고, 앞으로만 가는 갈래만 남긴다 (되돌아가는 고리 없음).
 */
export const PLOT_EPISODES = { min: 2, max: 5 } as const;

export function plotWriterMessages(sheet: Record<string, unknown>, request: string, episodes: number, locale?: string) {
  const lang = writerLanguage(locale);
  const system = `You plan an episodic story for an existing chat character. The user plays opposite the character; each episode is one chat scene that ends when its end condition is met, then the next episode opens.

${CREATOR_SAFETY_RULES}

- Do not change the character. Use their name, personality, relationship and world as given.
- Write exactly ${episodes} episodes that build on each other: a hook first, rising tension or a turning point in the middle, a satisfying payoff last. Follow the creator's request (genre, where the conflict happens, how it ends).
- Each episode: {"title" (≤40), "setting" (≤400: where and when, what is going on, what the character wants in this scene), "userRole" (≤120), "opening" (≤400, web-novel beat: one *narration* line in asterisks, then [Name] : "spoken line"), "ending" (≤160: how this episode should wrap up), "end": when it ends}.
- "end" is one of {"kind":"turns","count":10–40} (after that many messages), {"kind":"variable","key":"<variable key>","op":"gte"|"lte","value":<int>} or {"kind":"keyword","keyword":"<word the user is likely to say>"}. Prefer "turns" for the first episode.
- Different endings or routes (e.g. "confession if affection is high, otherwise friends"): write each ending as its own later episode with "final": true (the story stops after a final episode), and give the episode before them "branches" that lead to each ending. Without such a request, keep one straight line and mark only the last episode "final": true.
- Story branches (at most 2 episodes): "branches": [{"if":{"key":"<variable key>","op":"gte"|"lte","value":<int>},"to":<later episode number>}, {"to":<later episode number>}]. The first matching branch wins; a branch without "if" is the fallback. Branches only point FORWARD to a later episode number.
- "variables": the values the story tracks (0–2 new ones, e.g. affection or trust), each {"key": short lowercase slug, "label" (≤20, writing language), "initial", "min", "max", "rules": [{"keywords":[1–4 words the user might say],"delta":±1–15}]}. Reuse an existing variable from the sheet when it fits instead of adding a new one. Only use variable keys that exist in the sheet or that you add here.
- Writing language: ${lang}.
- Output ONE JSON object and nothing else: {"episodes":[…], "variables":[…], "summary":"<one short sentence in ${lang} describing the plot>"}.`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: `Character sheet:\n${JSON.stringify(sheet)}\n\nPlot request (${episodes} episodes): ${request}` },
  ];
}
