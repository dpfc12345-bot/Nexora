/**
 * 프로세스 출력(stdout/stderr) 최종 방어선.
 * 코드 어딘가에서 실수로 env 객체나 에러(cause 포함)를 통째로 출력해도
 * 실제 비밀값 원문이 콘솔/로그 파일에 남지 않도록 [REDACTED]로 치환한다.
 * console.*, 처리되지 않은 예외 스택 등 Node가 쓰는 모든 출력이 대상이다.
 */
import { hasUrlCredentials, isSensitiveKey, redactUrlCredentials } from '@nexora/env';

const MIN_SECRET_LENGTH = 6; // 너무 짧은 값은 일반 텍스트를 잘못 가릴 수 있어 제외
// URL 속 비밀번호는 단독 치환 시 일반 단어(예: 로컬 기본값 "nexora")까지 가릴 수 있어 8자 이상만.
// (URL 전체 값은 위에서 통째로 치환되고, 텍스트 속 user:pw@ 패턴은 redactText가 별도로 가린다.)
const MIN_URL_PASSWORD_LENGTH = 8;
let installed = false;

/** env 객체에서 민감한 키의 값(+ URL 안의 비밀번호)을 모은다. */
export function collectSecrets(env: Readonly<Record<string, unknown>>): string[] {
  const secrets = new Set<string>();
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string' || !value) continue;
    if (isSensitiveKey(key) || hasUrlCredentials(value)) secrets.add(value);
    const pw = /^[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+:([^@\s]+)@/i.exec(value)?.[1];
    if (pw && pw.length >= MIN_URL_PASSWORD_LENGTH) {
      secrets.add(pw);
      try {
        secrets.add(decodeURIComponent(pw));
      } catch {
        // 잘못된 인코딩은 무시
      }
    }
  }
  // 긴 값부터 치환해야 부분 문자열 문제가 없다.
  return [...secrets]
    .filter((s) => s.length >= MIN_SECRET_LENGTH)
    .sort((a, b) => b.length - a.length);
}

export function redactText(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const s of secrets) if (out.includes(s)) out = out.split(s).join('[REDACTED]');
  // env에 없던 접속 정보 URL(user:pw@)과 Bearer 토큰도 가린다.
  out = redactUrlCredentials(out);
  return out.replace(/(\bBearer\s+)(?!\[REDACTED\])[A-Za-z0-9._~+/=-]{8,}/g, '$1[REDACTED]');
}

export function installOutputRedaction(env: Readonly<Record<string, unknown>>): void {
  if (installed) return;
  installed = true;
  const secrets = collectSecrets(env);
  for (const stream of [process.stdout, process.stderr]) {
    const original = stream.write.bind(stream) as (...args: unknown[]) => boolean;
    stream.write = ((chunk: unknown, ...rest: unknown[]) => {
      if (typeof chunk === 'string') return original(redactText(chunk, secrets), ...rest);
      if (chunk instanceof Uint8Array) {
        return original(redactText(Buffer.from(chunk).toString('utf8'), secrets), ...rest);
      }
      return original(chunk, ...rest);
    }) as typeof stream.write;
  }
}
