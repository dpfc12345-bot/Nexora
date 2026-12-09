import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@nexora/db';

/**
 * 구글 로그인 (OpenID Connect, 서버 측 Authorization Code + PKCE).
 * GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI 세 값이 모두 있어야 켜진다.
 */
export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  /** 구글 콘솔에 등록한 콜백 주소 (예: https://justu.example.com/api/v1/auth/google/callback) */
  redirectUri: string;
}

export interface GoogleProfile {
  sub: string;
  email: string;
}

export interface GoogleUserStore {
  /** 구글 계정으로 사용자 찾기 → 없으면 같은 이메일 계정에 연결 → 없으면 새로 만든다. */
  upsertGoogleUser(profile: GoogleProfile): Promise<{ id: string; email: string; status?: 'ACTIVE' | 'SUSPENDED' }>;
}

export interface GoogleAuthDependencies {
  config: GoogleOAuthConfig | null;
  users: GoogleUserStore;
  /** 테스트에서 구글 토큰 교환을 대신한다 */
  fetch?: typeof fetch;
}

export function googleConfigFromEnv(env: {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
}): GoogleOAuthConfig | null {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_REDIRECT_URI: redirectUri } = env;
  return clientId && clientSecret && redirectUri ? { clientId, clientSecret, redirectUri } : null;
}

export function createGoogleUserStore(prisma: PrismaClient): GoogleUserStore {
  return {
    async upsertGoogleUser({ sub, email }) {
      const select = { id: true, email: true, status: true } as const;
      const linked = await prisma.user.findUnique({ where: { googleSub: sub }, select });
      if (linked) return linked;
      const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, googleSub: true } });
      if (existing) {
        // 구글이 이메일 소유를 확인했으므로 같은 이메일의 기존 계정에 연결한다.
        return prisma.user.update({ where: { id: existing.id }, data: { googleSub: sub }, select });
      }
      return prisma.user.create({ data: { email, googleSub: sub, passwordHash: null }, select });
    },
  };
}

export const GOOGLE_STATE_COOKIE = 'nexora_google';
const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

const b64url = (buf: Buffer) => buf.toString('base64url');

/** 로그인 뒤 돌아갈 앱 내부 경로만 허용 (외부 주소로 튕기는 open redirect 방지) */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length > 300) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  return /^[\x21-\x7e]*$/.test(value) ? value : '/';
}

type StatePayload = { s: string; v: string; r: string };

/** 상태 쿠키: state·PKCE verifier·복귀 경로를 서명해 담는다 (위변조 방지). */
export function signState(payload: StatePayload, secret: string): string {
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const mac = b64url(createHmac('sha256', secret).update(body).digest());
  return `${body}.${mac}`;
}

export function verifyState(value: string | null, secret: string): StatePayload | null {
  if (!value) return null;
  const [body, mac] = value.split('.');
  if (!body || !mac) return null;
  const expected = createHmac('sha256', secret).update(body).digest();
  const given = Buffer.from(mac, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as StatePayload;
    return typeof p.s === 'string' && typeof p.v === 'string' && typeof p.r === 'string' ? p : null;
  } catch {
    return null;
  }
}

export function newGoogleLogin(config: GoogleOAuthConfig, returnTo: string) {
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const url = new URL(AUTH_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: url.toString(), payload: { s: state, v: verifier, r: returnTo } };
}

export function stateCookie(value: string, secure: boolean, maxAgeSeconds: number): string {
  // 구글에서 돌아오는 최상위 이동에도 실려야 하므로 Lax
  return [`${GOOGLE_STATE_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`, ...(secure ? ['Secure'] : [])].join('; ');
}

export function readRawCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim() || null;
  }
  return null;
}

/** 인가 코드를 토큰으로 바꾸고 id_token에서 확인된 구글 계정 정보를 꺼낸다. */
export async function exchangeGoogleCode(
  config: GoogleOAuthConfig,
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleProfile> {
  const res = await fetchImpl(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`google token exchange failed (${res.status})`);
  const body = (await res.json()) as { id_token?: unknown };
  if (typeof body.id_token !== 'string') throw new Error('google response has no id_token');
  // id_token은 구글 토큰 엔드포인트에서 TLS로 직접 받았으므로 서명 대신 클레임만 검사한다 (OIDC Core 3.1.3.7).
  const part = body.id_token.split('.')[1];
  if (!part) throw new Error('malformed id_token');
  const claims = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
  const issOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  const audOk = claims.aud === config.clientId;
  const fresh = typeof claims.exp === 'number' && claims.exp * 1000 > Date.now();
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  if (!issOk || !audOk || !fresh) throw new Error('id_token claims rejected');
  if (typeof claims.sub !== 'string' || typeof claims.email !== 'string' || !verified) {
    throw new Error('google account has no verified email');
  }
  return { sub: claims.sub, email: claims.email.trim().toLowerCase() };
}
