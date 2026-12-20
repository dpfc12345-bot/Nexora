import type { LlmEnv } from '../config/env.schema';
import { MockAdapter } from './adapters/mock';
import { OpenAiCompatibleAdapter } from './adapters/openai-compatible';
import type { LlmAdapter } from './types';

/**
 * LLM_ADAPTER 값에 따라 어댑터를 생성한다.
 * 사내 LLM이 OpenAI 호환이 아니면: adapters/에 새 어댑터를 만들고 여기와 env 스키마 enum에 추가한다.
 */
export function createLlmAdapter(env: LlmEnv): LlmAdapter {
  switch (env.LLM_ADAPTER) {
    case 'mock':
      return new MockAdapter();
    case 'openai-compatible':
      return new OpenAiCompatibleAdapter({
        baseUrl: env.LLM_BASE_URL,
        chatEndpoint: env.LLM_CHAT_ENDPOINT,
        apiKey: env.LLM_API_KEY,
        model: env.LLM_MODEL,
        streaming: env.LLM_STREAMING,
        timeoutMs: env.LLM_TIMEOUT_MS,
        maxOutputTokens: env.LLM_MAX_OUTPUT_TOKENS,
      });
  }
}

export { LlmError } from './errors';
export type { ChatMessage, ChatRequest, ChatResult, LlmAdapter } from './types';
