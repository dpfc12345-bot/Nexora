import type { AiCharacter, SwipeAction } from '@nexora/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { AuthDependencies } from '../../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../../auth/session';
import { characters, findCharacter } from '../../discovery/catalog';
import { sendError } from '../middleware';

const swipeSchema = z.object({ action: z.enum(['LIKE', 'PASS', 'SUPER_LIKE']) });

export function discoveryRouter({ store, session }: AuthDependencies): Router {
  const router = Router();
  router.use(requireSession(store, session));
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (_req, res, next) => {
    try {
      const user = getAuthenticatedUser(res.locals);
      const swiped = new Set(await store.listSwipedCharacterIds(user.id));
      const visible: AiCharacter[] = characters.filter((character) => !swiped.has(character.id));
      return res.json({ characters: visible });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:characterId', (req, res) => {
    const character = findCharacter(req.params.characterId ?? '');
    if (!character) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    return res.json({ character });
  });

  return router;
}

export function swipeRouter({ store, session }: AuthDependencies): Router {
  const router = Router();
  router.use(requireSession(store, session));
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.put('/:characterId', async (req, res, next) => {
    const characterId = req.params.characterId ?? '';
    if (!findCharacter(characterId)) {
      return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    }
    const parsed = swipeSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, 'INVALID_SWIPE', 'Choose Like, Pass, or Super Like.');
    }
    try {
      const user = getAuthenticatedUser(res.locals);
      const updatedAt = await store.upsertSwipe(user.id, characterId, parsed.data.action as SwipeAction);
      return res.json({ characterId, action: parsed.data.action, updatedAt: updatedAt.toISOString() });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
