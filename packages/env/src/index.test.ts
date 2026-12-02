import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  EnvValidationError,
  createClientEnv,
  createEnv,
  findForbiddenClientKeys,
  parseDotenv,
} from './index';

const schema = z.object({
  PORT: z.coerce.number().int().default(4000),
  API_URL: z.url(),
});

describe('createEnv', () => {
  it('parses, applies defaults, and drops unrelated keys', () => {
    const env = createEnv({
      scope: 't',
      schema,
      runtimeEnv: { API_URL: 'https://x.io', OTHER: '1' },
    });
    expect(env).toEqual({ PORT: 4000, API_URL: 'https://x.io' });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('treats empty strings as missing and reports every issue', () => {
    let caught: unknown;
    try {
      createEnv({ scope: 't', schema, runtimeEnv: { API_URL: '', PORT: 'abc' } });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EnvValidationError);
    const keys = (caught as EnvValidationError).issues.map((i) => i.key).sort();
    expect(keys).toEqual(['API_URL', 'PORT']);
  });
});

describe('createClientEnv', () => {
  it('rejects secret-looking keys in client schemas', () => {
    const bad = z.object({ VITE_API_BASE_URL: z.string(), VITE_LLM_API_KEY: z.string() });
    expect(() =>
      createClientEnv({ scope: 'admin', schema: bad, runtimeEnv: {}, requiredPrefix: 'VITE_' }),
    ).toThrow(/VITE_LLM_API_KEY/);
  });

  it('enforces the required prefix', () => {
    const bad = z.object({ API_BASE_URL: z.string() });
    expect(() =>
      createClientEnv({ scope: 'admin', schema: bad, runtimeEnv: {}, requiredPrefix: 'VITE_' }),
    ).toThrow(/VITE_/);
  });
});

describe('findForbiddenClientKeys', () => {
  it('flags secrets but allows public URLs', () => {
    expect(
      findForbiddenClientKeys([
        'API_BASE_URL',
        'VITE_API_BASE_URL',
        'DEFAULT_LOCALE',
        'JWT_ACCESS_SECRET',
        'LLM_API_KEY',
        'ACCESS_TOKEN',
        'DATABASE_URL',
        'KEY',
      ]),
    ).toEqual(['JWT_ACCESS_SECRET', 'LLM_API_KEY', 'ACCESS_TOKEN', 'DATABASE_URL', 'KEY']);
  });
});

describe('parseDotenv', () => {
  it('handles comments, quotes, export prefixes, and trailing comments', () => {
    const parsed = parseDotenv(
      ['# c', 'A=1', 'export B="two words"', "C='x#y'", 'D=val # note', 'bad line'].join('\n'),
    );
    expect(parsed).toEqual({ A: '1', B: 'two words', C: 'x#y', D: 'val' });
  });
});
