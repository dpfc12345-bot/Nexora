import { booleanString, commaList } from '@nexora/env';
import { z } from 'zod';

/**
 * NEXORA 사내 LLM 설정 (서버 전용, 절대 클라이언트로 노출 금지).
 * 엔드포인트 경로 / 호환 방식 / 스트리밍 여부가 확정되면 이 값들만 바꾸면 된다.
 */
export const llmEnvShape = {
  /** 사용할 어댑터: openai-compatible | mock (사양 확정 전 흐름 테스트용) */
  LLM_ADAPTER: z.enum(['openai-compatible', 'mock']).default('openai-compatible'),
  LLM_BASE_URL: z.url(),
  /** 요청 헤더: Authorization: Bearer <LLM_API_KEY> */
  LLM_API_KEY: z.string().min(1),
  /** 채팅 엔드포인트 경로 (BASE_URL 뒤에 붙음) */
  LLM_CHAT_ENDPOINT: z.string().startsWith('/').default('/v1/chat/completions'),
  LLM_MODEL: z.string().min(1),
  /** LLM 서버가 SSE 스트리밍을 지원하면 true */
  LLM_STREAMING: booleanString().default(false),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1024),
} as const;

/**
 * API 서버 환경변수 스키마.
 * 새 변수를 추가하면 반드시 apps/api/.env.example에도 추가할 것
 * (`pnpm check:env-example`이 CI에서 불일치를 잡아낸다).
 */
export const apiEnvShape = {
  // ── Runtime ─────────────────────────────
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /**
   * 바인딩 주소. 기본값 127.0.0.1 (같은 PC에서만 접근).
   * 사내 QA에서도 API는 Admin(Vite) 프록시 뒤에 있으므로 127.0.0.1을 유지한다.
   */
  HOST: z.union([z.ipv4(), z.literal('localhost')]).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CORS_ORIGINS: commaList().pipe(z.array(z.url())).default([]),

  // ── Database ────────────────────────────
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'postgresql:// 형식의 연결 문자열이어야 합니다.'),

  // ── Auth ────────────────────────────────
  JWT_ACCESS_SECRET: z.string().min(32, '최소 32자 이상이어야 합니다.'),
  JWT_REFRESH_SECRET: z.string().min(32, '최소 32자 이상이어야 합니다.'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),

  // ── NEXORA LLM ──────────────────────────
  ...llmEnvShape,

  // ── 사내 QA: LLM 채팅 테스트 엔드포인트 ──
  /** /v1/qa/chat 활성화 여부. production에서는 켤 수 없다. */
  QA_CHAT_ENABLED: booleanString().default(false),
  /** 클라이언트 IP당 분당 최대 요청 수 */
  QA_CHAT_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(20),
} as const;

/**
 * LLM_BASE_URL 에 채팅 경로까지 넣는 실수를 잡는다.
 * 예) BASE=https://host/robust/v1/chat/completions + ENDPOINT=/v1/chat/completions
 *     → https://host/robust/v1/chat/completions/v1/chat/completions (404)
 */
function checkLlmUrl(
  env: { LLM_BASE_URL: string; LLM_CHAT_ENDPOINT: string },
  ctx: z.RefinementCtx,
): void {
  const base = env.LLM_BASE_URL.replace(/\/+$/, '');
  const endpoint = env.LLM_CHAT_ENDPOINT.replace(/\/+$/, '');
  if (endpoint && base.endsWith(endpoint)) {
    ctx.addIssue({
      code: 'custom',
      path: ['LLM_BASE_URL'],
      message: `LLM_BASE_URL에 LLM_CHAT_ENDPOINT("${endpoint}")가 이미 포함되어 있어 경로가 중복됩니다. LLM_BASE_URL을 "${base.slice(0, -endpoint.length)}"로 설정하세요.`,
    });
  }
}

export const llmEnvSchema = z.object(llmEnvShape).superRefine(checkLlmUrl);
export type LlmEnv = z.infer<typeof llmEnvSchema>;

export const apiEnvSchema = z.object(apiEnvShape).superRefine((env, ctx) => {
  checkLlmUrl(env, ctx);
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_ACCESS_SECRET과 달라야 합니다.',
    });
  }
  if (env.NODE_ENV === 'production') {
    if (!env.LLM_BASE_URL.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_BASE_URL'],
        message: 'production에서는 https만 허용됩니다.',
      });
    }
    if (env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'production에서는 허용 Origin을 명시해야 합니다.',
      });
    }
    if (env.QA_CHAT_ENABLED) {
      ctx.addIssue({
        code: 'custom',
        path: ['QA_CHAT_ENABLED'],
        message: 'production에서는 QA 채팅 엔드포인트를 켤 수 없습니다.',
      });
    }
    if (env.LLM_ADAPTER === 'mock') {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_ADAPTER'],
        message: 'production에서는 mock 어댑터를 사용할 수 없습니다.',
      });
    }
  }
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
