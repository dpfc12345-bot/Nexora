import { z } from 'zod';
import { characterPortraitSchema } from './discovery';

/** 사내 QA용 AI Companion 채팅 테스트 API 계약 (Admin ↔ API 공용). */
export const QA_CHAT_LIMITS = {
  maxMessages: 20,
  maxContentLength: 4000,
} as const;

export const qaChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(QA_CHAT_LIMITS.maxContentLength),
});

/** AI 응답 언어 (대화 맥락 힌트). 사용자가 다른 언어로 쓰면 AI는 그 언어를 따른다. */
export const AI_REPLY_LANGUAGES = ['ko', 'en', 'ar', 'ja', 'zh'] as const;

/** Companion 관계 모드. 기본값은 romantic. */
export const COMPANION_MODES = [
  'romantic',
  'caring',
  'playful',
  'best-friend',
  'emotional-support',
] as const;
export type CompanionMode = (typeof COMPANION_MODES)[number];
export const DEFAULT_COMPANION_MODE: CompanionMode = 'romantic';

/** AI(Companion)의 성별 표현. 아랍어는 화자 성별에 따라 문법이 바뀐다. */
export const COMPANION_GENDERS = ['female', 'male', 'neutral'] as const;
/** 사용자 성별 (아랍어 2인칭 호칭/동사 활용용). 모르면 unspecified. */
export const USER_GENDERS = ['female', 'male', 'unspecified'] as const;
/** 아랍어 방언 (Nora 음성/아바타 테스트는 사우디) */
export const ARABIC_DIALECTS = ['white', 'saudi'] as const;
export type ArabicDialect = (typeof ARABIC_DIALECTS)[number];

/** 사용자가 스튜디오에서 직접 만든 캐릭터 ID 접두사 (카탈로그 ID와 겹치지 않음). */
export const CUSTOM_CHARACTER_PREFIX = 'my-';
/** 한 줄 텍스트: 줄바꿈·제어문자 제거 (프롬프트 구조를 흐트러뜨리지 못하게). */
const oneLine = (max: number) =>
  z.string().max(max * 2).transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max));
const lineList = (count: number, max: number) => z.array(oneLine(max).pipe(z.string().min(1))).max(count);
const slug = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}$/);

/**
 * Creator Studio 성향 슬라이더 (0~100). 화면은 슬라이더지만 프롬프트에는 3단계 문장으로만 들어간다
 * (LLM은 70과 75를 구분하지 못한다 — prompt-rules `traitDirectives`).
 */
export const CREATOR_TRAITS = ['warmth', 'expressiveness', 'initiative', 'humor', 'detail', 'pace', 'fantasy'] as const;
export type CreatorTrait = (typeof CREATOR_TRAITS)[number];
export const creatorTraitsSchema = z.object(
  Object.fromEntries(CREATOR_TRAITS.map((k) => [k, z.number().int().min(0).max(100).optional()])) as Record<CreatorTrait, z.ZodOptional<z.ZodNumber>>,
).strict();

/** 말투·출력 스타일 */
export const creatorStyleSchema = z.object({
  /** 존댓말·반말 (auto = 첫 대사를 따름) */
  speech: z.enum(['auto', 'formal', 'casual']).optional(),
  length: z.enum(['short', 'medium', 'long']).optional(),
  /** chat = 문자 대화형, story = 웹소설형(*서술* + [이름] : "대사") */
  narration: z.enum(['chat', 'story']).optional(),
  pov: z.enum(['first', 'third']).optional(),
  emoji: z.boolean().optional(),
  /** 게임형: 답장 끝에 내가 고를 수 있는 선택지 2~3개를 붙인다 (앱이 버튼으로 보여 줌) */
  choices: z.boolean().optional(),
}).strict();

/** 한 캐릭터에 여러 서사 (예: 비서와 CEO / 계약 결혼 / 10년 만의 재회) */
/** 캐릭터·이야기 이미지 주소 (사내 미디어 또는 https) */
const imageUrlSchema = z.string().max(600).regex(/^(https:\/\/|\/v1\/media\/|\/?v1\/files\/|data:image\/)/);

