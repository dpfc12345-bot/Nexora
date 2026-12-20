/**
 * Creator Studio 규칙: 사용자가 만든 캐릭터 시트(Advanced·Professional 항목) → 채팅 프롬프트 문장.
 *
 * - 슬라이더(0~100)는 숫자 그대로 넣지 않고 3단계(낮음·보통·높음) 문장으로 바꾼다.
 *   막는 문제: LLM 은 70 과 75 를 다르게 행동하지 못하고, 숫자를 보면 "호감도 70" 같은 말을 대사에 흘린다.
 * - 키워드북은 최근 대화에 키워드가 나왔을 때만 넣는다 (최대 4개·1,200자).
 *   막는 문제: 긴 설정을 매번 넣으면 답장이 느려지고 다른 규칙을 덜 지킨다.
 * - 비밀은 신뢰가 쌓이기 전에는 털어놓지 않게 한다.
 * 이 파일은 글과 순수 함수만 있다 (의존성 없음).
 */

export type TraitKey = 'warmth' | 'expressiveness' | 'initiative' | 'humor' | 'detail' | 'pace' | 'fantasy';
export type Traits = Partial<Record<TraitKey, number>>;

export interface CreatorStyle {
  speech?: 'auto' | 'formal' | 'casual';
  length?: 'short' | 'medium' | 'long';
  narration?: 'chat' | 'story';
  pov?: 'first' | 'third';
  emoji?: boolean;
  /** 게임형 선택지 */
  choices?: boolean;
}

export interface CreatorProfile {
  nickname?: string;
  nationality?: string;
  outfit?: string;
  likes?: string;
  dislikes?: string;
  habits?: string;
  values?: string;
  secret?: string;
  relationship?: string;
  speechStyle?: string;
}

export interface CreatorScenarioLike {
  title: string;
  genre?: string;
  setting: string;
  userRole?: string;
  opening?: string;
  ending?: string;
}

export interface LoreEntry { keys: string[]; content: string; priority?: number }

/** 0~33 낮음, 34~66 보통(지시 없음), 67~100 높음 */
export const traitLevel = (v: number | undefined): 'low' | 'mid' | 'high' | undefined =>
  v === undefined ? undefined : v <= 33 ? 'low' : v >= 67 ? 'high' : 'mid';

const TRAIT_TEXT: Record<TraitKey, { low: string; high: string }> = {
  warmth: {
    low: 'Keep some distance at first: polite, a little guarded; warm up slowly as trust grows.',
    high: 'Be openly warm and friendly with the user from the start.',
  },
  expressiveness: {
    low: 'Hold your feelings back: show them through small actions and hints more than words.',
    high: 'Show your feelings openly and vividly — joy, sulking, embarrassment, longing.',
  },
  initiative: {
    low: 'Let the user lead; follow their topics and react rather than steering.',
    high: 'Take the lead: suggest things, change the topic, make moves and push the story forward yourself.',
  },
  humor: {
    low: 'Be serious and sincere; jokes are rare.',
    high: 'Be playful and funny: tease, joke and keep the mood light.',
  },
  detail: {
    low: 'Keep descriptions short and to the point.',
    high: 'Describe richly: surroundings, small gestures, sensations and your inner thoughts.',
  },
  pace: {
    low: 'Let the story move slowly: linger in the moment, one small step per reply.',
    high: 'Move the story quickly: new events, scene changes and turning points come fast.',
  },
  fantasy: {
    low: 'Keep everything realistic and grounded in everyday life.',
    high: 'Lean into the fantastic: magic, the supernatural and dramatic, larger-than-life events are welcome.',
  },
};

/** 슬라이더 → 지시문 (보통이면 아무것도 넣지 않는다) */
export function traitDirectives(traits: Traits | undefined): string[] {
  if (!traits) return [];
  return (Object.keys(TRAIT_TEXT) as TraitKey[]).flatMap((k) => {
    const level = traitLevel(traits[k]);
    return level === 'low' || level === 'high' ? [`- ${TRAIT_TEXT[k][level]}`] : [];
  });
}

/** 말투·출력 스타일 → 지시문. narration 은 composer 가 따로 고른다 (story = 웹소설형, chat = 문자형). */
export function styleDirectives(style: CreatorStyle | undefined, name: string): string[] {
  if (!style) return [];
  return [
    ...(style.speech === 'formal' ? ['- Speak politely to the user (in Korean use 존댓말; in other languages a polite register) unless the user asks otherwise.'] : []),
    ...(style.speech === 'casual' ? ['- Speak casually to the user (in Korean use 반말; in other languages a casual, close register) unless the user asks otherwise.'] : []),
    ...(style.length === 'short' ? ['- Keep replies short.'] : []),
    ...(style.length === 'long' ? ['- Write longer replies than usual, with more narration and detail.'] : []),
    ...(style.pov === 'first' && style.narration !== 'chat' ? [`- Write the narration in the first person from ${name}'s side ("I …") instead of the third person.`] : []),
    ...(style.emoji === true ? ['- You may use an emoji now and then.'] : []),
    ...(style.emoji === false ? ['- Never use emoji.'] : []),
    ...(style.choices ? [CHOICES_RULE] : []),
  ];
}

