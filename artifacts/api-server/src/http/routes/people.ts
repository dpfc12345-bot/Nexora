import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { peopleAnalysisInputSchema, peopleIntentSchema, peopleProfileInputSchema } from '@nexora/shared';
import type { AuthDependencies } from '../../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../../auth/session';
import type { PeopleStore } from '../../people/store';
import { PeopleError, previewTopics } from '../../people/policy';
import { sendError } from '../middleware';

const targetSchema = z.object({ targetId: z.string().min(1).max(100) }).strict();
const requestSchema = targetSchema.extend({ intent: peopleIntentSchema }).strict();
const responseSchema = z.object({ action: z.enum(['ACCEPT', 'DECLINE', 'CLOSE']) }).strict();
const messageSchema = z.object({ clientId: z.string().regex(/^[A-Za-z0-9_-]{8,96}$/), text: z.string().trim().min(1).max(2000) }).strict();
const reportSchema = targetSchema.extend({ reason: z.enum(['HARASSMENT', 'SEXUAL_CONTENT', 'UNDERAGE', 'OTHER']), details: z.string().trim().max(500), messageId: z.string().min(1).max(100).optional() }).strict();
function perAccountLimit(limit: number): RequestHandler {
  const entries = new Map<string, { until: number; count: number }>();
  return (_req, res, next) => {
    const id = getAuthenticatedUser(res.locals).id, now = Date.now();
    const previous = entries.get(id);
    if (!previous || previous.until <= now) entries.set(id, { until: now + 60_000, count: 1 });
    else if (++previous.count > limit) {
      res.set('Retry-After', String(Math.ceil((previous.until - now) / 1000)));
      return sendError(res, 429, 'PEOPLE_RATE_LIMIT', 'Please wait a moment before trying again.');
    }
    if (entries.size > 10_000) for (const [key, value] of entries) if (value.until <= now) entries.delete(key);
    next();
  };
}
export function peopleRouter(auth: AuthDependencies, store: PeopleStore): Router {
  const router = Router();
  router.use(requireSession(auth.store, auth.session));
  router.use(perAccountLimit(180));
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send JSON through the app.');
      if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    next();
  });
  const handle = (fn: (req: Parameters<RequestHandler>[0], id: string) => Promise<unknown>): RequestHandler => async (req, res, next) => {
    try { res.json(await fn(req, getAuthenticatedUser(res.locals).id)); }
    catch (err) {
      if (err instanceof PeopleError) return sendError(res, err.status, err.code, err.message);
      if (err instanceof z.ZodError) return sendError(res, 400, 'INVALID_PEOPLE_INPUT', 'Check your fields and try again.');
      next(err);
    }
  };
  router.get('/me', handle((_req, id) => store.me(id)));
  router.put('/me', handle((req, id) => store.save(id, peopleProfileInputSchema.parse(req.body))));
  router.delete('/me', handle((_req, id) => store.leave(id)));
  router.put('/analysis-consent', handle((req, id) => {
    z.object({ consent: z.literal(false) }).strict().parse(req.body);
    return store.revokeAnalysis(id);
  }));
  router.get('/recommendations', handle((req, id) => store.recommendations(id, peopleIntentSchema.parse(req.query.intent ?? 'FRIENDSHIP'))));
  router.get('/connections', handle((_req, id) => store.connections(id)));
  router.post('/requests', handle((req, id) => {
    const body = requestSchema.parse(req.body);
    return store.request(id, body.targetId, body.intent);
  }));
  router.put('/requests/:id', handle((req, id) => store.respond(id, String(req.params.id), responseSchema.parse(req.body).action)));
  router.get('/conversations/:id/messages', handle((req, id) => {
    const before = req.query.before === undefined ? undefined : z.coerce.number().int().positive().parse(req.query.before);
    return store.messages(id, String(req.params.id), before);
  }));
  router.post('/conversations/:id/messages', handle((req, id) => {
    const body = messageSchema.parse(req.body);
    return store.send(id, String(req.params.id), body.clientId, body.text);
  }));
  router.post('/blocks', handle((req, id) => store.block(id, targetSchema.parse(req.body).targetId)));
  router.post('/reports', handle((req, id) => store.report(id, reportSchema.parse(req.body))));
  router.post('/analyze', perAccountLimit(10), handle(async (req, id) => {
    const body = peopleAnalysisInputSchema.parse(req.body);
    await store.analysisAllowed(id);
    // No prompts are stored, logged, or passed to the existing LLM/QA engine.
    return { mode: 'mock-keywords', topics: previewTopics(body.messages.map(m => m.content)),
      notice: 'Keyword preview only, not AI personality analysis. Review and save interests yourself. Raw chat text is not retained or shown to other people.' };
  }));
  return router;
}
