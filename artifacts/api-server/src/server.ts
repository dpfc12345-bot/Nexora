import { fileURLToPath } from 'node:url';
import { createLlmAdapter } from './ai';
import { getAuthEnv } from './config/auth-env';
import { getEnv } from './config/env';
import { createApp } from './http/app';
import { createPeopleStore } from './people/store';
import { isLoopbackHost } from '@nexora/shared';
import { createDbClient } from '@nexora/db';
import { createAuthStore } from './auth/store';

const env = getEnv();
const authEnv = getAuthEnv();
const prisma = createDbClient(authEnv.DATABASE_URL);
const llm = createLlmAdapter(env);
const app = createApp({
  people: createPeopleStore(prisma),
  env,
  llm,
  auth: {
    store: createAuthStore(prisma),
    session: { secret: authEnv.SESSION_SECRET, secure: env.NODE_ENV === 'production' },
  },
  avatarUsageLogFile: fileURLToPath(new URL('../var/avatar-usage.jsonl', import.meta.url)),
});

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`[api] listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`);
  console.log(
    `[api] llm adapter=${llm.name} model=${llm.model} streaming=${llm.supportsStreaming}`,
  );
  console.log(
    `[api] qa chat endpoint ${env.QA_CHAT_ENABLED ? 'ENABLED → /v1/qa/chat' : 'disabled'} · AI content level: ${env.AI_CONTENT_LEVEL}`,
  );
  if (!isLoopbackHost(env.HOST)) {
    console.warn(
      `[api] ⚠ HOST=${env.HOST}: 같은 네트워크의 다른 기기에서 API에 직접 접근할 수 있습니다. ` +
        '사내 QA는 Admin(Vite) 프록시를 사용하므로 보통 127.0.0.1이면 충분합니다.',
    );
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') console.error(`[api] 포트 ${env.PORT}이(가) 이미 사용 중입니다.`);
  else console.error('[api] server error', err);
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
