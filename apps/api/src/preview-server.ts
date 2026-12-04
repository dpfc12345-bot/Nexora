import { MockAdapter } from './ai/adapters/mock';
import { createApp } from './http/app';

/**
 * 프런트엔드 전용 미리보기. 실제 서버의 env 로더/LLM 팩토리를 사용하지 않는다.
 * DB, JWT, 사내 LLM 비밀값이 필요 없으며 외부 LLM으로 요청할 경로가 없다.
 */
const app = createApp({
  env: {
    NODE_ENV: 'development',
    QA_CHAT_ENABLED: true,
    QA_CHAT_RATE_LIMIT_PER_MIN: 60,
    AI_CONTENT_LEVEL: 'standard',
    AVATAR_MODE: 'mock',
    AVATAR_PROVIDER: 'none',
  },
  llm: new MockAdapter(),
});

const server = app.listen(4100, '127.0.0.1', () => {
  console.log('[preview] Mock API on 127.0.0.1:4100 — no internal LLM or database connection');
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error('[preview] Server failed:', err.message);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
