import { Router, type Request, type Response } from 'express';
import { authorProfileInputSchema, type AuthorFollowResponse, type AuthorPageResponse, type FollowingResponse, type MyAuthorResponse } from '@nexora/shared';
import type { AuthDependencies } from '../../auth/dependencies';
import { resolveSession } from '../../auth/session';
import type { AuthorRow, AuthorStore } from '../../authors/store';
import { publicCardsByOwner, refreshPublished } from '../../creator/published';
import { inputBlockReason } from '../../creator/writer';
import { rejectCrossSite } from '../owner';
import type { ShortStore } from '../../shorts/store';
import { toShortItems } from './shorts';
import { toWorldCards } from './worlds';
import { publishedUserWorlds } from '../../worlds/cache';
import { rateLimitPerMinute, sendError } from '../middleware';

/**
 * /v1/authors — 작가 페이지와 팔로우.
 *   GET    /v1/authors/me            내 작가 프로필 (없으면 null)
 *   PUT    /v1/authors/me            작가 이름·소개 저장 (회원만. 처음 저장하면 작가 페이지가 생긴다)
 *   GET    /v1/authors/following     내가 팔로우한 작가
 *   GET    /v1/authors/:id           작가 페이지 (누구나)
 *   POST   /v1/authors/:id/follow    팔로우 (회원만)
 *   DELETE /v1/authors/:id/follow    팔로우 취소
 * 게스트는 작가 페이지를 볼 수만 있다.
 */
export function authorsRouter(auth: AuthDependencies, store: AuthorStore, shorts?: ShortStore): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const viewer = async (req: Request) => (await resolveSession(req, auth.store, auth.session).catch(() => null))?.user.id ?? null;
  const member = async (req: Request, res: Response) => {
    const id = await viewer(req);
    if (!id) sendError(res, 401, 'MEMBER_REQUIRED', 'Sign in to do this.');
    return id;
  };
  const mine = (row: AuthorRow | null): MyAuthorResponse => ({
    author: row ? { id: row.id, name: row.name, ...(row.bio ? { bio: row.bio } : {}), followers: row.followerCount, hidden: row.hidden, ...(row.hidden && row.hiddenNote ? { hiddenNote: row.hiddenNote } : {}) } : null,
  });

  router.get('/me', rateLimitPerMinute(60), async (req, res) => {
    const userId = await member(req, res);
    if (!userId) return;
    return res.json(mine(await store.byUser(userId)));
  });

  router.put('/me', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = authorProfileInputSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_AUTHOR', 'Write an author name (2–30 characters) and a short bio.');
    const userId = await member(req, res);
    if (!userId) return;
    // 실존 인물 사칭·미성년 표현은 저장하지 않는다
    const blocked = inputBlockReason(`${parsed.data.name}\n${parsed.data.bio ?? ''}`);
    if (blocked === 'real_person') return sendError(res, 422, 'AUTHOR_REAL_PERSON_BLOCKED', 'Author names cannot use real people.');
    if (blocked === 'minor') return sendError(res, 422, 'AUTHOR_MINOR_BLOCKED', 'This text suggests a minor and cannot be saved.');
    const row = await store.save(userId, { name: parsed.data.name, ...(parsed.data.bio ? { bio: parsed.data.bio } : {}) });
    // 공개 캐릭터 카드의 작가 표시를 바로 맞춘다
    await refreshPublished();
    return res.json(mine(row));
  });

  router.get('/following', rateLimitPerMinute(60), async (req, res) => {
    const userId = await member(req, res);
    if (!userId) return;
    const rows = await store.following(userId, 200);
    const body: FollowingResponse = { authors: rows.map((r) => ({ id: r.id, name: r.name, ...(r.bio ? { bio: r.bio } : {}), followers: r.followerCount })) };
    return res.json(body);
  });

  router.get('/:id', rateLimitPerMinute(120), async (req, res) => {
    const row = await store.byId(String(req.params.id).slice(0, 16));
    const userId = await viewer(req);
    const isMine = !!row && row.userId === userId;
    // 숨긴 작가 페이지는 본인에게만 보인다
    if (!row || (row.hidden && !isMine)) return sendError(res, 404, 'NOT_FOUND', 'Author not found.');
    const body: AuthorPageResponse = {
      author: {
        id: row.id, name: row.name, ...(row.bio ? { bio: row.bio } : {}), followers: row.followerCount,
        following: userId && !isMine ? await store.isFollowing(row.id, userId) : false,
        mine: isMine, ...(row.hidden ? { hidden: true } : {}),
        characters: row.hidden ? [] : publicCardsByOwner(`user:${row.userId}`),
        shorts: row.hidden || !shorts ? [] : await (async () => {
          const list = await shorts.byUser(row.userId, 60);
          const liked = userId ? await shorts.likedOf(`user:${userId}`, list.map((r) => r.id)) : undefined;
          return toShortItems(list, undefined, liked);
        })(),
        worlds: row.hidden ? [] : (await toWorldCards(publishedUserWorlds().filter((w) => w.userId === row.userId))).map(({ author: _a, ...w }) => w),
      },
    };
    return res.json(body);
  });

  const follow = (on: boolean) => async (req: Request, res: Response) => {
    if (rejectCrossSite(req, res)) return;
    const userId = await member(req, res);
    if (!userId) return;
    const row = await store.byId(String(req.params.id).slice(0, 16));
    if (!row || row.hidden) return sendError(res, 404, 'NOT_FOUND', 'Author not found.');
    if (row.userId === userId) return sendError(res, 409, 'OWN_PAGE', 'You cannot follow yourself.');
    const followers = await store.setFollow(row.id, userId, on);
    const body: AuthorFollowResponse = { following: on, followers: followers ?? 0 };
    return res.json(body);
  };
  router.post('/:id/follow', rateLimitPerMinute(30), follow(true));
  router.delete('/:id/follow', rateLimitPerMinute(30), follow(false));

  return router;
}
