import { createHmac, randomBytes } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import type { AuthUser } from '@nexora/shared';
import type { AuthSessionRecord, AuthStore } from './store';
import { sendError } from '../http/middleware';

export const SESSION_COOKIE_NAME = 'nexora_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface SessionOptions {
  secret: string;
  secure: boolean;
}

export function sessionTokenHash(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex');
}

export function sessionCookie(token: string, secure: boolean, maxAgeSeconds: number): string {
  return [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

export function clearSessionCookie(secure: boolean): string {
  return [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

export function readCookie(req: Request, name: string): string | null {
  const cookie = req.headers.cookie;
  if (!cookie) return null;
  for (const part of cookie.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return /^[A-Za-z0-9_-]{40,100}$/.test(value) ? value : null;
  }
  return null;
}

export interface ResolvedSession {
  session: AuthSessionRecord;
  user: AuthUser;
  role: 'USER' | 'ADMIN';
  tokenHash: string;
}

export async function resolveSession(
  req: Request,
  store: AuthStore,
  options: SessionOptions,
): Promise<ResolvedSession | null> {
  const token = readCookie(req, SESSION_COOKIE_NAME);
  if (!token) return null;
  const tokenHash = sessionTokenHash(token, options.secret);
  const session = await store.findSessionByTokenHash(tokenHash);
  if (!session) return null;
  // 만료됐거나 정지된 계정의 세션은 지운다.
  if (session.expiresAt.getTime() <= Date.now() || session.user.status === 'SUSPENDED') {
    await store.deleteSessionByTokenHash(tokenHash);
    return null;
  }
  return {
    session,
    user: { id: session.user.id, email: session.user.email },
    role: session.user.role ?? 'USER',
    tokenHash,
  };
}

export async function issueSession(
  userId: string,
  store: AuthStore,
  options: SessionOptions,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await store.createSession(userId, sessionTokenHash(token, options.secret), expiresAt);
  return { token, expiresAt };
}

export function requireSession(
  store: AuthStore,
  options: SessionOptions,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const resolved = await resolveSession(req, store, options);
      if (!resolved) {
        res.append('Set-Cookie', clearSessionCookie(options.secure));
        return sendError(res, 401, 'UNAUTHENTICATED', 'Please sign in to continue.');
      }
      res.locals.authUser = resolved.user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getAuthenticatedUser(resLocals: Record<string, unknown>): AuthUser {
  const user = resLocals.authUser as AuthUser | undefined;
  if (!user) throw new Error('Authenticated user missing from request context');
  return user;
}
