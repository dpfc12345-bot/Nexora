import type { PrismaClient } from '@nexora/db';
import { MockAdapter } from '../ai/adapters/mock';
import type { LlmAdapter } from '../ai/types';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import type { SessionOptions } from '../auth/session';
import { createGuestStore, type GuestStore } from './store';

export type GuestDependencies = {
  store: GuestStore;
  session: SessionOptions;
  chat: ReturnType<typeof createConversationOrchestrator>;
};

/**
 * 비회원 체험 대화. 기본은 mock (Replit 미리보기).
 * 사내 QA 서버는 사내 LLM 어댑터를 넘겨 가입 없이 바로 실제 대화를 체험하게 한다 (횟수 제한은 store가 관리).
 */
export function createGuestPreview(
  db: PrismaClient,
  session: SessionOptions,
  llm: LlmAdapter = new MockAdapter(),
  temperature?: number,
): GuestDependencies {
  return {
    store: createGuestStore(db), session,
    chat: createConversationOrchestrator(llm, { contentLevel: 'standard', ...(temperature !== undefined ? { temperature } : {}) }),
  };
}
