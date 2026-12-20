import { Router } from 'express';
import type { AuthDependencies } from '../../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../../auth/session';
import type { MemoryStore } from '../../memory/store';
import { sendError } from '../middleware';

const CHARACTER_ID = /^[A-Za-z0-9_:-]{1,64}$/;

/**
 * 내 장기 기억 보기·지우기 (로그인 필요). 기억은 유저 × 캐릭터별.
 *   GET    /v1/me/memories?characterId=yuna
 *   DELETE /v1/me/memories/:id
 *   DELETE /v1/me/memories?characterId=yuna   (그 캐릭터 기억 전부, characterId 없으면 모든 기억)
 */
export function memoriesRouter({ store: authStore, session }: AuthDependencies, store: MemoryStore): Router {
  const router = Router();
  router.use(requireSession(authStore, session));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', async (req, res) => {
    const characterId = String(req.query.characterId ?? '');
    if (!CHARACTER_ID.test(characterId)) return sendError(res, 400, 'INVALID_CHARACTER', 'Choose a character.');
    const owner = { kind: 'user' as const, id: getAuthenticatedUser(res.locals).id };
    const memories = await store.list(owner, characterId);
    return res.json({
      memories: memories.map((m) => ({
        id: m.id,
        kind: m.kind,
        text: m.text,
        importance: m.importance,
        eventDate: m.eventDate,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
      })),
    });
  });
  router.delete('/:id', async (req, res) => {
    if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    const owner = { kind: 'user' as const, id: getAuthenticatedUser(res.locals).id };
    const removed = await store.remove(owner, [req.params.id]);
    if (!removed) return sendError(res, 404, 'NOT_FOUND', 'Memory not found.');
    return res.json({ removed });
  });
  router.delete('/', async (req, res) => {
    if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    const raw = req.query.characterId;
    if (raw !== undefined && !CHARACTER_ID.test(String(raw))) return sendError(res, 400, 'INVALID_CHARACTER', 'Choose a character.');
    const owner = { kind: 'user' as const, id: getAuthenticatedUser(res.locals).id };
    return res.json({ removed: await store.removeAll(owner, raw === undefined ? undefined : String(raw)) });
  });
  return router;
}
