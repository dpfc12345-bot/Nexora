import express, { type Express } from 'express';
import type { LlmAdapter } from '../ai';
import type { ApiEnv } from '../config/env.schema';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import { avatarRouter } from '../avatar/routes';
import { UsageLedger } from '../avatar/usage-ledger';
import type { AuthDependencies } from '../auth/dependencies';
import { errorHandler, internalNetworkOnly, notFound, rateLimitPerMinute } from './middleware';
import { authRouter } from './routes/auth';
import { discoveryRouter, swipeRouter } from './routes/discovery';
import { preferencesRouter } from './routes/preferences';
import { audienceRouter } from './routes/audience';
import { qaChatRouter } from './routes/qa-chat';
import { guestRouter } from './routes/guest';
import type { GuestDependencies } from '../guest/dependencies';
import { peopleRouter } from './routes/people';
import type { PeopleStore } from '../people/store';

export interface AppDeps {
  env: Pick<ApiEnv, 'NODE_ENV' | 'QA_CHAT_ENABLED' | 'QA_CHAT_RATE_LIMIT_PER_MIN'> &
    Partial<
      Pick<
        ApiEnv,
        | 'AI_CONTENT_LEVEL'
        | 'AVATAR_MODE'
        | 'AVATAR_PROVIDER'
        | 'AVATAR_SESSION_MAX_SECONDS'
        | 'AVATAR_DAILY_MAX_SECONDS'
        | 'QA_ADMIN_TOKEN'
      >
    >;
  llm: LlmAdapter;
  auth?: AuthDependencies;
  guestPreview?: GuestDependencies;
  people?: PeopleStore;
  /** Avatar 사용량 JSONL 로그 경로 (없으면 메모리만) */
  avatarUsageLogFile?: string;
}

export function createApp({ env, llm, auth, guestPreview, people, avatarUsageLogFile }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // X-Forwarded-* 헤더는 신뢰하지 않는다 (사내 전용, 프록시는 같은 PC의 Vite 뿐).
  app.set('trust proxy', false);

  app.use(internalNetworkOnly);
  app.use(express.json({ limit: '64kb' }));
  if (guestPreview) app.use('/v1/guest', guestRouter(guestPreview));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV, llm: { adapter: llm.name, model: llm.model } });
  });

  if (auth) {
    app.use('/v1/auth', authRouter(auth));
    app.use('/v1/discovery', discoveryRouter(auth));
    app.use('/v1/me/swipes', swipeRouter(auth));
    app.use('/v1/me/preferences', preferencesRouter(auth));
    app.use('/v1/me/audience', audienceRouter(auth));
    if (people) app.use('/v1/people', peopleRouter(auth, people));
  }

  if (env.QA_CHAT_ENABLED) {
    // 모든 채팅은 Conversation Orchestrator(페르소나/행동/안전/Critic)를 거친다.
    app.use(
      '/v1/qa/chat',
      qaChatRouter(
        createConversationOrchestrator(llm, { contentLevel: env.AI_CONTENT_LEVEL }),
        env.QA_CHAT_RATE_LIMIT_PER_MIN,
      ),
    );

    // Avatar/Voice 세션·사용량 (Nora 1명, 기본 mock = 비용 0)
    const ledger = new UsageLedger({
      sessionMaxSeconds: env.AVATAR_SESSION_MAX_SECONDS ?? 300,
      dailyMaxSeconds: env.AVATAR_DAILY_MAX_SECONDS ?? 3600,
      logFile: avatarUsageLogFile,
    });
    app.use(
      '/v1/qa/avatar',
      rateLimitPerMinute(120),
      avatarRouter(ledger, {
        mode: env.AVATAR_MODE ?? 'mock',
        provider: env.AVATAR_PROVIDER ?? 'none',
        estUsdPerMinute: 0, // 업체 승인 후 해당 업체 단가로 설정
        adminToken: env.QA_ADMIN_TOKEN,
      }),
    );
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
