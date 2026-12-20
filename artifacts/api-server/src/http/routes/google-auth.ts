import { Router } from 'express';
import type { AuthDependencies } from '../../auth/dependencies';
import {
  GOOGLE_STATE_COOKIE,
  exchangeGoogleCode,
  newGoogleLogin,
  readRawCookie,
  safeReturnTo,
  signState,
  stateCookie,
  verifyState,
  type GoogleAuthDependencies,
} from '../../auth/google';
import { issueSession, sessionCookie } from '../../auth/session';
import { rateLimitPerMinute } from '../middleware';

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const STATE_SECONDS = 10 * 60;

/** 실패하면 원래 화면으로 돌려보내고 앱이 안내 문구를 띄운다 (?authError=google) */
function withError(path: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}authError=google`;
}

/**
 * /v1/auth/google
 *  GET /status   → { enabled }  (앱이 버튼을 켤지 정한다)
 *  GET /start    → 구글 로그인 화면으로 이동 (?returnTo=/앱/경로)
 *  GET /callback → 구글에서 돌아와 세션을 만들고 returnTo로 이동
 */
export function googleAuthRouter({ store, session }: AuthDependencies, google: GoogleAuthDependencies): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/status', (_req, res) => res.json({ enabled: !!google.config }));

  router.get('/start', rateLimitPerMinute(20), (req, res) => {
    const returnTo = safeReturnTo(req.query.returnTo);
    if (!google.config) return res.redirect(303, withError(returnTo));
    const { url, payload } = newGoogleLogin(google.config, returnTo);
    res.append('Set-Cookie', stateCookie(signState(payload, session.secret), session.secure, STATE_SECONDS));
    return res.redirect(303, url);
  });

  router.get('/callback', rateLimitPerMinute(20), async (req, res) => {
    const state = verifyState(readRawCookie(req.headers.cookie, GOOGLE_STATE_COOKIE), session.secret);
    res.append('Set-Cookie', stateCookie('', session.secure, 0));
    const returnTo = state?.r ?? '/';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!google.config || !state || req.query.state !== state.s || !code) {
      return res.redirect(303, withError(returnTo));
    }
    try {
      const profile = await exchangeGoogleCode(google.config, code, state.v, google.fetch);
      const user = await google.users.upsertGoogleUser(profile);
      if (user.status === 'SUSPENDED') return res.redirect(303, withError(returnTo));
      const issued = await issueSession(user.id, store, session);
      res.append('Set-Cookie', sessionCookie(issued.token, session.secure, SESSION_SECONDS));
      return res.redirect(303, returnTo);
    } catch (error) {
      console.warn('[auth] google login failed:', error instanceof Error ? error.message : 'unknown');
      return res.redirect(303, withError(returnTo));
    }
  });

  return router;
}
