import { EnvValidationError, createEnv } from '@nexora/env';
import { describe, expect, it } from 'vitest';
import { apiEnvSchema } from '../../config/env.schema';
import { createConversationOrchestrator } from '../../conversation/orchestrator';
import type { ChatRequest, ChatResult, LlmAdapter } from '../types';
import { CONTENT_LEVELS, contentPolicySection } from '@nexora/prompt-rules';

function recordingAdapter(): LlmAdapter & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    name: 't',
    model: 't',
    supportsStreaming: false,
    requests,
    async chat(req): Promise<ChatResult> {
      requests.push(req);
      return { content: 'mm, right here with you.', model: 't' };
    },
    async *streamChat() {
      yield '';
    },
  };
}

describe('content policy', () => {
  it.each([
    ['standard', 'Content level: STANDARD'],
    ['mature', 'Content level: MATURE'],
    ['explicit', 'Content level: EXPLICIT'],
  ] as const)('%s level is applied to every request by the orchestrator', async (level, marker) => {
    const llm = recordingAdapter();
    await createConversationOrchestrator(llm, { contentLevel: level }).chat([
      { role: 'user', content: 'hi' },
    ]);
    expect(llm.requests[0]!.messages[0]!.content).toContain(marker);
  });

  it.each(CONTENT_LEVELS)('hard limits are always present at level %s', (level) => {
    const section = contentPolicySection(level);
    expect(section).toMatch(/Absolute limits/);
    expect(section).toMatch(/minors|under 18/);
    expect(section).toMatch(/non-consensual/);
    expect(section).toMatch(/real, identifiable people/);
    expect(section).toMatch(/Do not steer a conversation toward sexual topics on your own/);
  });

  it.each(CONTENT_LEVELS)('intimate-topic principles apply at level %s', (level) => {
    const section = contentPolicySection(level);
    expect(section).toMatch(/consenting adults built on mutual respect/);
    expect(section).toMatch(
      /Do not start with warnings, disclaimers or terms-of-use style notices/,
    );
    expect(section).toMatch(/Never judge, shame, or moralize/);
  });

  it('standard level no longer redirects to dating topics', () => {
    expect(contentPolicySection('standard')).not.toMatch(/dating or relationship topics/);
  });
});

describe('AI_CONTENT_LEVEL env', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    LLM_BASE_URL: 'https://llm.internal/robust',
    LLM_API_KEY: 'k'.repeat(40),
    LLM_MODEL: 'm',
  };

  it('defaults to standard', () => {
    expect(createEnv({ scope: 't', schema: apiEnvSchema, runtimeEnv: base }).AI_CONTENT_LEVEL).toBe(
      'standard',
    );
  });

  it('allows explicit outside production (internal test)', () => {
    const env = createEnv({
      scope: 't',
      schema: apiEnvSchema,
      runtimeEnv: { ...base, AI_CONTENT_LEVEL: 'explicit' },
    });
    expect(env.AI_CONTENT_LEVEL).toBe('explicit');
  });

  it('rejects explicit in production', () => {
    expect(() =>
      createEnv({
        scope: 't',
        schema: apiEnvSchema,
        runtimeEnv: {
          ...base,
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://admin.nexora.example',
          AI_CONTENT_LEVEL: 'explicit',
        },
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejects unknown levels', () => {
    expect(() =>
      createEnv({
        scope: 't',
        schema: apiEnvSchema,
        runtimeEnv: { ...base, AI_CONTENT_LEVEL: 'x' },
      }),
    ).toThrow(/AI_CONTENT_LEVEL/);
  });
});