/** 에피소드가 끝나는 조건 (서버가 판정) */
export const creatorEpisodeEndSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('turns'), count: z.number().int().min(1).max(200) }).strict(),
  z.object({ kind: z.literal('variable'), key: slug, op: z.enum(['gte', 'lte']), value: z.number().int().min(-9999).max(9999) }).strict(),
  z.object({ kind: z.literal('keyword'), keyword: oneLine(30).pipe(z.string().min(1)) }).strict(),
]);
export type CreatorEpisodeEnd = z.infer<typeof creatorEpisodeEndSchema>;

/**
 * 분기 (노드형 스토리): 이 화가 끝난 뒤 어느 화로 갈지. 위에서부터 조건이 맞는 첫 갈래로 간다 (조건 없음 = 그 외 모두).
 * 갈래가 하나도 없으면 목록의 다음 화, 갈래는 있는데 맞는 것이 없으면 여기서 끝(엔딩).
 */
export const creatorBranchSchema = z.object({
  when: z.object({ key: slug, op: z.enum(['gte', 'lte']), value: z.number().int().min(-9999).max(9999) }).strict().optional(),
  to: slug,
}).strict();
export type CreatorBranch = z.infer<typeof creatorBranchSchema>;

export const creatorScenarioSchema = z.object({
  id: slug,
  title: oneLine(40).pipe(z.string().min(1)),
  genre: oneLine(40).optional(),
  setting: oneLine(400),
  userRole: oneLine(120).optional(),
  opening: oneLine(400).optional(),
  ending: oneLine(160).optional(),
  /** 에피소드 모드: 이 조건이 맞으면 이번 화가 끝나고 다음 화가 열린다 */
  endWhen: creatorEpisodeEndSchema.optional(),
  /** 다음 화 갈래 (에피소드 방식) */
  branches: z.array(creatorBranchSchema).max(3).optional(),
  /** 엔딩 화: 이 화가 끝나면 이야기가 끝난다 (다음 화가 열리지 않음, 갈래보다 우선) */
  final: z.boolean().optional(),
  /** 이야기 커버 이미지 (AI 생성) */
  coverUrl: imageUrlSchema.optional(),
  coverPrompt: oneLine(500).optional(),
}).strict();
export type CreatorScenario = z.infer<typeof creatorScenarioSchema>;

/** 키워드북·설정집: 키워드가 대화에 나올 때만 해당 내용을 프롬프트에 넣는다 */
export const creatorLoreSchema = z.object({
  keys: lineList(5, 30).min(1),
  content: oneLine(400).pipe(z.string().min(1)),
  /** 높을수록 먼저 들어간다 (1~5) */
  priority: z.number().int().min(1).max(5).optional(),
}).strict();
export type CreatorLore = z.infer<typeof creatorLoreSchema>;

/** 상태창 변수 (서버가 계산한다). 증감 규칙은 키워드 기반. */
export const creatorVariableSchema = z.object({
  key: slug,
  label: oneLine(20).pipe(z.string().min(1)),
  initial: z.number().int().min(-9999).max(9999),
  min: z.number().int().min(-9999).max(9999),
  max: z.number().int().min(-9999).max(9999),
  rules: z.array(z.object({ keywords: lineList(6, 30).min(1), delta: z.number().int().min(-100).max(100) }).strict()).max(6).optional(),
  hidden: z.boolean().optional(),
}).strict().refine((v) => v.min <= v.initial && v.initial <= v.max, { message: 'initial must be between min and max' });
export type CreatorVariable = z.infer<typeof creatorVariableSchema>;

/** 함께 등장하는 인물 (같은 장면에서 [이름] : "대사" 로 말한다). 모두 19세 이상 가상 인물. */
export const creatorCastSchema = z.object({
  id: slug,
  name: oneLine(30).pipe(z.string().min(1)),
  gender: z.enum(['MALE', 'FEMALE']),
  age: z.number().int().min(19).max(120),
  /** 주인공·사용자와의 관계 */
  role: oneLine(120).pipe(z.string().min(1)),
  personality: oneLine(200).pipe(z.string().min(1)),
  speechStyle: oneLine(120).optional(),
}).strict();
export type CreatorCast = z.infer<typeof creatorCastSchema>;

