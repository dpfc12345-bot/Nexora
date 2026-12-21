import { Router, type Request, type Response } from 'express';
import {
  USER_WORLD_LIMITS, saveUserWorldSchema, userWorldDraftSchema, userWorldIdSchema, userWorldReportSchema, userWorldSchema,
  type AuthorRef, type MyUserWorld, type MyUserWorldsResponse, type UserWorldCard, type UserWorldDetailResponse, type UserWorldListResponse, type UserWorldSaveResponse, type UserWorldStatus,
} from '@nexora/shared';
import type { AuthorStore } from '../../authors/store';
import { publicCountByWorld } from '../../creator/published';
import { inputBlockReason } from '../../creator/writer';
import { worldText, type WorldWriter } from '../../worlds/writer';
import { publishedUserWorld, publishedUserWorlds, refreshUserWorlds, type PublishedWorld } from '../../worlds/cache';
import type { UserWorldRow, UserWorldStore } from '../../worlds/store';
import { ownerResolver, rejectCrossSite, type OwnerDeps } from '../owner';
import { rateLimitPerMinute, sendError } from '../middleware';

export interface WorldsRouteDeps extends OwnerDeps { store: UserWorldStore; authors?: AuthorStore; /** 세계관 AI 초안 (사내 LLM). 없으면 /draft 는 503 */ writer?: WorldWriter }

const SEVERE_HOLD_AT = 3;
const DRAFT_TIMEOUT_MS = 120_000;

export { worldText };

const toMine = (r: UserWorldRow): MyUserWorld | null => {
  const data = userWorldSchema.safeParse(r.data);
  return data.success ? {
    id: r.id, data: data.data, status: r.status as UserWorldStatus, ...(r.reviewNote && r.status !== 'PUBLISHED' ? { reviewNote: r.reviewNote } : {}),
    version: r.version, updatedAt: r.updatedAt.toISOString(),
  } : null;
};

export async function toWorldCards(worlds: PublishedWorld[], authors?: AuthorStore): Promise<UserWorldCard[]> {
  const refs = authors ? await authors.refsForUsers([...new Set(worlds.map((w) => w.userId))]).catch(() => new Map<string, AuthorRef>()) : new Map<string, AuthorRef>();
  return worlds.map((w) => {
    const author = refs.get(w.userId);
    return { id: w.id, name: w.data.name, genre: w.data.genre, ...(w.data.tagline ? { tagline: w.data.tagline } : {}), ...(w.data.cover ? { cover: w.data.cover } : {}), ...(author ? { author } : {}), characters: publicCountByWorld(w.id) };
  });
}

/**
 * /v1/worlds — 사용자가 만드는 세계관.
 *   GET    /v1/worlds/mine              내 세계관 (회원)
 *   PUT    /v1/worlds/:id               만들기·고치기 (회원. 공개 중이던 것을 고치면 다시 심사 대기)
 *   DELETE /v1/worlds/:id
 *   POST   /v1/worlds/:id/submit        공개 신청 → 심사 대기
 *   POST   /v1/worlds/:id/unpublish     비공개로
 *   GET    /v1/worlds/public            공개된 세계관 (누구나)
 *   GET    /v1/worlds/public/:id        세계관 상세
 *   POST   /v1/worlds/public/:id/report 신고 (한 사람 한 번)
 *   POST   /v1/worlds/draft             AI 초안: 아이디어 → 설정집 (회원. 이미 쓴 칸은 그대로)
 */
