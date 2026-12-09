import { env } from '../config/env';

/** 어드민 API 호출 도우미. 세션은 API의 HttpOnly 쿠키에 있다 (같은 Origin /api 프록시). */

const BASE = env.VITE_API_BASE_URL.replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly serverMessage: string,
  ) {
    super(koreanError(code, serverMessage, status));
  }
}

/** 서버 오류 코드를 운영자가 이해하기 쉬운 한국어 문장으로 */
export function koreanError(code: string, message: string, status: number): string {
  switch (code) {
    case 'UNAUTHENTICATED':
      return '로그인이 필요해요. 다시 로그인해 주세요.';
    case 'NOT_ADMIN':
      return '관리자 계정이 아니에요. 관리자 권한이 있는 계정으로 로그인해 주세요.';
    case 'INVALID_LOGIN':
      return '이메일 또는 비밀번호가 맞지 않아요.';
    case 'INVALID_CREDENTIALS':
      return '이메일과 비밀번호를 확인해 주세요.';
    case 'ACCOUNT_SUSPENDED':
      return '정지된 계정이에요.';
    case 'SELF_LOCKOUT':
      return '내 계정의 관리자 권한을 해제하거나 내 계정을 정지할 수는 없어요.';
    case 'LAST_ADMIN':
      return '활성 관리자가 최소 1명은 남아 있어야 해요. 다른 관리자를 먼저 지정해 주세요.';
    case 'WORLD_IN_USE': {
      const n = /(\d+)/.exec(message)?.[1];
      return `이 세계관에 속한 캐릭터${n ? ` ${n}명` : ''}이 있어 삭제할 수 없어요. 캐릭터의 세계관을 먼저 바꿔 주세요.`;
    }
    case 'INVALID_ID':
      return 'ID는 영어 소문자·숫자·-·_ 만 쓸 수 있고, my- 로 시작할 수 없어요.';
    case 'ID_MISMATCH':
      return 'ID가 주소와 맞지 않아요. 페이지를 새로고침해 주세요.';
    case 'INVALID_CHARACTER':
    case 'INVALID_WORLD':
    case 'INVALID_SETTING':
      return `입력값을 확인해 주세요. (${message})`;
    case 'INVALID_AMOUNT':
      return '0이 아닌 정수 금액과 사유를 입력해 주세요.';
    case 'NOT_FOUND':
      return '대상을 찾을 수 없어요. 이미 삭제되었을 수 있어요.';
    case 'UNSUPPORTED_FILE':
      return 'PNG·JPEG·WebP 이미지 또는 MP4 영상만 올릴 수 있어요.';
    case 'FILE_TOO_LARGE':
    case 'PAYLOAD_TOO_LARGE':
      return '파일이 너무 커요. (이미지 8MB, 영상 60MB까지)';
    case 'TRANSLATE_UNAVAILABLE':
      return '지금은 자동 번역을 쓸 수 없어요.';
    case 'TRANSLATE_FAILED':
      return '번역 결과를 읽지 못했어요. 다시 시도해 주세요.';
    case 'RATE_LIMITED':
      return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    case 'ORIGIN_REJECTED':
      return '허용되지 않은 접속 경로예요. 어드민 주소로 접속해 주세요.';
    case 'NETWORK':
      return '서버에 연결할 수 없어요. 네트워크 또는 API 서버 상태를 확인해 주세요.';
    default:
      if (status === 413) return '파일이 너무 커요. (이미지 8MB, 영상 60MB까지)';
      if (status >= 500) return `서버 오류가 발생했어요. (${message || status})`;
      return message || `요청에 실패했어요. (${status})`;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { credentials: 'same-origin', ...init });
  } catch {
    throw new ApiError(0, 'NETWORK', '');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    const code = body?.error?.code ?? `HTTP_${response.status}`;
    const error = new ApiError(response.status, code, body?.error?.message ?? '');
    if (response.status === 401 && path.startsWith('/v1/admin')) onUnauthorized?.();
    throw error;
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

let onUnauthorized: (() => void) | undefined;
/** 세션이 끊기면 로그인 화면으로 돌아가게 한다 */
export const setUnauthorizedHandler = (fn: (() => void) | undefined) => {
  onUnauthorized = fn;
};

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  get: <T>(path: string) => request<T>(`/v1/admin${path}`),
  put: <T>(path: string, body: unknown) => request<T>(`/v1/admin${path}`, json('PUT', body)),
  post: <T>(path: string, body: unknown) => request<T>(`/v1/admin${path}`, json('POST', body)),
  patch: <T>(path: string, body: unknown) => request<T>(`/v1/admin${path}`, json('PATCH', body)),
  del: (path: string) => request<void>(`/v1/admin${path}`, { method: 'DELETE' }),
};

export const authApi = {
  login: (email: string, password: string) =>
    request<{ user: { id: string; email: string } }>('/v1/auth/login', json('POST', { email, password })),
  logout: () => request<void>('/v1/auth/logout', json('POST', {})),
  adminMe: () => request<{ user: { id: string; email: string } }>('/v1/admin/me'),
};

export type UploadResult = { url: string; name: string; bytes: number };

export const UPLOAD_LIMITS = {
  image: { types: ['image/png', 'image/jpeg', 'image/webp'], max: 8 * 1024 * 1024 },
  video: { types: ['video/mp4'], max: 60 * 1024 * 1024 },
} as const;

/** 파일 원본을 그대로 올린다 (Content-Type = 파일 형식) */
export async function uploadFile(file: File, kind: 'image' | 'video'): Promise<UploadResult> {
  const rule = UPLOAD_LIMITS[kind];
  if (!(rule.types as readonly string[]).includes(file.type)) {
    throw new ApiError(415, 'UNSUPPORTED_FILE', '');
  }
  if (file.size > rule.max) throw new ApiError(413, 'FILE_TOO_LARGE', '');
  return request<UploadResult>('/v1/admin/uploads', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  });
}

/** 서버가 준 'v1/files/xxx' 를 브라우저 주소로 */
export const fileUrl = (url: string | undefined): string | undefined => {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  return `${BASE}/${url.replace(/^\/+/, '')}`;
};

/** 업로드 파일 이름 (삭제용). 사내 업로드가 아니면 undefined */
export const uploadNameOf = (url: string | undefined): string | undefined =>
  url ? /v1\/files\/((?:img|vid)-[a-z0-9]+-[a-f0-9]{12}\.(?:png|jpg|webp|mp4))$/.exec(url)?.[1] : undefined;

export const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : '알 수 없는 오류가 발생했어요.';
