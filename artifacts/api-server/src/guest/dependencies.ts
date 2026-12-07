import type { PrismaClient } from '@nexora/db';
import { MockAdapter } from '../ai/adapters/mock';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import type { SessionOptions } from '../auth/session';
import { createGuestStore, type GuestStore } from './store';

export type GuestDependencies = {
  store: GuestStore;
  session: SessionOptions;
  chat: ReturnType<typeof createConversationOrchestrator>;
};

/** Explicit mock-only preview opt-in. Never uses the internal LLM factory. */
export function createGuestPreview(db: PrismaClient, session: SessionOptions): GuestDependencies {
  return {
    store: createGuestStore(db), session,
    chat: createConversationOrchestrator(new MockAdapter(), { contentLevel: 'standard' }),
  };
}
