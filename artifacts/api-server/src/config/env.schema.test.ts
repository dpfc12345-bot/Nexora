import { EnvValidationError, createEnv } from '@nexora/env';
import { describe, expect, it } from 'vitest';
import { llmEnvSchema } from './env.schema';

const base = {
  LLM_BASE_URL: 'https://llm.internal/robust',
  LLM_API_KEY: 'k'.repeat(40),
  LLM_MODEL: 'm',
  LLM_CHAT_ENDPOINT: '/v1/chat/completions',
};

describe('llmEnvSchema', () => {
  it('accepts base URL + endpoint', () => {
    expect(createEnv({ scope: 't', schema: llmEnvSchema, runtimeEnv: base }).LLM_BASE_URL).toBe(
      base.LLM_BASE_URL,
    );
  });

  it('rejects a base URL that already contains the chat endpoint (duplicate path → 404)', () => {
    const run = () =>
      createEnv({
        scope: 't',
        schema: llmEnvSchema,
        runtimeEnv: { ...base, LLM_BASE_URL: 'https://llm.internal/robust/v1/chat/completions/' },
      });
    expect(run).toThrow(EnvValidationError);
    expect(run).toThrow('"https://llm.internal/robust"로 설정하세요');
  });

  it('masks DB URL credentials and secrets even when they appear in a custom error message', async () => {
    const { apiEnvSchema } = await import('./env.schema');
    const dbUrl = 'postgresql://admin:Sup3rS3cretPw!@db.internal:5432/nexora';
    const jwt = 'short-jwt';
    let message = '';
    try {
      createEnv({
        scope: 't',
        schema: apiEnvSchema,
        runtimeEnv: {
          ...base,
          DATABASE_URL: dbUrl,
          JWT_ACCESS_SECRET: jwt,
          JWT_REFRESH_SECRET: jwt,
          // 커스텀 메시지에 BASE_URL이 인용되는 경로를 유도 (경로 중복)
          LLM_BASE_URL: 'https://u:Sup3rS3cretPw!@llm.internal/robust/v1/chat/completions',
        },
      });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('JWT_ACCESS_SECRET');
    expect(message).not.toContain('Sup3rS3cretPw!');
    expect(message).not.toContain(jwt);
    expect(message).not.toContain('admin:');
  });

  it('never includes secret values in validation errors', () => {
    const secret = 'super-secret-value-1234567890';
    let message = '';
    try {
      createEnv({
        scope: 't',
        schema: llmEnvSchema,
        runtimeEnv: { ...base, LLM_API_KEY: secret, LLM_BASE_URL: `not-a-url-${secret}` },
      });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('LLM_BASE_URL');
    expect(message).not.toContain(secret);
  });
});