export function worldsRouter({ store, authors, writer, ...ownerDeps }: WorldsRouteDeps): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const { ownerOf } = ownerResolver(ownerDeps);
  const member = async (req: Request, res: Response) => {
    const o = await ownerOf(req);
    if (o?.kind !== 'user') { sendError(res, 401, 'MEMBER_REQUIRED', 'Sign in to make worlds.'); return null; }
    return o.id;
  };
  const idOf = (req: Request, res: Response) => {
    const id = userWorldIdSchema.safeParse(req.params.id);
    if (!id.success) { sendError(res, 400, 'INVALID_WORLD_ID', 'Use the world id made by the app.'); return null; }
    return id.data;
  };

  router.get('/mine', rateLimitPerMinute(60), async (req, res) => {
    const userId = await member(req, res);
    if (!userId) return;
    const body: MyUserWorldsResponse = { worlds: (await store.mine(userId)).map(toMine).filter((w): w is MyUserWorld => !!w), max: USER_WORLD_LIMITS.perOwner };
    return res.json(body);
  });

  // 세계관 마켓: ?q=검색어 (이름·장르·소개·장소) &genre=장르 &sort=popular|new
  router.get('/public', rateLimitPerMinute(60), async (req, res) => {
    const all = publishedUserWorlds();
    const q = String(req.query.q ?? '').trim().toLowerCase().slice(0, 40);
    const genre = String(req.query.genre ?? '').trim().toLowerCase().slice(0, 30);
    const hit = all.filter((w) =>
      (!genre || w.data.genre.toLowerCase() === genre)
      && (!q || [w.data.name, w.data.genre, w.data.tagline ?? '', w.data.place].some((t) => t.toLowerCase().includes(q))));
    let worlds = await toWorldCards(hit.slice(0, 200), authors);
    // 기본은 최근 공개 순. popular = 이 세계관을 쓰는 공개 캐릭터가 많은 순
    if (req.query.sort === 'popular') worlds = [...worlds].sort((a, b) => b.characters - a.characters);
    // 장르 칩: 공개된 세계관에 많이 쓰인 장르부터 (검색과 무관하게 전체 기준)
    const counts = new Map<string, number>();
    for (const w of all) counts.set(w.data.genre, (counts.get(w.data.genre) ?? 0) + 1);
    const genres = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([g]) => g);
    const body: UserWorldListResponse = { worlds, genres };
    return res.json(body);
  });
  router.get('/public/:id', rateLimitPerMinute(120), async (req, res) => {
    const w = publishedUserWorld(String(req.params.id).slice(0, 40));
    if (!w) return sendError(res, 404, 'NOT_FOUND', 'World not found.');
    const [card] = await toWorldCards([w], authors);
    const viewer = await ownerOf(req);
    const body: UserWorldDetailResponse = { world: { ...card!, data: w.data, publishedAt: w.publishedAt, mine: viewer?.kind === 'user' && viewer.id === w.userId } };
    return res.json(body);
  });
  router.post('/public/:id/report', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = userWorldReportSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REPORT', 'Choose a reason.');
    const owner = await ownerOf(req);
    if (!owner) return sendError(res, 401, 'SESSION_REQUIRED', 'Sign in or start a guest preview first.');
    const id = String(req.params.id).slice(0, 40);
    const out = await store.report(id, `${owner.kind}:${owner.id}`, parsed.data.reason, parsed.data.details || null);
    if (out === 'missing') return sendError(res, 404, 'NOT_FOUND', 'World not found.');
    if (out === 'ok' && (parsed.data.reason === 'minor' || parsed.data.reason === 'real_person') && (await store.severeOpenReports(id)) >= SEVERE_HOLD_AT) {
      if (await store.hold(id, 'Hidden after several reports — waiting for review.')) await refreshUserWorlds(store);
    }
    return res.json({ ok: true, ...(out === 'already' ? { already: true } : {}) });
  });

  router.post('/draft', rateLimitPerMinute(6), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = userWorldDraftSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_DRAFT', 'Write your idea in a sentence or two.');
    const userId = await member(req, res);
    if (!userId) return;
    if (!writer) return sendError(res, 503, 'WORLD_AI_OFF', 'The world writer is not available right now.');
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), DRAFT_TIMEOUT_MS);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const out = await writer.draft(parsed.data, abort.signal);
      if (res.headersSent || res.destroyed) return;
      return res.json(out);
    } catch (e) {
      console.error(`[worlds] draft failed: ${e instanceof Error ? e.name : 'error'}`);
      if (!res.headersSent) return sendError(res, abort.signal.aborted ? 504 : 502, 'WORLD_AI_FAILED', 'The world writer could not finish. Try again.');
    } finally { clearTimeout(timeout); }
  });

  router.put('/:id', rateLimitPerMinute(30), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const id = idOf(req, res);
    if (!id) return;
    const parsed = saveUserWorldSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_WORLD', 'Check the required fields: name, genre and place.');
    const userId = await member(req, res);
    if (!userId) return;
    // 실존 인물·미성년 표현이 있는 세계관은 저장하지 않는다
    const blocked = inputBlockReason(worldText(parsed.data.data));
    if (blocked === 'real_person') return sendError(res, 422, 'WORLD_REAL_PERSON_BLOCKED', 'Worlds cannot include real people.');
    if (blocked === 'minor') return sendError(res, 422, 'WORLD_MINOR_BLOCKED', 'This text suggests a minor and cannot be saved.');
    const saved = await store.save(userId, id, parsed.data.data, USER_WORLD_LIMITS.perOwner);
    if (!saved.ok) return saved.reason === 'LIMIT' ? sendError(res, 409, 'WORLD_LIMIT', `You can keep up to ${USER_WORLD_LIMITS.perOwner} worlds.`) : sendError(res, 409, 'WORLD_ID_TAKEN', 'Use a new world id.');
    await refreshUserWorlds(store);
    const body: UserWorldSaveResponse = { world: toMine(saved.row)! };
    return res.json(body);
  });

  router.delete('/:id', rateLimitPerMinute(30), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const id = idOf(req, res);
    if (!id) return;
    const userId = await member(req, res);
    if (!userId) return;
    if (!(await store.remove(userId, id))) return sendError(res, 404, 'NOT_FOUND', 'World not found.');
    await refreshUserWorlds(store);
    return res.json({ ok: true });
  });

  const setStatus = (status: 'PENDING' | 'PRIVATE') => async (req: Request, res: Response) => {
    if (rejectCrossSite(req, res)) return;
    const id = idOf(req, res);
    if (!id) return;
    const userId = await member(req, res);
    if (!userId) return;
    const row = await store.setStatus(userId, id, status);
    if (!row) return sendError(res, 404, 'NOT_FOUND', 'World not found.');
    await refreshUserWorlds(store);
    const body: UserWorldSaveResponse = { world: toMine(row)! };
    return res.json(body);
  };
  router.post('/:id/submit', rateLimitPerMinute(10), setStatus('PENDING'));
  router.post('/:id/unpublish', rateLimitPerMinute(10), setStatus('PRIVATE'));

  return router;
}
