import { z } from 'zod';

/** "a,b , c" → ["a", "b", "c"] */
export const commaList = () =>
  z.string().transform((s) =>
    s
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  );

/** "true" | "false" | "1" | "0" → boolean */
export const booleanString = () =>
  z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

/**
 * 민감값 출력용 마스킹. 값의 어떤 글자도 노출하지 않고 설정 여부/길이만 보여준다.
 *   "" → "(empty)",  "sk-abc…" → "********(len 32)"
 */
export function maskSecret(value: string | undefined | null): string {
  if (!value) return '(empty)';
  return `********(len ${value.length})`;
}

/**
 * 이름만으로 민감값으로 간주하는 env 키 패턴.
 * - TOKEN은 단어 단위로만 (LLM_MAX_OUTPUT_TOKENS 같은 설정값 오탐 방지)
 * - DB 접속 문자열(DATABASE_URL, *_DSN, CONNECTION_STRING)은 사용자명·호스트·DB명까지 통째로 민감값
 */
const SENSITIVE_KEY =
  /SECRET|PASSWORD|PASSWD|PRIVATE|CREDENTIAL|(^|_)TOKEN($|_)|(^|_)KEY($|_)|(^|_)DSN$|DATABASE_URL|CONNECTION_STRING/i;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

/** scheme://user:password@host 형태(접속 정보 포함 URL)인지 */
export function hasUrlCredentials(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+:[^@\s]+@/i.test(value.trim());
}

/** 텍스트 안의 모든 URL 접속 정보를 가린다: postgresql://user:pw@host → postgresql://****@host */
export function redactUrlCredentials(value: string): string {
  return value.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^:/@\s]+:[^@\s]+@/gi, '$1****@');
}

/**
 * env 값을 로그에 안전한 형태로 변환한다.
 * 민감 키이거나 접속 정보가 들어 있는 값은 어떤 글자도 출력하지 않는다.
 */
export function redactEnvValue(key: string, value: unknown): string {
  if (isSensitiveKey(key)) return maskSecret(value == null ? '' : String(value));
  if (typeof value === 'string' && hasUrlCredentials(value)) return maskSecret(value);
  return JSON.stringify(value);
}

/**
 * 임의의 텍스트(오류 메시지 등)에서 주어진 비밀값과 URL 접속 정보를 가린다.
 * 6자 미만 값은 일반 단어를 잘못 가릴 수 있어 제외한다.
 */
export function redactKnownSecrets(text: string, secrets: Iterable<string>): string {
  let out = text;
  const sorted = [...secrets].filter((s) => s.length >= 6).sort((a, b) => b.length - a.length);
  for (const s of sorted) if (out.includes(s)) out = out.split(s).join('[REDACTED]');
  return redactUrlCredentials(out);
}
