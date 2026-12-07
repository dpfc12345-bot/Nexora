import { Router } from 'express';
import { audiencePreferencesSchema } from '@nexora/shared';
import type { AuthDependencies } from '../../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../../auth/session';
import { sendError } from '../middleware';

export function audienceRouter({ store, session }: AuthDependencies): Router {
  const router = Router();
  router.use(requireSession(store, session));
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', async (_req, res) => {
    const user = getAuthenticatedUser(res.locals);
    return res.json({ mode: await store.getAudienceMode(user.id) });
  });
  router.put('/', async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send your content preference as JSON.');
    if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    const parsed = audiencePreferencesSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_AUDIENCE_MODE', 'Choose For Him, For Her, or clear the preference.');
    const user = getAuthenticatedUser(res.locals);
    return res.json({ mode: await store.setAudienceMode(user.id, parsed.data.mode) });
  });
  return router;
}
