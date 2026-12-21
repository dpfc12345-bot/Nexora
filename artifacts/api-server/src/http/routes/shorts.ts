import { createHash } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  CUSTOM_CHARACTER_PREFIX, SHORT_LIMITS, shortReportSchema, shortSubmitSchema,
  type AuthorRef, type MyShort, type MyShortsResponse, type ShortFeedResponse, type ShortItem, type ShortReportResponse, type ShortStatus, type ShortSubmitResponse, type ShortViewResponse, type ShortLikeResponse,
} from '@nexora/shared';
import type { AuthorStore } from '../../authors/store';
import { findCharacter } from '../../content/state';
import { publishedCard, publishedOrigin, publishedVideoSheet } from '../../creator/published';
import type { CreatorStore } from '../../creator/store';
import { inputBlockReason } from '../../creator/writer';
import type { ShortRow, ShortStore } from '../../shorts/store';
import { noteVideoView } from '../../usage/ledger';
import type { VideoJobStore } from '../../video/store';
import { ownerResolver, rejectCrossSite, type OwnerDeps } from '../owner';
import { rateLimitPerMinute, sendError } from '../middleware';

export interface ShortsRouteDeps extends OwnerDeps {
  store: ShortStore;
  videoJobs: VideoJobStore;
  creator?: CreatorStore;
  authors?: AuthorStore;
  /** 예전 영상(업체 주소만 남은 것)을 공개 전에 우리 저장소로 받아 둔다 (video 서비스의 keepStored) */
  keepStored?: (userId: string, jobId: string) => Promise<{ resultUrl: string | null } | null>;
  /** 테스트 기간: 심사 없이 바로 공개 (SHORTS_AUTO_PUBLISH) */
  autoPublish?: boolean;
}

/** 미성년자·실존 인물 신고가 이만큼 쌓이면 심사 전까지 피드에서 내린다 */
const SEVERE_HOLD_AT = 3;
/** 같은 사람이 같은 영상을 다시 봐도 이 시간 안에는 조회수를 올리지 않는다 */
const VIEW_WINDOW_MS = 6 * 60 * 60 * 1000;

/** liked: 지금 보는 사람이 좋아요한 영상 id */
export async function toShortItems(rows: ShortRow[], authors?: AuthorStore, liked: Set<string> = new Set()): Promise<ShortItem[]> {
  const refs = authors ? await authors.refsForUsers([...new Set(rows.map((r) => r.userId))]).catch(() => new Map<string, AuthorRef>()) : new Map<string, AuthorRef>();
  return rows.map((r) => {
    const author = refs.get(r.userId);
    return {
      id: r.id, title: r.title, ...(r.caption ? { caption: r.caption } : {}), url: r.url, aspectRatio: r.aspectRatio, durationSec: r.durationSec, views: r.viewCount, likes: r.likeCount, liked: liked.has(r.id),
      character: { id: r.characterId, name: r.characterName }, ...(author ? { author } : {}), publishedAt: (r.reviewedAt ?? r.createdAt).toISOString(),
    };
  });
}
const toMine = (r: ShortRow): MyShort => ({
  id: r.id, jobId: r.jobId, title: r.title, ...(r.caption ? { caption: r.caption } : {}), status: r.status as ShortStatus,
  ...(r.reviewNote && r.status !== 'PUBLISHED' ? { reviewNote: r.reviewNote } : {}), views: r.viewCount, likes: r.likeCount, createdAt: r.createdAt.toISOString(),
});

/**
 * /v1/shorts — 영상 공개 게재와 숏츠 피드.
 *   GET    /v1/shorts?cursor=        공개된 숏츠 (누구나, 최근 승인 순)
 *   GET    /v1/shorts/mine           내가 게재 신청한 영상 (회원)
 *   POST   /v1/shorts                게재 신청 (회원, 내 완성 영상만) → 심사 대기
 *   DELETE /v1/shorts/:id            내 게재 내리기
 *   POST   /v1/shorts/:id/view       조회 1회 (같은 사람은 6시간에 한 번)
 *   PUT    /v1/shorts/:id/like       좋아요 (회원·게스트 체험, 한 사람 한 번)
 *   DELETE /v1/shorts/:id/like       좋아요 취소
 *   POST   /v1/shorts/:id/report     신고 (한 사람 한 번)
 */
