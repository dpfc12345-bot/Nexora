import { randomBytes } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import {
  ADMIN_UPLOAD_TYPES,
  SETTING_KEYS,
  SETTING_SCHEMAS,
  adminCharacterInputSchema,
  adminCreditGrantSchema,
  adminReorderSchema,
  adminTranslateSchema,
  adminUserPatchSchema,
  adminWorldInputSchema,
  localizeCharacter,
  type AdminCharacter,
  type AdminDashboard,
  type AdminWorld,
  type SettingKey,
  CREATOR_STATUSES,
  adminCreatorReviewSchema,
  adminCreatorReportResolveSchema,
  adminAuthorHideSchema,
  adminShortReviewSchema,
  adminUserWorldReviewSchema,
  adminUserWorldReportResolveSchema,
  userWorldSchema,
  USER_WORLD_STATUSES,
  type AdminUserWorld,
  type AdminUserWorldReport,
  type UserWorldStatus,
  adminShortReportResolveSchema,
  SHORT_STATUSES,
  type AdminAuthor,
  type AdminShort,
  type AdminShortReport,
  type ShortStatus,
  CREATOR_REPORT_STATUSES,
  type AdminCreatorReport,
  type AdminCreatorItem,
  type CreatorStatus,
} from '@nexora/shared';
import type { AdminDataStore } from '../../admin/store';
import type { AuthDependencies } from '../../auth/dependencies';
import { resolveSession } from '../../auth/session';
import type { LlmAdapter } from '../../ai/types';
import { allCharacterEntries, allWorldEntries, appSettings } from '../../content/state';
import type { ContentStore } from '../../content/store';
import { rateLimitPerMinute, sendError } from '../middleware';
import { toCreatorCharacter, type AdminCreatorRow, type CreatorStore } from '../../creator/store';
import { publicCardsByOwner, refreshPublished } from '../../creator/published';
import type { AuthorStore } from '../../authors/store';
import type { ShortStore } from '../../shorts/store';
import type { UserWorldStore } from '../../worlds/store';
import { refreshUserWorlds } from '../../worlds/cache';

export interface AdminDependencies {
  content: ContentStore;
  data: AdminDataStore;
  uploadsDir: string;
  /** 이 이메일 계정은 항상 관리자 (처음 관리자 지정용) */
  adminEmails: string[];
  /** 번역 도우미 (사내 LLM) */
  llm?: LlmAdapter;
  /** 크리에이터 캐릭터 심사 */
  creator?: CreatorStore;
  /** 작가 페이지 관리 */
  authors?: AuthorStore;
  /** 숏츠 심사·신고 */
  shorts?: ShortStore;
  /** 사용자가 만든 세계관 심사·신고 */
  worlds?: UserWorldStore;
}

type AdminUser = { id: string; email: string };
const adminOf = (res: Response) => res.locals.admin as AdminUser;
const param = (req: Request, key: string): string => String(req.params[key] ?? '');

/**
 * /v1/admin — 어드민 페이지 API.
 * 관리자(role=ADMIN 또는 ADMIN_EMAILS)만, 같은 출처 요청만, 모든 변경은 활동 기록에 남긴다.
 */
