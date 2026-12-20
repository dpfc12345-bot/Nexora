import { publicCharacter, type SwipeAction } from '@nexora/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { AuthDependencies } from '../../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../../auth/session';
import { findCharacter, publishedCharacters } from '../../content/state';
import { sendError } from '../middleware';

const swipeSchema = z.object({ action: z.enum(['LIKE', 'PASS', 'SUPER_LIKE']) });

export function discoveryRouter({ store, session }: AuthDependencies): Router {
  // 홈 목록은 공개 캐릭터를 모두 보여 준다. 좋아요·넘기기 기록은 스와이프 화면에서만 쓴다 (GET /v1/me/swipes).
  const router = Router();
  router.use(requireSession(store, session));
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/', (_req, res) => res.json({ characters: publishedCharacters() }));

  router.get('/:characterId', (req, res) => {
    const character = findCharacter(req.params.characterId ?? '');
    if (!character) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    return res.json({ character: publicCharacter(character) });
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

  /** 이 회원이 이미 좋아요·넘기기한 캐릭터 ID (스와이프 덱에서 빼는 용도) */
  router.get('/', async (_req, res, next) => {
    try {
      const user = getAuthenticatedUser(res.locals);
      return res.json({ characterIds: await store.listSwipedCharacterIds(user.id) });
    } catch (error) {
      next(error);
    }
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
