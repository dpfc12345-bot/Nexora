import { MockAdapter } from './ai/adapters/mock';
import { getAuthEnv } from './config/auth-env';
import { createDbClient } from '@nexora/db';
import { createAuthStore } from './auth/store';
import { createApp } from './http/app';
import { createGuestPreview } from './guest/dependencies';
import { createPeopleStore } from './people/store';

/**
 * 프런트엔드 전용 미리보기. 실제 서버의 env 로더/LLM 팩토리를 사용하지 않는다.
 * Standard PostgreSQL is accessed through Prisma; the LLM remains mock-only.
 */
const authEnv = getAuthEnv();
const prisma = createDbClient(authEnv.DATABASE_URL);
const app = createApp({
  people: createPeopleStore(prisma),
  guestPreview: createGuestPreview(prisma, { secret: authEnv.SESSION_SECRET, secure: false }),
  env: {
    NODE_ENV: 'development',
    QA_CHAT_ENABLED: true,
    QA_CHAT_RATE_LIMIT_PER_MIN: 60,
    AI_CONTENT_LEVEL: 'standard',
    AVATAR_MODE: 'mock',
    AVATAR_PROVIDER: 'none',
  },
  llm: new MockAdapter(),
  auth: {
    store: createAuthStore(prisma),
    session: { secret: authEnv.SESSION_SECRET, secure: false },
  },
});

const server = app.listen(4100, '127.0.0.1', () => {
  console.log('[preview] Mock LLM + Prisma auth API on 127.0.0.1:4100');
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error('[preview] Server failed:', err.message);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
