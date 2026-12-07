import { setTimeout as delay } from 'node:timers/promises';
import type { ChatRequest, ChatResult, LlmAdapter } from '../types';

/**
 * 사내 LLM 사양 확정 전, 채팅 흐름(Admin → Vite 프록시 → API → 어댑터)을 검증하기 위한 가짜 어댑터.
 * 외부 네트워크 호출을 하지 않는다. production에서는 env 스키마가 사용을 막는다.
 */
export class MockAdapter implements LlmAdapter {
  readonly name = 'mock';
  readonly model = 'nexora-mock';
  readonly supportsStreaming = true;

  constructor(private readonly chunkDelayMs = 40) {}

  #reply(request: ChatRequest): string {
    const lastUser = [...request.messages].reverse().find((m) => m.role === 'user');
    return `[mock] ${lastUser?.content ?? ''}`;
  }

  async chat(request: ChatRequest): Promise<ChatResult> {
    return { content: this.#reply(request), model: this.model, finishReason: 'stop' };
  }

  async *streamChat(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<string> {
    for (const word of this.#reply(request).split(/(?<=\s)/)) {
      signal?.throwIfAborted();
      if (this.chunkDelayMs) await delay(this.chunkDelayMs);
      yield word;
    }
  }
}
