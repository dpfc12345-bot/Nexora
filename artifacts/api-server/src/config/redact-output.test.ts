import { inspect } from 'node:util';
import { createEnv, maskSecret, redactEnvValue } from '@nexora/env';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { redactSecretText } from '../ai/adapters/openai-compatible';
import { LlmError } from '../ai/errors';
import { collectSecrets, redactText } from './redact-output';

const FAKE_KEY = 'fake-llm-key-0123456789abcdef';
const FAKE_JWT = 'fake-jwt-secret-0123456789abcdefghijkl';
const env = {
  LLM_API_KEY: FAKE_KEY,
  JWT_ACCESS_SECRET: FAKE_JWT,
  DATABASE_URL: 'postgresql://nexora:db-pass-123456@localhost:5432/nexora',
  LLM_MODEL: 'weave-pro',
  LLM_MAX_OUTPUT_TOKENS: 1024,
};

describe('maskSecret / redactEnvValue', () => {
  it('never reveals any character of the secret', () => {
    const masked = maskSecret(FAKE_KEY);
    expect(masked).toBe(`********(len ${FAKE_KEY.length})`);
    for (const part of [FAKE_KEY.slice(0, 4), FAKE_KEY.slice(-4)])
      expect(masked).not.toContain(part);
  });

  it('masks sensitive keys and URL passwords, keeps normal values', () => {
    expect(redactEnvValue('LLM_API_KEY', FAKE_KEY)).not.toContain('fake');
    expect(redactEnvValue('JWT_REFRESH_SECRET', FAKE_JWT)).not.toContain('fake');
    // DB URL은 사용자명/호스트/DB명까지 통째로 가린다
    expect(redactEnvValue('DATABASE_URL', env.DATABASE_URL)).toBe(
      `********(len ${env.DATABASE_URL.length})`,
    );
    // 키 이름이 민감하지 않아도 접속 정보가 든 URL이면 가린다
    expect(redactEnvValue('REDIS_URL', 'redis://user:redis-pass-1234@cache:6379')).toMatch(
      /^\*{8}\(len \d+\)$/,
    );
    expect(redactEnvValue('LLM_MAX_OUTPUT_TOKENS', 1024)).toBe('1024');
    expect(redactEnvValue('LLM_MODEL', 'weave-pro')).toBe('"weave-pro"');
  });
});

describe('env object printing', () => {
  const parsed = createEnv({
    scope: 't',
    schema: z.object({ LLM_API_KEY: z.string(), LLM_MODEL: z.string() }),
    runtimeEnv: { LLM_API_KEY: FAKE_KEY, LLM_MODEL: 'weave-pro' },
  });

  it('console.log / util.inspect / JSON.stringify do not show secrets', () => {
    expect(inspect(parsed)).not.toContain(FAKE_KEY);
    expect(JSON.stringify(parsed)).not.toContain(FAKE_KEY);
    expect(`${JSON.stringify({ nested: parsed })}`).not.toContain(FAKE_KEY);
    expect(inspect(parsed)).toContain('weave-pro');
  });

  it('values are still usable in code', () => {
    expect(parsed.LLM_API_KEY).toBe(FAKE_KEY);
    expect(Object.keys(parsed)).toEqual(['LLM_API_KEY', 'LLM_MODEL']);
  });
});

describe('output redaction (stdout/stderr last line of defense)', () => {
  const secrets = collectSecrets(env);

  it('collects sensitive values and URL passwords only', () => {
    expect(secrets).toContain(FAKE_KEY);
    expect(secrets).toContain(FAKE_JWT);
    expect(secrets).toContain('db-pass-123456');
    expect(secrets).not.toContain('weave-pro');
  });

  it('redacts secrets inside arbitrary text, errors and stack traces', () => {
    const err = new Error(`request failed with key=${FAKE_KEY}`, { cause: { jwt: FAKE_JWT } });
    const text = inspect(err, { depth: 5 });
    const out = redactText(text, secrets);
    expect(out).not.toContain(FAKE_KEY);
    expect(out).not.toContain(FAKE_JWT);
    expect(out).toContain('[REDACTED]');
  });

  it('redacts any Bearer token even if not in env', () => {
    // 가짜 토큰 (테스트용) secret-scan:allow
    const header = 'Authorization: Bearer abcdefghijklmnop1234'; // secret-scan:allow
    expect(redactText(header, [])).toBe('Authorization: Bearer [REDACTED]');
  });
});

describe('LLM error bodies', () => {
  it('redacts echoed Authorization headers and the key itself', () => {
    const body = `{"error":"bad","headers":{"authorization":"Bearer ${FAKE_KEY}"},"k":"${FAKE_KEY}"}`;
    const out = redactSecretText(body, FAKE_KEY);
    expect(out).not.toContain(FAKE_KEY);
    expect(out).toContain('Bearer [REDACTED]');
  });

  it('error hint for 404 points to URL configuration', () => {
    expect(new LlmError('not_found', 'x', 404).hint).toContain('LLM_BASE_URL');
  });
});
