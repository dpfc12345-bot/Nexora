import { createEnv } from '@nexora/env';
import { z } from 'zod';
import { loadApiEnvFile } from './load-env-file';

const authEnvSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
  SESSION_SECRET: z.string().min(32),
});

export type AuthEnv = z.infer<typeof authEnvSchema>;

/** Portable auth/database configuration used by both the normal API and the mock-LLM preview. */
export function getAuthEnv(): Readonly<AuthEnv> {
  loadApiEnvFile();
  return createEnv({
    scope: 'api:auth',
    schema: authEnvSchema,
    runtimeEnv: process.env,
  });
}
