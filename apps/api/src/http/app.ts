import express, { type Express } from 'express';
import type { LlmAdapter } from '../ai';
import { createChatService } from '../ai/chat-service';
import type { ApiEnv } from '../config/env.schema';
import { errorHandler, internalNetworkOnly, notFound } from './middleware';
import { qaChatRouter } from './routes/qa-chat';

export interface AppDeps {
  env: Pick<ApiEnv, 'NODE_ENV' | 'QA_CHAT_ENABLED' | 'QA_CHAT_RATE_LIMIT_PER_MIN'>;
  llm: LlmAdapter;
}

export function createApp({ env, llm }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // X-Forwarded-* 헤더는 신뢰하지 않는다 (사내 전용, 프록시는 같은 PC의 Vite 뿐).
  app.set('trust proxy', false);

  app.use(internalNetworkOnly);
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV, llm: { adapter: llm.name, model: llm.model } });
  });

  if (env.QA_CHAT_ENABLED) {
    // 모든 채팅은 NEXORA 시스템 프롬프트(정체성/규칙/페르소나)를 거친다.
    app.use('/v1/qa/chat', qaChatRouter(createChatService(llm), env.QA_CHAT_RATE_LIMIT_PER_MIN));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
