import { z } from 'zod';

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
export const AI_REPLY_LANGUAGES = ['ko', 'en', 'ar'] as const;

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
