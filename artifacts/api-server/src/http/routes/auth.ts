import { authUserResponseSchema } from '@nexora/shared';
import { compare, hash } from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { issueSession, resolveSession, sessionCookie, clearSessionCookie } from '../../auth/session';
import type { AuthDependencies } from '../../auth/dependencies';
import { rateLimitPerMinute, sendError } from '../middleware';

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(12).max(128),
});

const BCRYPT_COST = 12;
const SESSION_SECONDS = 30 * 24 * 60 * 60;

function isUniqueConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

function requireJson(req: Request, res: Response): boolean {
  if (req.is('application/json')) return true;
  sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
  return false;
}

export function authRouter({ store, session }: AuthDependencies): Router {
  const router = Router();
  const loginLimit = rateLimitPerMinute(10);
  const registerLimit = rateLimitPerMinute(5);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/me', async (req, res, next) => {
    try {
      const resolved = await resolveSession(req, store, session);
      if (!resolved) {
        res.append('Set-Cookie', clearSessionCookie(session.secure));
        return sendError(res, 401, 'UNAUTHENTICATED', 'Please sign in to continue.');
      }
      return res.json(authUserResponseSchema.parse({ user: resolved.user }));
    } catch (error) {
      next(error);
    }
  });

  router.post('/register', registerLimit, async (req, res, next) => {
    if (!requireJson(req, res)) return;
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'INVALID_CREDENTIALS',
        'Enter a valid email and a password with at least 12 characters.',
      );
    }
    const email = parsed.data.email.trim().toLowerCase();
    if (Buffer.byteLength(parsed.data.password, 'utf8') > 72) {
      return sendError(res, 400, 'INVALID_CREDENTIALS', 'Password is too long.');
    }

    try {
      const passwordHash = await hash(parsed.data.password, BCRYPT_COST);
      const user = await store.createUser(email, passwordHash).catch((error: unknown) => {
        if (isUniqueConflict(error)) return null;
        throw error;
      });
      if (!user) return sendError(res, 409, 'EMAIL_IN_USE', 'An account with this email already exists.');

      const issued = await issueSession(user.id, store, session);
      res.append('Set-Cookie', sessionCookie(issued.token, session.secure, SESSION_SECONDS));
      return res.status(201).json(authUserResponseSchema.parse({ user: { id: user.id, email } }));
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', loginLimit, async (req, res, next) => {
    if (!requireJson(req, res)) return;
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success || Buffer.byteLength(parsed.data?.password ?? '', 'utf8') > 72) {
      return sendError(res, 400, 'INVALID_CREDENTIALS', 'Enter a valid email and password.');
    }

    try {
      const email = parsed.data.email.trim().toLowerCase();
      const user = await store.findUserByEmail(email);
      const valid = user?.passwordHash ? await compare(parsed.data.password, user.passwordHash) : false;
      if (!user || !valid) {
        return sendError(res, 401, 'INVALID_LOGIN', 'Email or password is incorrect.');
      }
      if (user.status === 'SUSPENDED') {
        return sendError(res, 403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
      }
      const issued = await issueSession(user.id, store, session);
      res.append('Set-Cookie', sessionCookie(issued.token, session.secure, SESSION_SECONDS));
      return res.json(authUserResponseSchema.parse({ user: { id: user.id, email: user.email } }));
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', async (req, res, next) => {
    if (!requireJson(req, res)) return;
    try {
      const resolved = await resolveSession(req, store, session);
      if (resolved) await store.deleteSessionByTokenHash(resolved.tokenHash);
      res.append('Set-Cookie', clearSessionCookie(session.secure));
      return res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
