/**
 * 클라이언트(모바일 앱 / Admin 웹) 번들에 포함되면 안 되는 키 패턴.
 * 클라이언트 env 값은 빌드 결과물에 그대로 들어가므로 "공개되어도 되는 값"만 허용된다.
 */
export const FORBIDDEN_CLIENT_KEY_PATTERNS: readonly RegExp[] = [
  /SECRET/i,
  /PASSWORD|PASSWD/i,
  /PRIVATE/i,
  /TOKEN/i,
  /CREDENTIAL/i,
  /(^|_)KEY($|_)/i,
  /DATABASE_URL/i,
  /LLM/i,
];

export function findForbiddenClientKeys(keys: Iterable<string>): string[] {
  const hits: string[] = [];
  for (const key of keys) {
    if (FORBIDDEN_CLIENT_KEY_PATTERNS.some((re) => re.test(key))) hits.push(key);
  }
  return hits;
}
