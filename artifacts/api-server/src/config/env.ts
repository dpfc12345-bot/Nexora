import { EnvValidationError, createEnv } from '@nexora/env';
import type { z } from 'zod';
import {
  apiEnvSchema,
  conversationEnvSchema,
  llmEnvSchema,
  type ApiEnv,
  type ConversationEnv,
  type LlmEnv,
} from './env.schema';
import { loadApiEnvFile } from './load-env-file';
import { installOutputRedaction } from './redact-output';

/**
 * API 서버 환경변수 진입점.
 * 애플리케이션 코드는 process.env 대신 이 모듈의 함수만 사용한다.
 */
loadApiEnvFile();

function loadOrExit<T extends z.ZodObject>(scope: string, schema: T): Readonly<z.infer<T>> {
  try {
    return createEnv({ scope, schema, runtimeEnv: process.env });
  } catch (err) {
    if (err instanceof EnvValidationError) {
      console.error(
        `\n${err.message}\n\napps/api/.env.example을 참고해 apps/api/.env를 설정하세요.\n`,
      );
      process.exit(1);
    }
    throw err;
  }
}

let cachedApiEnv: Readonly<ApiEnv> | undefined;

/**
 * 서버 전체 환경변수 (첫 호출 시 검증).
 * 검증 직후 stdout/stderr 출력에서 비밀값 원문을 자동으로 가리는 방어선을 설치한다.
 */
export function getEnv(): Readonly<ApiEnv> {
  if (!cachedApiEnv) {
    cachedApiEnv = loadOrExit('api', apiEnvSchema) as Readonly<ApiEnv>;
    installOutputRedaction(cachedApiEnv);
  }
  return cachedApiEnv;
}

/** LLM 관련 환경변수만 검증 (llm:ping 처럼 DB/JWT 없이 LLM만 점검할 때). */
export function getLlmEnv(): Readonly<LlmEnv> {
  const env = loadOrExit('api:llm', llmEnvSchema);
  installOutputRedaction(env);
  return env;
}

/** LLM 설정 + AI_CONTENT_LEVEL (대화 테스트 스크립트용, 실제 서버와 같은 수위로 동작). */
export function getConversationEnv(): Readonly<ConversationEnv> {
  const env = loadOrExit('api:conversation', conversationEnvSchema);
  installOutputRedaction(env);
  return env;
}
