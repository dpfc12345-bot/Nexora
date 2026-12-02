import type { z } from 'zod';
import { findForbiddenClientKeys } from './client-safety';
import { EnvValidationError, type EnvIssue } from './errors';
import { hasUrlCredentials, isSensitiveKey, maskSecret, redactKnownSecrets } from './helpers';

type RuntimeEnv = Record<string, string | boolean | undefined>;

export interface CreateEnvOptions<T extends z.ZodObject> {
  /** 에러 메시지에 표시될 이름 (예: "api", "admin", "mobile") */
  scope: string;
  schema: T;
  runtimeEnv: RuntimeEnv;
  /** 빈 문자열("")을 미설정(undefined)으로 취급한다. 기본값 true. */
  emptyStringAsUndefined?: boolean;
}

function normalize(runtimeEnv: RuntimeEnv, emptyAsUndefined: boolean): RuntimeEnv {
  if (!emptyAsUndefined) return runtimeEnv;
  const out: RuntimeEnv = {};
  for (const [k, v] of Object.entries(runtimeEnv)) out[k] = v === '' ? undefined : v;
  return out;
}

/**
 * zod 이슈 → 출력용 이슈.
 * 기본 메시지에는 입력값이 들어가지 않지만, 커스텀 메시지(refine)나 향후 변경에 대비해
 * 입력된 민감값/URL 접속 정보가 메시지에 섞이면 가린다.
 */
function toIssues(error: z.ZodError, input: RuntimeEnv): EnvIssue[] {
  const secrets = Object.entries(input)
    .filter(([k, v]) => typeof v === 'string' && (isSensitiveKey(k) || hasUrlCredentials(v)))
    .map(([, v]) => v as string);
  return error.issues.map((issue) => ({
    key: issue.path.length ? issue.path.join('.') : '(root)',
    message: redactKnownSecrets(issue.message, secrets),
  }));
}

/**
 * 서버용 환경변수 검증.
 * - 스키마에 정의된 키만 추려서 파싱한다 (process.env 전체가 새어 나가지 않음).
 * - 실패 시 모든 문제를 모아 EnvValidationError를 던진다 (fail-fast).
 * - 결과 객체는 동결(freeze)되어 런타임에 변경할 수 없다.
 */
export function createEnv<T extends z.ZodObject>(
  options: CreateEnvOptions<T>,
): Readonly<z.infer<T>> {
  const { scope, schema, runtimeEnv, emptyStringAsUndefined = true } = options;
  const source = normalize(runtimeEnv, emptyStringAsUndefined);

  const picked: RuntimeEnv = {};
  for (const key of Object.keys(schema.shape)) picked[key] = source[key];

  const result = schema.safeParse(picked);
  if (!result.success) throw new EnvValidationError(scope, toIssues(result.error, picked));
  return Object.freeze(withRedactedOutput(result.data as Record<string, unknown>)) as z.infer<T>;
}

/**
 * console.log(env), JSON.stringify(env), util.inspect(env) 시 민감값이 가려지도록 한다.
 * (비열거 속성이라 Object.entries / 구조 분해 등 일반 사용에는 영향 없음)
 */
function withRedactedOutput(data: Record<string, unknown>): Record<string, unknown> {
  const redacted = () =>
    Object.fromEntries(
      Object.entries(data).map(([k, v]) => [
        k,
        isSensitiveKey(k) || (typeof v === 'string' && hasUrlCredentials(v))
          ? maskSecret(String(v ?? ''))
          : v,
      ]),
    );
  Object.defineProperty(data, 'toJSON', { value: redacted, enumerable: false });
  Object.defineProperty(data, Symbol.for('nodejs.util.inspect.custom'), {
    value: redacted,
    enumerable: false,
  });
  return data;
}

export interface CreateClientEnvOptions<T extends z.ZodObject> extends CreateEnvOptions<T> {
  /** 모든 키가 가져야 하는 접두사 (예: Vite는 "VITE_"). */
  requiredPrefix?: string;
}

/**
 * 클라이언트(모바일/Admin)용 환경변수 검증.
 * 서버용 검증에 더해, 스키마에 비밀값으로 보이는 키가 있으면 즉시 실패한다.
 */
export function createClientEnv<T extends z.ZodObject>(
  options: CreateClientEnvOptions<T>,
): Readonly<z.infer<T>> {
  const keys = Object.keys(options.schema.shape);
  const issues: EnvIssue[] = findForbiddenClientKeys(keys).map((key) => ({
    key,
    message: '비밀값으로 보이는 키는 클라이언트 env에 정의할 수 없습니다.',
  }));
  const prefix = options.requiredPrefix;
  if (prefix) {
    for (const key of keys) {
      if (!key.startsWith(prefix)) {
        issues.push({ key, message: `키는 "${prefix}"로 시작해야 합니다.` });
      }
    }
  }
  if (issues.length) throw new EnvValidationError(options.scope, issues);
  return createEnv(options);
}