/** 조건부 이벤트: 조건이 맞으면 다음 답장에 그 일이 일어나도록 지시한다 */
export const creatorEventSchema = z.object({
  id: slug,
  when: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('variable'), key: slug, op: z.enum(['gte', 'lte']), value: z.number().int().min(-9999).max(9999) }).strict(),
    z.object({ kind: z.literal('keyword'), keyword: oneLine(30).pipe(z.string().min(1)) }).strict(),
  ]),
  then: oneLine(300).pipe(z.string().min(1)),
  once: z.boolean().optional(),
}).strict();
export type CreatorEvent = z.infer<typeof creatorEventSchema>;

export const CREATOR_MODES = ['beginner', 'advanced', 'professional'] as const;
export type CreatorMode = (typeof CREATOR_MODES)[number];

/**
 * 스튜디오 '내가 만들기' 캐릭터 설정 = Creator Studio 공통 데이터 구조.
 * Beginner·Advanced·Professional 은 같은 데이터를 편집하는 서로 다른 화면이다 (모드를 바꿔도 값은 그대로).
 * 서버는 이것을 캐릭터 설명으로만 쓰고 안전 규칙은 서버가 항상 덧붙인다.
 * 모든 글은 한 줄·길이 제한을 거친다 (긴 설정은 키워드북으로 — 필요할 때만 프롬프트에 들어간다).
 */
export const customCharacterSchema = z.object({
  name: oneLine(30).pipe(z.string().min(1)),
  gender: z.enum(['FEMALE', 'MALE']),
  age: z.number().int().min(19).max(99),
  occupation: oneLine(40),
  personality: oneLine(300).pipe(z.string().min(1)),
  bio: oneLine(500),
  openingLine: oneLine(400).optional(),
  // ── Advanced: 기본 정보·캐릭터 설정 ──
  nickname: oneLine(30).optional(),
  nationality: oneLine(30).optional(),
  outfit: oneLine(200).optional(),
  likes: oneLine(200).optional(),
  dislikes: oneLine(200).optional(),
  habits: oneLine(200).optional(),
  values: oneLine(200).optional(),
  /** 숨기고 있는 정보 (신뢰가 쌓이기 전에는 털어놓지 않는다) */
  secret: oneLine(300).optional(),
  backstory: oneLine(600).optional(),
  /** 사용자와의 관계 (연인, 친구, 라이벌 …) */
  relationship: oneLine(200).optional(),
  // ── Advanced: 대화 및 행동 ──
  speechStyle: oneLine(200).optional(),
  sampleLines: lineList(5, 150).optional(),
  neverDo: lineList(5, 120).optional(),
  traits: creatorTraitsSchema.optional(),
  style: creatorStyleSchema.optional(),
  // ── Advanced: 서사 ──
  scenarios: z.array(creatorScenarioSchema).max(5).optional(),
  /** 켜면 이야기들을 1화·2화… 순서로 진행한다 (앞 화가 끝나야 다음 화가 열림, 상태창 값은 이어진다) */
  episodic: z.boolean().optional(),
  /** 함께 등장하는 인물 (최대 3명, 순서대로 소개) */
  cast: z.array(creatorCastSchema).max(3).optional(),
  /** Professional 모델 설정: 창의성(답장의 다양함). 사내 LLM 의 temperature 로 바뀐다 */
  model: z.object({ creativity: z.enum(['low', 'normal', 'high']).optional() }).strict().optional(),
  // ── Professional ──
  keywordBook: z.array(creatorLoreSchema).max(20).optional(),
  variables: z.array(creatorVariableSchema).max(8).optional(),
  events: z.array(creatorEventSchema).max(20).optional(),
  // ── 등록 정보 ──
  tagline: oneLine(80).optional(),
  tags: lineList(8, 20).optional(),
  /** 마지막으로 편집한 화면 모드 (데이터는 모드와 무관) */
  mode: z.enum(CREATOR_MODES).optional(),
  worldId: z.string().max(40).optional(),
  /** 기본 이미지 키 (예전 버전 호환용. 새 캐릭터는 AI 생성 이미지 또는 이름 첫 글자로 표시) */
  portrait: characterPortraitSchema.optional(),
  /** 외모 설명 프롬프트 (AI 이미지·영상 생성에 쓰고, 캐릭터 설정에도 외모로 들어간다) */
  lookPrompt: oneLine(500).optional(),
  /** 스튜디오에서 AI로 생성한 외모 이미지 (화면 표시용, 대화 프롬프트에는 쓰지 않음) */
  imageUrl: imageUrlSchema.optional(),
}).strict();
export type CustomCharacter = z.infer<typeof customCharacterSchema>;