export function adminRouter(auth: AuthDependencies, deps: AdminDependencies): Router {
  const router = Router();
  const adminEmails = new Set(deps.adminEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use((req, res, next) => {
    if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the admin’s same-origin API.');
    }
    next();
  });
  router.use(async (req, res, next) => {
    try {
      const resolved = await resolveSession(req, auth.store, auth.session);
      if (!resolved) return sendError(res, 401, 'UNAUTHENTICATED', 'Please sign in to continue.');
      if (resolved.role !== 'ADMIN' && !adminEmails.has(resolved.user.email.toLowerCase())) {
        return sendError(res, 403, 'NOT_ADMIN', 'This account is not an administrator.');
      }
      res.locals.admin = resolved.user;
      next();
    } catch (error) {
      next(error);
    }
  });
  const writes = (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'DELETE' && !req.is('application/json') && !req.path.startsWith('/uploads')) {
      return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    }
    next();
  };
  router.use(writes);
  router.use(rateLimitPerMinute(300));

  const audit = (res: Response, action: string, targetType: string, targetId?: string, detail?: unknown) =>
    deps.data.writeAudit({ adminId: adminOf(res).id, adminEmail: adminOf(res).email, action, targetType, targetId, detail }).catch((e) => {
      console.warn('[admin] audit write failed', e instanceof Error ? e.message : e);
    });

  const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

  router.get('/me', (_req, res) => res.json({ user: adminOf(res) }));

  // ── 대시보드 ──
  router.get('/dashboard', wrap(async (_req, res) => {
    const s = await deps.data.stats();
    const entries = allCharacterEntries();
    const nameOf = (id: string) => {
      const c = entries.find((e) => e.character.id === id)?.character;
      return c ? localizeCharacter(c, 'ko').name : id;
    };
    const body: AdminDashboard = {
      users: s.users,
      activity: s.activity,
      guest: s.guest,
      credits: s.credits,
      content: {
        characters: entries.length,
        published: entries.filter((e) => e.published).length,
        worlds: allWorldEntries().length,
        withVideo: entries.filter((e) => e.character.videoUrl).length,
      },
      topLiked: [...s.likesByCharacter].sort((a, b) => b.likes - a.likes).slice(0, 10).map((l) => ({ ...l, name: nameOf(l.characterId) })),
      signupsByDay: s.signupsByDay,
    };
    res.json(body);
  }));

  // ── 캐릭터 ──
  const toAdminCharacter = (id: string): AdminCharacter | undefined => {
    const e = allCharacterEntries().find((x) => x.character.id === id);
    return e && { character: e.character, published: e.published, sortOrder: e.sortOrder, updatedAt: e.updatedAt.toISOString() };
  };
  router.get('/characters', (_req, res) => {
    res.json({
      characters: allCharacterEntries().map((e): AdminCharacter => ({
        character: e.character, published: e.published, sortOrder: e.sortOrder, updatedAt: e.updatedAt.toISOString(),
      })),
    });
  });
  router.get('/characters/:id', (req, res) => {
    const c = toAdminCharacter(param(req, 'id'));
    return c ? res.json(c) : sendError(res, 404, 'NOT_FOUND', 'Character not found.');
  });
  router.put('/characters/:id', wrap(async (req, res) => {
    const parsed = adminCharacterInputSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_CHARACTER', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    if (parsed.data.character.id !== param(req, 'id')) return sendError(res, 400, 'ID_MISMATCH', 'Character id does not match the URL.');
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(parsed.data.character.id) || parsed.data.character.id.startsWith('my-')) {
      return sendError(res, 400, 'INVALID_ID', 'Use lowercase letters, numbers, - or _ (not starting with my-).');
    }
    const { created } = await deps.content.saveCharacter(parsed.data.character, parsed.data.published);
    await audit(res, created ? 'character.create' : 'character.update', 'character', parsed.data.character.id, { published: parsed.data.published });
    res.status(created ? 201 : 200).json(toAdminCharacter(parsed.data.character.id));
  }));
  router.delete('/characters/:id', wrap(async (req, res) => {
    const ok = await deps.content.deleteCharacter(param(req, 'id'));
    if (!ok) return sendError(res, 404, 'NOT_FOUND', 'Character not found.');
    await audit(res, 'character.delete', 'character', param(req, 'id'));
    res.status(204).end();
  }));
  router.post('/characters/reorder', wrap(async (req, res) => {
    const parsed = adminReorderSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_ORDER', 'Send { ids: string[] }.');
    await deps.content.reorderCharacters(parsed.data.ids);
    await audit(res, 'character.reorder', 'character', undefined, { count: parsed.data.ids.length });
    res.status(204).end();
  }));

  // ── 세계관 ──
  const worldList = (): AdminWorld[] => {
    const chars = allCharacterEntries();
    return allWorldEntries().map((e) => ({
      world: e.world, published: e.published, sortOrder: e.sortOrder, updatedAt: e.updatedAt.toISOString(),
      characterCount: chars.filter((c) => c.character.worldId === e.world.id).length,
    }));
  };
  router.get('/worlds', (_req, res) => res.json({ worlds: worldList() }));
  router.put('/worlds/:id', wrap(async (req, res) => {
    const parsed = adminWorldInputSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_WORLD', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    if (parsed.data.world.id !== param(req, 'id')) return sendError(res, 400, 'ID_MISMATCH', 'World id does not match the URL.');
    const { created } = await deps.content.saveWorld(parsed.data.world, parsed.data.published);
    await audit(res, created ? 'world.create' : 'world.update', 'world', parsed.data.world.id, { published: parsed.data.published });
    res.status(created ? 201 : 200).json(worldList().find((w) => w.world.id === parsed.data.world.id));
  }));
  router.delete('/worlds/:id', wrap(async (req, res) => {
    const id = param(req, 'id');
    const used = allCharacterEntries().filter((c) => c.character.worldId === id).length;
    if (used) return sendError(res, 409, 'WORLD_IN_USE', `${used} character(s) still belong to this world. Move or hide them first.`);
    const ok = await deps.content.deleteWorld(id);
    if (!ok) return sendError(res, 404, 'NOT_FOUND', 'World not found.');
    await audit(res, 'world.delete', 'world', id);
    res.status(204).end();
  }));
  router.post('/worlds/reorder', wrap(async (req, res) => {
    const parsed = adminReorderSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_ORDER', 'Send { ids: string[] }.');
    await deps.content.reorderWorlds(parsed.data.ids);
    await audit(res, 'world.reorder', 'world');
    res.status(204).end();
  }));

  // ── 홈 화면·공지·운영 설정 ──
  router.get('/settings', (_req, res) => res.json(appSettings()));
  router.put('/settings/:key', wrap(async (req, res) => {
    const key = param(req, 'key') as SettingKey;
    if (!SETTING_KEYS.includes(key)) return sendError(res, 404, 'NOT_FOUND', 'Unknown setting.');
    const parsed = SETTING_SCHEMAS[key].safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_SETTING', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    await deps.content.saveSetting(key, parsed.data as never);
    await audit(res, 'setting.update', 'setting', key);
    res.json(appSettings()[key]);
  }));

  // ── 회원 ──
  router.get('/users', wrap(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 30));
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 254) : '';
    res.json({ ...(await deps.data.listUsers({ q: q || undefined, page, pageSize })), page, pageSize });
  }));
  router.get('/users/:id', wrap(async (req, res) => {
    const user = await deps.data.getUser(param(req, 'id'));
    return user ? res.json(user) : sendError(res, 404, 'NOT_FOUND', 'User not found.');
  }));
  router.patch('/users/:id', wrap(async (req, res) => {
    const parsed = adminUserPatchSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_PATCH', 'Send role and/or status.');
    const id = param(req, 'id');
    const removingAdmin = parsed.data.role === 'USER' || parsed.data.status === 'SUSPENDED';
    if (removingAdmin) {
      if (id === adminOf(res).id) return sendError(res, 409, 'SELF_LOCKOUT', 'You can’t remove your own admin access or suspend yourself.');
      const target = await deps.data.getUser(id);
      if (target?.role === 'ADMIN' && target.status === 'ACTIVE' && (await deps.data.countActiveAdmins()) <= 1) {
        return sendError(res, 409, 'LAST_ADMIN', 'At least one active administrator must remain.');
      }
    }
    const user = await deps.data.updateUser(id, parsed.data);
    if (!user) return sendError(res, 404, 'NOT_FOUND', 'User not found.');
    await audit(res, 'user.update', 'user', id, { ...parsed.data, email: user.email });
    res.json(user);
  }));
  router.post('/users/:id/credits', wrap(async (req, res) => {
    const parsed = adminCreditGrantSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_AMOUNT', 'Send a non-zero whole amount and a reason.');
    const balance = await deps.data.grantCredits(param(req, 'id'), parsed.data.amount);
    if (balance === null) return sendError(res, 404, 'NOT_FOUND', 'User not found.');
    await audit(res, 'user.credits', 'user', param(req, 'id'), parsed.data);
    res.json({ balance });
  }));

  // ── 크리에이터 캐릭터 심사 ──
  const creatorItem = (r: AdminCreatorRow): AdminCreatorItem | null => {
    const base = toCreatorCharacter(r);
    if (!base) return null;
    return {
      ...base,
      name: r.name,
      owner: r.userId ? { kind: 'user', id: r.userId, email: r.ownerEmail ?? null } : { kind: 'guest', id: r.guestTrialId ?? '' },
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewedBy: r.reviewedBy,
    };
  };
  router.get('/creator', wrap(async (req, res) => {
    if (!deps.creator) return sendError(res, 503, 'CREATOR_OFF', 'Creator storage is not connected.');
    const status = (CREATOR_STATUSES as readonly string[]).includes(String(req.query.status)) ? (String(req.query.status) as CreatorStatus) : undefined;
    const rows = await deps.creator.adminList({ ...(status ? { status } : {}), take: 200 });
    res.json({ characters: rows.map(creatorItem).filter((x): x is AdminCreatorItem => x !== null) });
  }));
  router.get('/creator/:id', wrap(async (req, res) => {
    if (!deps.creator) return sendError(res, 503, 'CREATOR_OFF', 'Creator storage is not connected.');
    const row = await deps.creator.adminGet(param(req, 'id'));
    const item = row ? creatorItem(row) : null;
    return item ? res.json({ character: item }) : sendError(res, 404, 'NOT_FOUND', 'Character not found.');
  }));
  router.post('/creator/:id/review', wrap(async (req, res) => {
    if (!deps.creator) return sendError(res, 503, 'CREATOR_OFF', 'Creator storage is not connected.');
    const parsed = adminCreatorReviewSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REVIEW', parsed.error.issues.map((i) => i.message).join('; '));
    const id = param(req, 'id');
    const { status, note, rating, version } = parsed.data;
    const current = await deps.creator.adminGet(id);
    if (!current) return sendError(res, 404, 'NOT_FOUND', 'Character not found.');
    // 게스트 체험 세션의 캐릭터는 공개하지 않는다 (책임질 계정이 없다)
    if (status === 'PUBLISHED' && !current.userId) return sendError(res, 409, 'OWNER_NOT_MEMBER', 'Only characters made by signed-in members can be published.');
    // 창작자가 공개 신청하지 않은 캐릭터는 공개하지 않는다 (공개 신청 때 하는 미성년·실존 인물 검사를 건너뛰지 않게)
    if (status === 'PUBLISHED' && current.status === 'PRIVATE') return sendError(res, 409, 'NOT_SUBMITTED', 'The creator has not submitted this character for review.');
    const updated = await deps.creator.review(id, { status, reviewNote: note || null, reviewedBy: adminOf(res).email, version, ...(rating ? { rating } : {}) });
    if (!updated) return sendError(res, 409, 'CHANGED_SINCE_VIEWED', 'The creator changed this character after you opened it. Reload and review the latest version.');
    await refreshPublished(deps.creator);
    await audit(res, `creator.${status.toLowerCase()}`, 'creator_character', id, { version, ...(rating ? { rating } : {}), ...(note ? { note } : {}) });
    res.json({ character: creatorItem(updated) });
  }));

  // ── 크리에이터 캐릭터 신고 ──
  router.get('/creator-reports', wrap(async (req, res) => {
    if (!deps.creator) return sendError(res, 503, 'CREATOR_OFF', 'Creator storage is not connected.');
    const status = typeof req.query.status === 'string' && (CREATOR_REPORT_STATUSES as readonly string[]).includes(req.query.status) ? req.query.status : undefined;
    const rows = await deps.creator.adminReports({ ...(status ? { status } : {}), take: 200 });
    const reports: AdminCreatorReport[] = rows.map((r) => ({
      id: r.id, characterId: r.characterId, characterName: r.characterName, characterStatus: r.characterStatus as AdminCreatorReport['characterStatus'],
      reason: r.reason as AdminCreatorReport['reason'], details: r.details, status: r.status as AdminCreatorReport['status'], note: r.note,
      openCount: r.openCount, reporter: r.reporterKey.startsWith('user:') ? 'user' : 'guest',
      createdAt: r.createdAt.toISOString(), resolvedAt: r.resolvedAt?.toISOString() ?? null, resolvedBy: r.resolvedBy,
    }));
    res.json({ reports });
  }));
  router.post('/creator-reports/:id/resolve', wrap(async (req, res) => {
    if (!deps.creator) return sendError(res, 503, 'CREATOR_OFF', 'Creator storage is not connected.');
    const parsed = adminCreatorReportResolveSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_RESOLVE', 'Choose an action and write a short note.');
    const id = param(req, 'id');
    const done = await deps.creator.resolveReport(id, parsed.data.action, parsed.data.note, adminOf(res).email);
    if (!done) return sendError(res, 409, 'ALREADY_HANDLED', 'This report was already handled.');
    if (parsed.data.action === 'takedown') await refreshPublished(deps.creator);
    await audit(res, `creator.report.${parsed.data.action}`, 'creator_character', done.characterId, { report: id, note: parsed.data.note });
    res.json({ ok: true });
  }));

  // ── 작가 페이지 ──
  router.get('/authors', wrap(async (req, res) => {
    if (!deps.authors) return sendError(res, 503, 'AUTHORS_OFF', 'Author storage is not connected.');
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const rows = await deps.authors.adminList({ ...(q ? { q } : {}), take: 200 });
    const authors: AdminAuthor[] = rows.map((r) => ({
      id: r.id, name: r.name, bio: r.bio, email: r.email, followers: r.followerCount, characters: publicCardsByOwner(`user:${r.userId}`).length,
      hidden: r.hidden, hiddenNote: r.hiddenNote, createdAt: r.createdAt.toISOString(),
    }));
    res.json({ authors });
  }));
  router.post('/authors/:id/hide', wrap(async (req, res) => {
    if (!deps.authors) return sendError(res, 503, 'AUTHORS_OFF', 'Author storage is not connected.');
    const parsed = adminAuthorHideSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_HIDE', 'Send hidden true/false and a short note.');
    const id = param(req, 'id');
    const row = await deps.authors.setHidden(id, parsed.data.hidden, parsed.data.note || null);
    if (!row) return sendError(res, 404, 'NOT_FOUND', 'Author not found.');
    await refreshPublished(deps.creator);
    await audit(res, parsed.data.hidden ? 'author.hide' : 'author.show', 'author', id, { ...(parsed.data.note ? { note: parsed.data.note } : {}) });
    res.json({ ok: true });
  }));

  // ── 숏츠 (공개 영상) 심사 · 신고 ──
  router.get('/shorts', wrap(async (req, res) => {
    if (!deps.shorts) return sendError(res, 503, 'SHORTS_OFF', 'Shorts storage is not connected.');
    const status = (SHORT_STATUSES as readonly string[]).includes(String(req.query.status)) ? (String(req.query.status) as ShortStatus) : undefined;
    const rows = await deps.shorts.adminList({ ...(status ? { status } : {}), take: 200 });
    const shorts: AdminShort[] = rows.map((r) => ({
      id: r.id, title: r.title, caption: r.caption, url: r.url, aspectRatio: r.aspectRatio, durationSec: r.durationSec, status: r.status as ShortStatus,
      reviewNote: r.reviewNote, reviewedBy: r.reviewedBy, reviewedAt: r.reviewedAt?.toISOString() ?? null, views: r.viewCount, likes: r.likeCount, createdAt: r.createdAt.toISOString(),
      characterId: r.characterId, characterName: r.characterName, ownerEmail: r.ownerEmail, usesOthersCharacter: !!r.originOwnerKey, prompt: r.prompt, openReports: r.openReports,
    }));
    res.json({ shorts });
  }));
  router.post('/shorts/:id/review', wrap(async (req, res) => {
    if (!deps.shorts) return sendError(res, 503, 'SHORTS_OFF', 'Shorts storage is not connected.');
    const parsed = adminShortReviewSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REVIEW', parsed.error.issues.map((i) => i.message).join('; '));
    const id = param(req, 'id');
    const row = await deps.shorts.review(id, { status: parsed.data.status, note: parsed.data.note || null, by: adminOf(res).email });
    if (!row) return sendError(res, 404, 'NOT_FOUND', 'Video not found.');
    await audit(res, `short.${parsed.data.status.toLowerCase()}`, 'short_video', id, { ...(parsed.data.note ? { note: parsed.data.note } : {}) });
    res.json({ ok: true });
  }));
  router.get('/short-reports', wrap(async (req, res) => {
    if (!deps.shorts) return sendError(res, 503, 'SHORTS_OFF', 'Shorts storage is not connected.');
    const status = typeof req.query.status === 'string' && (CREATOR_REPORT_STATUSES as readonly string[]).includes(req.query.status) ? req.query.status : undefined;
    const rows = await deps.shorts.adminReports({ ...(status ? { status } : {}), take: 200 });
    const reports: AdminShortReport[] = rows.map((r) => ({
      id: r.id, shortId: r.shortId, title: r.title, shortStatus: r.shortStatus as ShortStatus, reason: r.reason as AdminShortReport['reason'], details: r.details,
      status: r.status as AdminShortReport['status'], note: r.note, reporter: r.reporterKey.startsWith('user:') ? 'user' : 'guest', createdAt: r.createdAt.toISOString(),
    }));
    res.json({ reports });
  }));
  router.post('/short-reports/:id/resolve', wrap(async (req, res) => {
    if (!deps.shorts) return sendError(res, 503, 'SHORTS_OFF', 'Shorts storage is not connected.');
    const parsed = adminShortReportResolveSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_RESOLVE', 'Choose an action and write a short note.');
    const id = param(req, 'id');
    const done = await deps.shorts.resolveReport(id, parsed.data.action, parsed.data.note, adminOf(res).email);
    if (!done) return sendError(res, 409, 'ALREADY_HANDLED', 'This report was already handled.');
    await audit(res, `short.report.${parsed.data.action}`, 'short_video', done.shortId, { report: id, note: parsed.data.note });
    res.json({ ok: true });
  }));

  // ── 사용자가 만든 세계관 심사 · 신고 ──
  router.get('/user-worlds', wrap(async (req, res) => {
    if (!deps.worlds) return sendError(res, 503, 'WORLDS_OFF', 'World storage is not connected.');
    const status = (USER_WORLD_STATUSES as readonly string[]).includes(String(req.query.status)) ? (String(req.query.status) as UserWorldStatus) : undefined;
    const rows = await deps.worlds.adminList({ ...(status ? { status } : {}), take: 200 });
    const worlds: AdminUserWorld[] = rows.flatMap((r) => {
      const data = userWorldSchema.safeParse(r.data);
      return data.success ? [{
        id: r.id, data: data.data, status: r.status as UserWorldStatus, version: r.version, reviewNote: r.reviewNote, reviewedBy: r.reviewedBy,
        reviewedAt: r.reviewedAt?.toISOString() ?? null, ownerEmail: r.ownerEmail, openReports: r.openReports, updatedAt: r.updatedAt.toISOString(),
      }] : [];
    });
    res.json({ worlds });
  }));
  router.post('/user-worlds/:id/review', wrap(async (req, res) => {
    if (!deps.worlds) return sendError(res, 503, 'WORLDS_OFF', 'World storage is not connected.');
    const parsed = adminUserWorldReviewSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REVIEW', parsed.error.issues.map((i) => i.message).join('; '));
    const id = param(req, 'id');
    const row = await deps.worlds.review(id, { status: parsed.data.status, note: parsed.data.note || null, by: adminOf(res).email, version: parsed.data.version });
    if (!row) return sendError(res, 409, 'CHANGED_SINCE_VIEWED', 'The creator changed this world after you opened it. Reload and review the latest version.');
    await refreshUserWorlds(deps.worlds);
    await audit(res, `world.${parsed.data.status.toLowerCase()}`, 'user_world', id, { version: parsed.data.version, ...(parsed.data.note ? { note: parsed.data.note } : {}) });
    res.json({ ok: true });
  }));
  router.get('/user-world-reports', wrap(async (_req, res) => {
    if (!deps.worlds) return sendError(res, 503, 'WORLDS_OFF', 'World storage is not connected.');
    const rows = await deps.worlds.adminReports(200);
    const reports: AdminUserWorldReport[] = rows.map((r) => ({
      id: r.id, worldId: r.worldId, name: r.name, worldStatus: r.worldStatus as UserWorldStatus, reason: r.reason as AdminUserWorldReport['reason'], details: r.details,
      reporter: r.reporterKey.startsWith('user:') ? 'user' : 'guest', createdAt: r.createdAt.toISOString(),
    }));
    res.json({ reports });
  }));
  router.post('/user-world-reports/:id/resolve', wrap(async (req, res) => {
    if (!deps.worlds) return sendError(res, 503, 'WORLDS_OFF', 'World storage is not connected.');
    const parsed = adminUserWorldReportResolveSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_RESOLVE', 'Choose an action and write a short note.');
    const id = param(req, 'id');
    const done = await deps.worlds.resolveReport(id, parsed.data.action, parsed.data.note, adminOf(res).email);
    if (!done) return sendError(res, 409, 'ALREADY_HANDLED', 'This report was already handled.');
    if (parsed.data.action === 'takedown') await refreshUserWorlds(deps.worlds);
    await audit(res, `world.report.${parsed.data.action}`, 'user_world', done.worldId, { report: id, note: parsed.data.note });
    res.json({ ok: true });
  }));

  // ── 활동 기록 ──
  router.get('/audit', wrap(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    res.json({ ...(await deps.data.listAudit(page, 50)), page, pageSize: 50 });
  }));

  // ── 파일 업로드 (이미지·영상) ──
  const maxBytes = Math.max(...Object.values(ADMIN_UPLOAD_TYPES).map((t) => t.maxBytes));
  router.post(
    '/uploads',
    rateLimitPerMinute(30),
    express.raw({ type: Object.keys(ADMIN_UPLOAD_TYPES), limit: maxBytes }),
    wrap(async (req, res) => {
      const type = (req.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      const rule = ADMIN_UPLOAD_TYPES[type];
      const body = req.body as unknown;
      if (!rule || !Buffer.isBuffer(body) || body.length === 0) {
        return sendError(res, 415, 'UNSUPPORTED_FILE', 'Upload a PNG, JPEG, WebP image or an MP4 video.');
      }
      if (body.length > rule.maxBytes) return sendError(res, 413, 'FILE_TOO_LARGE', 'File is too large.');
      if (!looksLike(type, body)) return sendError(res, 415, 'UNSUPPORTED_FILE', 'The file content does not match its type.');
      const name = `${type.startsWith('video') ? 'vid' : 'img'}-${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${rule.ext}`;
      await writeFile(path.join(deps.uploadsDir, name), body, { flag: 'wx' });
      await audit(res, 'file.upload', 'file', name, { type, bytes: body.length });
      res.status(201).json({ url: `v1/files/${name}`, name, bytes: body.length });
    }),
  );
  router.delete('/uploads/:name', wrap(async (req, res) => {
    const name = param(req, 'name');
    if (!/^(img|vid)-[a-z0-9]+-[a-f0-9]{12}\.(png|jpg|webp|mp4)$/.test(name)) return sendError(res, 404, 'NOT_FOUND', 'Not found.');
    await unlink(path.join(deps.uploadsDir, name)).catch(() => undefined);
    await audit(res, 'file.delete', 'file', name);
    res.status(204).end();
  }));

  // ── 번역 도우미 ──
  router.post('/translate', rateLimitPerMinute(30), wrap(async (req, res) => {
    if (!deps.llm) return sendError(res, 503, 'TRANSLATE_UNAVAILABLE', 'Translation is not available.');
    const parsed = adminTranslateSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_TRANSLATE', 'Send { target, fields }.');
    const { target, fields, note } = parsed.data;
    const LANG = { ko: 'Korean', ja: 'Japanese', zh: 'Simplified Chinese', ar: 'Arabic', en: 'English' } as const;
    const result = await deps.llm.chat({
      temperature: 0.3,
      maxOutputTokens: 3000,
      messages: [
        {
          role: 'system',
          content:
            `You translate content for JUSTU, a consumer AI-character chat app (anime-style romance and story characters). ` +
            `Translate every value of the JSON object into natural, idiomatic ${LANG[target]} for app users — not literal. ` +
            `Keep proper nouns as natural transliterations, keep arrays as arrays of the same length, keep keys unchanged. ` +
            `Opening lines, sampleLines and other dialogue must keep the speaker's personality and speech level; neverDo items are short rules about the character, translate them as plain rules. ` +
            (note ? `Note: ${note} ` : '') +
            `Reply with only the JSON object, no explanation.`,
        },
        { role: 'user', content: JSON.stringify(fields) },
      ],
    });
    const text = result.content.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try {
      const out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, unknown>;
      const clean: Record<string, string | string[]> = {};
      for (const [k, v] of Object.entries(fields)) {
        const t = out[k];
        if (Array.isArray(v) && Array.isArray(t)) clean[k] = t.map(String);
        else if (typeof v === 'string' && typeof t === 'string') clean[k] = t;
      }
      res.json({ fields: clean });
    } catch {
      sendError(res, 502, 'TRANSLATE_FAILED', 'The translation could not be read. Try again.');
    }
  }));

  return router;
}

/** 확장자만 바꾼 파일을 막기 위해 파일 앞부분(매직 넘버)을 확인한다 */
function looksLike(type: string, b: Buffer): boolean {
  if (type === 'image/png') return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === 'image/webp') return b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP';
  if (type === 'video/mp4') return b.subarray(4, 8).toString('ascii') === 'ftyp';
  return false;
}
