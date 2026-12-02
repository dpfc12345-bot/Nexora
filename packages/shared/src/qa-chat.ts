import { z } from 'zod';

/** 사내 QA용 LLM 채팅 테스트 API 계약 (Admin ↔ API 공용). */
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

export const qaChatRequestSchema = z.object({
  // role은 user/assistant만 허용: 클라이언트가 system 프롬프트를 주입할 수 없다.
  messages: z.array(qaChatMessageSchema).min(1).max(QA_CHAT_LIMITS.maxMessages),
  stream: z.boolean().default(false),
  /** AI 페르소나 ID (생략 시 서버 기본 페르소나) */
  persona: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .optional(),
  /** 앱 언어 (언어를 판단하기 어려운 메시지일 때 기본 응답 언어) */
  locale: z.enum(AI_REPLY_LANGUAGES).optional(),
});

export type QaChatMessage = z.infer<typeof qaChatMessageSchema>;
export type QaChatRequest = z.input<typeof qaChatRequestSchema>;

export interface QaChatResponse {
  reply: string;
  model: string;
  persona: string;
  latencyMs: number;
}

/** 스트리밍(SSE) 이벤트: event: delta | done | error */
export type QaChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; model: string; latencyMs: number }
  | { type: 'error'; code: string; message: string };

export interface ApiErrorBody {
  error: { code: string; message: string };
}