/** 대화 기억: 오래된 대화를 요약한 메모 (기기에 저장되고, 답장 요청마다 함께 보낸다) */
export const CHAT_MEMORY_LIMITS = {
  maxChars: 1200,
  /** 한 번에 요약할 수 있는 메시지 수 */
  maxMessagesPerUpdate: 40,
} as const;
/** 여러 줄 메모: 제어문자는 지우고 줄바꿈만 남긴다 */
const memoryText = (max: number) =>
  z.string().max(max * 3).transform((s) =>
    s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max));
/** 기억 메모 + 시간 감각 (답장 요청에 함께 보낸다) */
/**
 * Professional 상태창: 대화방마다 앱이 들고 있다가 보내고, 서버가 계산한 새 값을 답장과 함께 돌려준다.
 * 답장이 실패하면 앱은 이전 값을 그대로 다시 보낸다 (같은 메시지는 같은 결과).
 */
export const creatorStateSchema = z.object({
  vars: z.record(slug, z.number().int().min(-9999).max(9999)).refine((o) => Object.keys(o).length <= 8, 'Too many variables'),
  /** 이미 일어난 한 번짜리 이벤트 */
  fired: z.array(slug).max(20),
  /** 이번 이야기(화)에서 보낸 메시지 수 */
  turns: z.number().int().min(0).max(100000).optional(),
  /** 끝난 에피소드 */
  done: z.array(slug).max(5).optional(),
}).strict();
export type CreatorState = z.infer<typeof creatorStateSchema>;

export const chatContextFields = {
  /** Creator Studio: 이 채팅방에서 고른 서사 (캐릭터 시트 scenarios[].id) */
  scenarioId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}$/).optional(),
  /** 레고식 조립: 이 채팅방에서 고른 세계관 (기본 세계관 id 또는 사용자가 만든 uw-…). 비우면 캐릭터의 원래 세계관 */
  worldId: z.string().max(40).optional(),
  /** Creator Studio: 상태창 값 (변수·이벤트가 있는 캐릭터만) */
  creatorState: creatorStateSchema.optional(),
  memory: memoryText(CHAT_MEMORY_LIMITS.maxChars).optional(),
  timing: z.object({
    /** 이 대화의 직전 메시지 이후 지난 시간(분) */
    gapMinutes: z.number().int().min(0).max(60 * 24 * 3650).optional(),
    /** 사용자 기기의 현재 시각 (예: "2026-12-09 23:40 Wed") */
    localTime: oneLine(40).optional(),
  }).strict().optional(),
};

/** 기억 메모 갱신 요청: 기존 메모 + 대화창에서 밀려나는 오래된 메시지 → 새 메모 */
export const chatMemoryRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  locale: z.enum(AI_REPLY_LANGUAGES).optional(),
  memory: memoryText(CHAT_MEMORY_LIMITS.maxChars).optional(),
  messages: z.array(qaChatMessageSchema).min(1).max(CHAT_MEMORY_LIMITS.maxMessagesPerUpdate),
  customCharacter: customCharacterSchema.optional(),
  /** 사용자 기기의 현재 시각: '내일', '다음 주 금요일' 같은 말을 실제 날짜로 바꿔 적는다 */
  localTime: oneLine(40).optional(),
}).strict();
export type ChatMemoryRequest = z.input<typeof chatMemoryRequestSchema>;
export const chatMemoryResponseSchema = z.object({ memory: z.string() });