export function shortsRouter({ store, videoJobs, creator, authors, keepStored, autoPublish = false, ...ownerDeps }: ShortsRouteDeps): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const { ownerOf } = ownerResolver(ownerDeps);
  const memberOf = async (req: Request) => {
    const o = await ownerOf(req);
    return o?.kind === 'user' ? o.id : null;
  };
  const seen = new Map<string, number>();

  router.get('/', rateLimitPerMinute(120), async (req, res) => {
    const m = /^(\d{10,16})_([a-z0-9]{1,40})$/.exec(String(req.query.cursor ?? ''));
    const rows = await store.feed(SHORT_LIMITS.pageSize + 1, m ? { at: new Date(Number(m[1])), id: m[2]! } : undefined);
    const page = rows.slice(0, SHORT_LIMITS.pageSize);
    const last = page.at(-1);
    const owner = await ownerOf(req).catch(() => null);
    const liked = owner ? await store.likedOf(`${owner.kind}:${owner.id}`, page.map((r) => r.id)) : new Set<string>();
    const body: ShortFeedResponse = {
      shorts: await toShortItems(page, authors, liked),
      ...(rows.length > SHORT_LIMITS.pageSize && last?.reviewedAt ? { nextCursor: `${last.reviewedAt.getTime()}_${last.id}` } : {}),
    };
    return res.json(body);
  });

  router.get('/mine', rateLimitPerMinute(60), async (req, res) => {
    const userId = await memberOf(req);
    if (!userId) return sendError(res, 401, 'MEMBER_REQUIRED', 'Sign in to publish videos.');
    const body: MyShortsResponse = { shorts: (await store.mine(userId)).map(toMine), ...(autoPublish ? { instant: true } : {}) };
    return res.json(body);
  });

  router.post('/', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = shortSubmitSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_SHORT', 'Choose a finished video and write a title (2–60 characters).');
    // 게스트 체험 세션의 영상은 공개하지 않는다 (책임질 계정이 없다)
    const userId = await memberOf(req);
    if (!userId) return sendError(res, 401, 'MEMBER_REQUIRED', 'Sign in to publish videos.');
    const { jobId, title, caption } = parsed.data;
    const job = await videoJobs.get({ kind: 'user', id: userId }, jobId);
    if (!job || job.status !== 'SUCCEEDED' || !job.resultUrl) return sendError(res, 404, 'VIDEO_NOT_READY', 'Only your finished videos can be published.');
    // 예전 영상은 업체 주소만 남아 있다: 아직 받을 수 있으면 지금 우리 저장소로 받아 둔다
    let resultUrl = job.resultUrl;
    if (keepStored && !resultUrl.startsWith('/')) resultUrl = (await keepStored(userId, jobId).catch(() => null))?.resultUrl ?? resultUrl;
    // 업체 주소는 금방 막힌다: 우리 저장소에 받아 둔 영상만 올린다
    if (!/^\/v1\/files\/[A-Za-z0-9._-]+$/.test(resultUrl)) return sendError(res, 409, 'VIDEO_NOT_STORED', 'This video is no longer available to publish.');
    const blocked = inputBlockReason(`${title}\n${caption ?? ''}`);
    if (blocked === 'real_person') return sendError(res, 422, 'SHORT_REAL_PERSON_BLOCKED', 'Titles cannot name real people.');
    if (blocked === 'minor') return sendError(res, 422, 'SHORT_MINOR_BLOCKED', 'This text suggests a minor and cannot be published.');

    // 캐릭터: 기본 캐릭터 · 내가 만든 캐릭터 · 영상 만들기를 허용한 다른 사람의 공개 캐릭터
    const me = `user:${userId}`;
    let characterName: string | undefined;
    let originOwnerKey: string | null = null;
    if (job.characterId.startsWith(CUSTOM_CHARACTER_PREFIX)) {
      const own = creator ? await creator.get({ kind: 'user', id: userId }, job.characterId) : null;
      if (own) characterName = own.name;
      else {
        const origin = publishedOrigin(job.characterId);
        if (!origin || !publishedVideoSheet(job.characterId)) return sendError(res, 403, 'CHARACTER_VIDEO_NOT_ALLOWED', 'The creator of this character does not allow public videos.');
        characterName = publishedCard(job.characterId)?.name;
        originOwnerKey = origin.ownerKey === me ? null : origin.ownerKey;
      }
    } else characterName = findCharacter(job.characterId)?.name;
    if (!characterName) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'The character of this video is no longer available.');

    const row = await store.submit({
      jobId, userId, characterId: job.characterId, characterName: characterName.slice(0, 60), originOwnerKey,
      title, caption: caption || null, url: resultUrl, aspectRatio: job.aspectRatio, durationSec: job.durationSec,
    }, { publish: autoPublish });
    if (row === 'exists') return sendError(res, 409, 'ALREADY_SUBMITTED', 'This video was already submitted.');
    const body: ShortSubmitResponse = { short: toMine(row) };
    return res.status(201).json(body);
  });

  router.delete('/:id', rateLimitPerMinute(30), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const userId = await memberOf(req);
    if (!userId) return sendError(res, 401, 'MEMBER_REQUIRED', 'Sign in first.');
    return (await store.remove(userId, String(req.params.id).slice(0, 40))) ? res.json({ ok: true }) : sendError(res, 404, 'NOT_FOUND', 'Video not found.');
  });

  router.post('/:id/view', rateLimitPerMinute(240), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const id = String(req.params.id).slice(0, 40);
    const row = await store.get(id);
    if (!row || row.status !== 'PUBLISHED') return sendError(res, 404, 'NOT_FOUND', 'Video not found.');
    const owner = await ownerOf(req);
    const viewer = owner ? `${owner.kind}:${owner.id}` : `ip:${req.socket.remoteAddress ?? 'unknown'}`;
    const key = `${id} ${viewer}`;
    const now = Date.now();
    let views = row.viewCount;
    // 올린 사람 본인이 본 것은 세지 않는다
    if (viewer !== `user:${row.userId}` && now - (seen.get(key) ?? 0) > VIEW_WINDOW_MS) {
      if (seen.size > 50_000) for (const [k, t] of seen) if (now - t > VIEW_WINDOW_MS) seen.delete(k);
      seen.set(key, now);
      views = (await store.addView(id)) ?? views;
      if (owner) {
        const day = new Date(now).toISOString().slice(0, 10);
        noteVideoView({ id, ownerKey: `user:${row.userId}`, characterId: row.characterId, originOwnerKey: row.originOwnerKey }, viewer, createHash('sha256').update(`${key} ${day}`).digest('hex').slice(0, 40));
      }
    }
    const body: ShortViewResponse = { views };
    return res.json(body);
  });

  const like = (on: boolean) => async (req: Request, res: Response) => {
    if (rejectCrossSite(req, res)) return;
    const owner = await ownerOf(req);
    if (!owner) return sendError(res, 401, 'SESSION_REQUIRED', 'Sign in or start a guest preview first.');
    const out = await store.setLike(String(req.params.id).slice(0, 40), `${owner.kind}:${owner.id}`, on);
    if (!out) return sendError(res, 404, 'NOT_FOUND', 'Video not found.');
    const body: ShortLikeResponse = out;
    return res.json(body);
  };
  router.put('/:id/like', rateLimitPerMinute(60), like(true));
  router.delete('/:id/like', rateLimitPerMinute(60), like(false));

  router.post('/:id/report', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = shortReportSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REPORT', 'Choose a reason.');
    const owner = await ownerOf(req);
    if (!owner) return sendError(res, 401, 'SESSION_REQUIRED', 'Sign in or start a guest preview first.');
    const id = String(req.params.id).slice(0, 40);
    const out = await store.report(id, `${owner.kind}:${owner.id}`, parsed.data.reason, parsed.data.details || null);
    if (out === 'missing') return sendError(res, 404, 'NOT_FOUND', 'Video not found.');
    if (out === 'ok' && (parsed.data.reason === 'minor' || parsed.data.reason === 'real_person') && (await store.severeOpenReports(id)) >= SEVERE_HOLD_AT) {
      await store.hold(id, 'Hidden after several reports — waiting for review.');
    }
    const body: ShortReportResponse = { ok: true, ...(out === 'already' ? { already: true } : {}) };
    return res.json(body);
  });

  return router;
}
