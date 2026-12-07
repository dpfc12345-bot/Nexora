import { createClientEnv } from '@nexora/env';
import { SUPPORTED_LOCALES } from '@nexora/i18n';
import { z } from 'zod';

/**
 * Admin 웹 (브라우저 번들) 환경변수.
 * VITE_ 로 시작하는 값은 브라우저에 그대로 포함된다 → 공개 가능한 값만 정의할 것.
 * 비밀값처럼 보이는 키(SECRET/KEY/TOKEN/LLM 등)는 createClientEnv가 거부한다.
 */
export const env = createClientEnv({
  scope: 'admin',
  requiredPrefix: 'VITE_',
  schema: z.object({
    /** 기본값 "/api": Vite 프록시를 통해 같은 Origin으로 호출 (LAN IP 하드코딩 금지) */
    VITE_API_BASE_URL: z
      .string()
      .regex(/^(\/[\w-]*|https?:\/\/.+)$/, '"/api" 같은 상대 경로 또는 http(s) URL이어야 합니다.')
      .default('/api'),
    VITE_DEFAULT_LOCALE: z.enum(SUPPORTED_LOCALES).default('en'),
  }),
  runtimeEnv: import.meta.env,
});