export const qaChatRequestSchema = z.object({
  // role은 user/assistant만 허용: 클라이언트가 system 프롬프트를 주입할 수 없다.
  messages: z.array(qaChatMessageSchema).min(1).max(QA_CHAT_LIMITS.maxMessages),
  stream: z.boolean().default(false),
  /** Companion 모드 (생략 시 romantic) */
  mode: z.enum(COMPANION_MODES).optional(),
  /** Companion 성별 (생략 시 모드 기본값, 대화에서 "남자친구" 등으로 정하면 그에 따름) */
  companionGender: z.enum(COMPANION_GENDERS).optional(),
  userGender: z.enum(USER_GENDERS).optional(),
  /** 아랍어 응답 방언: white(지역 공통) / saudi(사우디 구어) */
  arabicDialect: z.enum(ARABIC_DIALECTS).optional(),
  /** 앱 언어 (언어를 판단하기 어려운 메시지일 때 기본 응답 언어) */
  locale: z.enum(AI_REPLY_LANGUAGES).optional(),
  /** 대화 상대 캐릭터 ID. 서버 카탈로그의 성격·세계관으로 대화한다 (모르는 ID면 기본 동반자). */
  characterId: z.string().min(1).max(64).optional(),
  /** characterId 가 'my-' 로 시작할 때: 사용자가 만든 캐릭터 설정 */
  customCharacter: customCharacterSchema.optional(),
  ...chatContextFields,
});

export type QaChatMessage = z.infer<typeof qaChatMessageSchema>;
export type QaChatRequest = z.input<typeof qaChatRequestSchema>;

/** QA 화면에서 대화 엔진의 판단을 확인하기 위한 메타데이터 (대화 내용 없음) */
export interface QaChatTurnMeta {
  intent: string;
  acts: string[];
  /** Critic이 감지한 문제 (교정 전) */
  violations: string[];
  /** 교정 방식: none | trimmed | regenerated | fallback */
  repair: 'none' | 'trimmed' | 'regenerated' | 'fallback';
}

export interface QaChatResponse {
  reply: string;
  model: string;
  mode: CompanionMode;
  latencyMs: number;
  meta: QaChatTurnMeta;
  /** 이번 사용자 메시지를 반영한 상태창 값 (변수·이벤트가 있는 캐릭터만) */
  creatorState?: CreatorState;
}

/** 스트리밍(SSE) 이벤트: event: delta | done | error */
export type QaChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; model: string; latencyMs: number }
  | { type: 'error'; code: string; message: string };

export interface ApiErrorBody {
  error: { code: string; message: string };
}

/**
 * 에피소드 방식에서 이 화 다음에 열릴 화 (앱·서버 공통 규칙).
 * 갈래가 없으면 목록의 다음 화, 있으면 조건이 맞는 첫 갈래, 맞는 갈래가 없으면 undefined (엔딩).
 */
export function nextStoryId(
  stories: { id: string; branches?: CreatorBranch[]; final?: boolean }[],
  currentId: string,
  vars: Record<string, number> = {},
): string | undefined {
  const i = stories.findIndex((s) => s.id === currentId);
  if (i < 0 || stories[i]!.final) return undefined;
  const branches = stories[i]!.branches ?? [];
  if (!branches.length) return stories[i + 1]?.id;
  const holds = (w: NonNullable<CreatorBranch['when']>) => { const v = vars[w.key] ?? 0; return w.op === 'gte' ? v >= w.value : v <= w.value; };
  const hit = branches.find((b) => !b.when || holds(b.when));
  return hit && stories.some((s) => s.id === hit.to) ? hit.to : undefined;
}

/** 지금 열려 있는 화: 첫 화 + 끝난 화 + 끝난 화에서 이어지는 다음 화 */
export function unlockedStoryIds(stories: { id: string; branches?: CreatorBranch[]; final?: boolean }[], done: string[], vars: Record<string, number> = {}): Set<string> {
  const open = new Set<string>(stories[0] ? [stories[0].id] : []);
  for (const id of done) {
    open.add(id);
    const next = nextStoryId(stories, id, vars);
    if (next) open.add(next);
  }
  return open;
}