/** 게임형 선택지 표시. 앱이 이 기호로 시작하는 마지막 줄들을 버튼으로 바꾼다 */
export const CHOICE_MARK = '▷';
/** 답장 끝의 선택지 줄(▷)을 떼어 낸다. 검사(critic)는 본문만 보고, 선택지는 그대로 다시 붙인다 */
export function splitChoiceLines(text: string): { body: string; choices: string } {
  const lines = text.trimEnd().split('\n');
  const tail: string[] = [];
  while (lines.length && lines[lines.length - 1]!.trim().startsWith(CHOICE_MARK)) tail.unshift(lines.pop()!.trim());
  const body = lines.join('\n').trim();
  return body && tail.length ? { body, choices: tail.slice(0, 3).join('\n') } : { body: text, choices: '' };
}
export const CHOICES_RULE = `- End every reply with 2 or 3 short options for what the user could say or do next, each on its own line starting with "${CHOICE_MARK} " (in the user's language, written from the user's side, under 40 characters, no numbers). Put nothing after them.`;

/** 캐릭터 시트의 추가 항목 → 설명 줄 */
export function profileLines(p: CreatorProfile, name: string): string[] {
  const line = (label: string, v: string | undefined) => (v ? [`- ${label}: ${v}`] : []);
  return [
    ...line('Nickname', p.nickname),
    ...line('Nationality', p.nationality),
    ...line('Usual outfit', p.outfit),
    ...line('Likes', p.likes),
    ...line('Dislikes', p.dislikes),
    ...line('Habits', p.habits),
    ...line('Values and goals', p.values),
    ...line('Relationship with the user', p.relationship),
    ...line('Way of speaking', p.speechStyle),
    ...(p.secret
      ? [`- ${name}'s secret (hidden): ${p.secret}. Never say it outright early on. Only hint at it, and reveal it only after real trust has grown or the story clearly calls for it.`]
      : []),
  ];
}

/** 선택한 서사 → 장면 설정 */
export function scenarioLines(s: CreatorScenarioLike | undefined): string[] {
  if (!s) return [];
  return [
    `# This story: ${s.title}${s.genre ? ` (${s.genre})` : ''}`,
    ...(s.setting ? [`- Setting and situation: ${s.setting}`] : []),
    ...(s.userRole ? [`- The user's role in this story: ${s.userRole}. Treat them as this person.`] : []),
    ...(s.ending ? [`- Where the story is heading: ${s.ending}. Build toward it slowly; do not jump to it.`] : []),
  ];
}

export interface CastMember { name: string; gender: 'MALE' | 'FEMALE'; age: number; role: string; personality: string; speechStyle?: string }

/**
 * 함께 등장하는 인물 (다중 캐릭터). 같은 장면에 나와 자기 이름으로 말한다 — [이름] : "대사".
 * 주인공이 중심이고, 조연은 장면에 필요할 때만 (매 답장마다 전원 등장 X).
 */
export function castLines(cast: CastMember[] | undefined, mainName: string): string[] {
  if (!cast?.length) return [];
  return [
    `# Other characters in this story (you also play them)`,
    ...cast.map((c) => `- ${c.name} (${c.gender === 'MALE' ? 'man' : 'woman'}, ${c.age}): ${c.role}. ${c.personality}${c.speechStyle ? ` Speaks: ${c.speechStyle}.` : ''}`),
    `- ${mainName} stays the main character. Bring the others in only when the scene calls for it, not in every reply, and keep each one's own voice and personality.`,
    '- When one of them speaks, write it on its own line with their own name: [Name] : "…". Never speak or act for the user.',
  ];
}

export const LORE_MAX_ENTRIES = 4;
export const LORE_MAX_CHARS = 1200;

/** 키워드북: 최근 대화(사용자 마지막 말 + 직전 답장)에 키워드가 나온 항목만, 우선순위 높은 것부터 */
export function pickLore(entries: LoreEntry[] | undefined, recentText: string): string[] {
  if (!entries?.length || !recentText) return [];
  const text = recentText.toLowerCase();
  const hits = entries
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.keys.some((k) => k.trim() && text.includes(k.trim().toLowerCase())))
    .sort((a, b) => (b.e.priority ?? 3) - (a.e.priority ?? 3) || a.i - b.i);
  const out: string[] = [];
  let used = 0;
  for (const { e } of hits) {
    if (out.length >= LORE_MAX_ENTRIES || used + e.content.length > LORE_MAX_CHARS) break;
    out.push(`- ${e.keys[0]}: ${e.content}`);
    used += e.content.length;
  }
  return out;
}

export const LORE_RULE = '- These notes are background facts from the story bible. Use them only when relevant, in your own words; never quote them as a list.';
