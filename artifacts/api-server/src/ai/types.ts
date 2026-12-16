export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** 함께 보는 이미지 (data URL). 사내 LLM 은 OpenAI 호환 image_url 형식으로 받는다 (2026-12-16 확인) */
  images?: string[];
}

export interface ChatRequest {
  messages: ChatMessage[];
  maxOutputTokens?: number;
  temperature?: number;
}

export interface ChatUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface ChatResult {
  content: string;
  model: string;
  finishReason?: string;
  usage?: ChatUsage;
  /** 응답 JSON에서 답변을 찾은 경로 (디버깅용, 예: "choices[0].message.content") */
  contentPath?: string;
  /** 원본 응답 (llm:ping --raw 디버깅용. 클라이언트로 그대로 내보내지 말 것) */
  raw?: unknown;
}

/**
 * 모든 LLM 어댑터가 구현하는 인터페이스.
 * 사내 LLM 사양이 OpenAI 호환이 아니면 새 어댑터를 추가하고 factory에 등록하면 된다.
 */
export interface LlmAdapter {
  readonly name: string;
  readonly model: string;
  /** 실제 토큰 단위 스트리밍이 가능한지 */
  readonly supportsStreaming: boolean;
  chat(request: ChatRequest, signal?: AbortSignal): Promise<ChatResult>;
  /** 텍스트 조각을 순서대로 내보낸다. 스트리밍 미지원 어댑터는 전체 응답을 한 번에 내보낸다. */
  streamChat(request: ChatRequest, signal?: AbortSignal): AsyncIterable<string>;
}
