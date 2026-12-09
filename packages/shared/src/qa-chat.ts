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
/** 스튜디오 '내가 만들기' 캐릭터 설정. 서버는 이것을 캐릭터 설명으로만 쓰고 안전 규칙은 서버가 항상 덧붙인다. */
export const customCharacterSchema = z.object({
  name: oneLine(30).pipe(z.string().min(1)),
  gender: z.enum(['FEMALE', 'MALE']),
  age: z.number().int().min(19).max(99),
  occupation: oneLine(40),
  personality: oneLine(160).pipe(z.string().min(1)),
  bio: oneLine(300),
  openingLine: oneLine(200).optional(),
  worldId: z.string().max(40).optional(),
  /** 기본 이미지 키 (예전 버전 호환용. 새 캐릭터는 AI 생성 이미지 또는 이름 첫 글자로 표시) */
  portrait: characterPortraitSchema.optional(),
  /** 외모 설명 프롬프트 (AI 이미지·영상 생성에 쓰고, 캐릭터 설정에도 외모로 들어간다) */
  lookPrompt: oneLine(500).optional(),
  /** 스튜디오에서 AI로 생성한 외모 이미지 (화면 표시용, 대화 프롬프트에는 쓰지 않음) */
  imageUrl: z.string().max(600).regex(/^(https:\/\/|\/v1\/media\/|data:image\/)/).optional(),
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
export const chatContextFields = {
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
}

/** 스트리밍(SSE) 이벤트: event: delta | done | error */
export type QaChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; model: string; latencyMs: number }
  | { type: 'error'; code: string; message: string };

export interface ApiErrorBody {
  error: { code: string; message: string };
}
