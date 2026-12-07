import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { GUEST_TRIAL_LIMIT, GUEST_TRIAL_TTL_MS, guestChatRequestSchema, type GuestTrial } from '@nexora/shared';
import { readCookie, sessionTokenHash } from '../../auth/session';
import type { GuestDependencies } from '../../guest/dependencies';
import type { TrialRecord } from '../../guest/store';
import { characters, findCharacter } from '../../discovery/catalog';
import { rateLimitPerMinute, sendError } from '../middleware';

export const GUEST_COOKIE = 'justu_trial';
const hashToken = (token: string, secret: string) => sessionTokenHash(`guest:${token}`, secret);
const summary = (trial: TrialRecord): GuestTrial => ({
  limit: GUEST_TRIAL_LIMIT, used: trial.used,
  remaining: Math.max(0, GUEST_TRIAL_LIMIT - trial.used), expiresAt: trial.expiresAt.toISOString(),
});

export function guestRouter({ store, session, chat }: GuestDependencies): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const resolve = async (req: Request) => {
    const token = readCookie(req, GUEST_COOKIE);
    if (!token) return null;
    const trial = await store.find(hashToken(token, session.secret));
    return trial && trial.expiresAt.getTime() > Date.now() ? trial : null;
  };
  router.get('/characters', (_req, res) => res.json({ characters }));
  router.get('/characters/:characterId', (req, res) => {
    const character = findCharacter(req.params.characterId);
    return character ? res.json({ character }) : sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
  });
  router.get('/session', rateLimitPerMinute(120), async (req, res) => {
    let trial = await resolve(req);
    if (!trial) {
      const token = randomBytes(32).toString('base64url');
      trial = await store.create(hashToken(token, session.secret), new Date(Date.now() + GUEST_TRIAL_TTL_MS));
      res.append('Set-Cookie', [
        `${GUEST_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict',
        `Max-Age=${GUEST_TRIAL_TTL_MS / 1000}`, ...(session.secure ? ['Secure'] : []),
      ].join('; '));
    }
    await store.recover(trial.id);
    const refreshed = await resolve(req);
    return res.json(summary(refreshed ?? trial));
  });
  router.post('/chat', rateLimitPerMinute(60), async (req, res: Response) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    // Application/json + same-origin checks prevent cross-site cookie spending.
    const origin = req.get('origin');
    const referer = req.get('referer');
    if (origin && referer) {
      try {
        if (new URL(origin).origin !== new URL(referer).origin) return sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin rejected.');
      } catch { return sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin rejected.'); }
    }
    const parsed = guestChatRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_TRIAL_MESSAGE', 'Send a valid character, request ID and conversation.');
    const body = parsed.data;
    if (!findCharacter(body.characterId)) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    if (body.messages.at(-1)?.role !== 'user') {
      return sendError(res, 400, 'INVALID_TRIAL_MESSAGE', 'The last message must be yours. System messages are not accepted.');
    }
    let trial = await resolve(req);
    if (!trial) return sendError(res, 401, 'TRIAL_SESSION_REQUIRED', 'Start a guest preview session first.');
    await store.recover(trial.id);
    const requestHash = createHash('sha256').update(JSON.stringify({ characterId: body.characterId, messages: body.messages, locale: body.locale })).digest('hex');
    const reservation = await store.reserve(trial.id, body.requestId, requestHash);
    if (reservation.kind === 'exhausted') return sendError(res, 403, 'TRIAL_LIMIT_REACHED', 'Your free preview is complete. Create an account to continue.');
    if (reservation.kind === 'existing') {
      if (reservation.request.requestHash !== requestHash) return sendError(res, 409, 'TRIAL_REQUEST_CONFLICT', 'Use the original request when retrying.');
      if (!reservation.request.reply) return sendError(res, 409, 'TRIAL_REQUEST_PENDING', 'This reply is still being prepared. Please retry shortly.');
      trial = await resolve(req) ?? trial;
      return res.json({ reply: reservation.request.reply, trial: summary(trial) });
    }
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 30_000);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const result = await chat.chat(body.messages, {
        mode: 'caring', appLocale: body.locale, arabicDialect: 'white', signal: abort.signal,
      });
      if (abort.signal.aborted || !result.content.trim()) throw new Error('No completed reply');
      await store.complete(reservation.request.id, result.content);
      trial = await resolve(req) ?? trial;
      return res.json({ reply: result.content, trial: summary(trial) });
    } catch {
      await store.release(reservation.request.id, trial.id);
      if (!res.destroyed) return sendError(res, 502, 'TRIAL_REPLY_UNAVAILABLE', 'The preview reply could not be completed. Retry without using another reply.');
    } finally { clearTimeout(timeout); }
  });
  return router;
}
