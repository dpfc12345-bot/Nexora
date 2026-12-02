import { createClientEnv } from '@nexora/env';
import { SUPPORTED_LOCALES } from '@nexora/i18n';
import { z } from 'zod';

/**
 * 모바일 앱 환경변수 스키마.
 * 앱 번들(APK/IPA)은 디컴파일이 가능하므로 여기에 있는 값은 모두 "공개"로 간주한다.
 * LLM API Key 등 비밀값은 절대 넣지 않는다 — LLM은 반드시 API 서버를 경유한다.
 */
export const mobileEnvSchema = z.object({
  API_BASE_URL: z.url(),
  DEFAULT_LOCALE: z.enum(SUPPORTED_LOCALES).default('en'),
});

export type MobileEnv = z.infer<typeof mobileEnvSchema>;

/**
 * RN 프로젝트 생성 후 react-native-config 등에서 읽은 값을 넘겨 호출한다.
 *   import Config from 'react-native-config';
 *   export const env = parseMobileEnv(Config);
 */
export function parseMobileEnv(
  runtimeEnv: Record<string, string | undefined>,
): Readonly<MobileEnv> {
  return createClientEnv({ scope: 'mobile', schema: mobileEnvSchema, runtimeEnv });
}
