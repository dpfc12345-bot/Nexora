/**
 * 브라우저 저장소 (개인 편의용: 새로고침해도 대화/설정 유지).
 * 사생활 보호 모드 등에서 접근이 막힐 수 있으므로 모든 접근을 try/catch로 감싼다.
 */
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패는 무시 (기능에는 영향 없음)
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 무시
  }
}
