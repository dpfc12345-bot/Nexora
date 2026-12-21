import type { PrismaClient } from '@nexora/db';
import type { UserWorld, UserWorldStatus } from '@nexora/shared';

/** 사용자가 만든 세계관 저장소. 회원만 만든다. */
export interface UserWorldRow {
  id: string;
  userId: string;
  data: unknown;
  name: string;
  status: string;
  reviewNote: string | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}
export type AdminUserWorldRow = UserWorldRow & { ownerEmail: string; openReports: number };
export interface UserWorldReportRow { id: string; worldId: string; name: string; worldStatus: string; reporterKey: string; reason: string; details: string | null; createdAt: Date }
export type SaveWorldResult = { ok: true; row: UserWorldRow; wasPublished: boolean } | { ok: false; reason: 'LIMIT' | 'TAKEN' };

export const SEVERE_WORLD_REASONS = ['minor', 'real_person'];

export interface UserWorldStore {
  mine(userId: string): Promise<UserWorldRow[]>;
  get(userId: string, id: string): Promise<UserWorldRow | null>;
  /** 없으면 만들고, 있으면 버전을 올려 저장. 공개 중이던 세계관을 고치면 다시 심사 대기 */
  save(userId: string, id: string, data: UserWorld, maxPerOwner: number): Promise<SaveWorldResult>;
  remove(userId: string, id: string): Promise<boolean>;
  setStatus(userId: string, id: string, status: 'PENDING' | 'PRIVATE'): Promise<UserWorldRow | null>;
  /** 메모리 캐시용: 반려되지 않은 세계관 전부 (최근 수정 순) */
  usable(take: number): Promise<UserWorldRow[]>;
  report(worldId: string, reporterKey: string, reason: string, details: string | null): Promise<'ok' | 'already' | 'missing'>;
  severeOpenReports(worldId: string): Promise<number>;
  hold(id: string, note: string): Promise<boolean>;
  // ── 어드민 ──
  adminList(filter: { status?: UserWorldStatus; take: number }): Promise<AdminUserWorldRow[]>;
  /** 어드민이 본 버전(version)에만 적용. 그 사이 고쳐졌으면 null */
  review(id: string, input: { status: 'PUBLISHED' | 'REJECTED'; note: string | null; by: string; version: number }): Promise<UserWorldRow | null>;
  adminReports(take: number): Promise<UserWorldReportRow[]>;
  resolveReport(id: string, action: 'takedown' | 'dismiss', note: string, by: string): Promise<{ worldId: string } | null>;
}

export function createUserWorldStore(db: PrismaClient): UserWorldStore {
  return {
    mine: (userId) => db.userWorld.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
    get: (userId, id) => db.userWorld.findFirst({ where: { id, userId } }),
    async save(userId, id, data, maxPerOwner) {
      return db.$transaction(async (tx) => {
        const old = await tx.userWorld.findUnique({ where: { id } });
        if (old && old.userId !== userId) return { ok: false as const, reason: 'TAKEN' as const };
        if (!old) {
          if ((await tx.userWorld.count({ where: { userId } })) >= maxPerOwner) return { ok: false as const, reason: 'LIMIT' as const };
          const row = await tx.userWorld.create({ data: { id, userId, data, name: data.name } });
          return { ok: true as const, row, wasPublished: false };
        }
        const wasPublished = old.status === 'PUBLISHED';
        const row = await tx.userWorld.update({
          where: { id },
          data: { data, name: data.name, version: old.version + 1, ...(wasPublished || old.status === 'REJECTED' ? { status: wasPublished ? 'PENDING' : 'PRIVATE', reviewNote: wasPublished ? null : old.reviewNote } : {}) },
        });
        return { ok: true as const, row, wasPublished };
      });
    },
    remove: async (userId, id) => (await db.userWorld.deleteMany({ where: { id, userId } })).count > 0,
    async setStatus(userId, id, status) {
      const n = await db.userWorld.updateMany({ where: { id, userId }, data: { status, ...(status === 'PENDING' ? { reviewNote: null } : {}) } });
      return n.count ? db.userWorld.findUnique({ where: { id } }) : null;
    },
    usable: (take) => db.userWorld.findMany({ where: { status: { not: 'REJECTED' } }, orderBy: { updatedAt: 'desc' }, take }),
    async report(worldId, reporterKey, reason, details) {
      const row = await db.userWorld.findFirst({ where: { id: worldId, status: 'PUBLISHED' }, select: { id: true } });
      if (!row) return 'missing';
      return (await db.userWorldReport.createMany({ data: [{ worldId, reporterKey, reason, details }], skipDuplicates: true })).count ? 'ok' : 'already';
    },
    severeOpenReports: (worldId) => db.userWorldReport.count({ where: { worldId, status: 'OPEN', reason: { in: SEVERE_WORLD_REASONS } } }),
    hold: async (id, note) => (await db.userWorld.updateMany({ where: { id, status: 'PUBLISHED' }, data: { status: 'PENDING', reviewNote: note } })).count > 0,
    async adminList({ status, take }) {
      const rows = await db.userWorld.findMany({
        where: status ? { status } : { status: { not: 'PRIVATE' } }, orderBy: { updatedAt: status === 'PENDING' ? 'asc' : 'desc' }, take,
        include: { user: { select: { email: true } }, _count: { select: { reports: { where: { status: 'OPEN' } } } } },
      });
      return rows.map(({ user, _count, ...r }) => ({ ...r, ownerEmail: user.email, openReports: _count.reports }));
    },
    async review(id, { status, note, by, version }) {
      const n = await db.userWorld.updateMany({ where: { id, version, status: { not: 'PRIVATE' } }, data: { status, reviewNote: note, reviewedBy: by, reviewedAt: new Date() } });
      return n.count ? db.userWorld.findUnique({ where: { id } }) : null;
    },
    async adminReports(take) {
      const rows = await db.userWorldReport.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take, include: { world: { select: { name: true, status: true } } } });
      return rows.map(({ world, ...r }) => ({ id: r.id, worldId: r.worldId, name: world.name, worldStatus: world.status, reporterKey: r.reporterKey, reason: r.reason, details: r.details, createdAt: r.createdAt }));
    },
    async resolveReport(id, action, note, by) {
      return db.$transaction(async (tx) => {
        const report = await tx.userWorldReport.findFirst({ where: { id, status: 'OPEN' } });
        if (!report) return null;
        const done = { note, resolvedBy: by, resolvedAt: new Date() };
        if (action === 'takedown') {
          await tx.userWorld.update({ where: { id: report.worldId }, data: { status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: new Date() } });
          await tx.userWorldReport.updateMany({ where: { worldId: report.worldId, status: 'OPEN' }, data: { status: 'RESOLVED', ...done } });
        } else await tx.userWorldReport.update({ where: { id }, data: { status: 'DISMISSED', ...done } });
        return { worldId: report.worldId };
      });
    },
  };
}

export function createInMemoryUserWorldStore(emailOf: (userId: string) => string = (id) => `${id}@test.local`): UserWorldStore {
  const rows = new Map<string, UserWorldRow>();
  type Rep = { id: string; worldId: string; reporterKey: string; reason: string; details: string | null; status: string; createdAt: Date };
  const reports: Rep[] = [];
  let seq = 0;
  let clock = Date.now();
  const tick = () => new Date(++clock);
  return {
    mine: async (userId) => [...rows.values()].filter((r) => r.userId === userId).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    get: async (userId, id) => { const r = rows.get(id); return r && r.userId === userId ? r : null; },
    async save(userId, id, data, maxPerOwner) {
      const old = rows.get(id);
      if (old && old.userId !== userId) return { ok: false, reason: 'TAKEN' };
      if (!old) {
        if ([...rows.values()].filter((r) => r.userId === userId).length >= maxPerOwner) return { ok: false, reason: 'LIMIT' };
        const t = tick();
        const row: UserWorldRow = { id, userId, data, name: data.name, status: 'PRIVATE', reviewNote: null, reviewedAt: null, reviewedBy: null, version: 1, createdAt: t, updatedAt: t };
        rows.set(id, row);
        return { ok: true, row, wasPublished: false };
      }
      const wasPublished = old.status === 'PUBLISHED';
      const row = { ...old, data, name: data.name, version: old.version + 1, updatedAt: tick(), ...(wasPublished ? { status: 'PENDING', reviewNote: null } : old.status === 'REJECTED' ? { status: 'PRIVATE' } : {}) };
      rows.set(id, row);
      return { ok: true, row, wasPublished };
    },
    async remove(userId, id) { const r = rows.get(id); if (!r || r.userId !== userId) return false; rows.delete(id); return true; },
    async setStatus(userId, id, status) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return null;
      const next = { ...r, status, ...(status === 'PENDING' ? { reviewNote: null } : {}), updatedAt: tick() };
      rows.set(id, next);
      return next;
    },
    usable: async (take) => [...rows.values()].filter((r) => r.status !== 'REJECTED').slice(0, take),
    async report(worldId, reporterKey, reason, details) {
      if (rows.get(worldId)?.status !== 'PUBLISHED') return 'missing';
      if (reports.some((x) => x.worldId === worldId && x.reporterKey === reporterKey)) return 'already';
      reports.push({ id: `wr${++seq}`, worldId, reporterKey, reason, details, status: 'OPEN', createdAt: tick() });
      return 'ok';
    },
    severeOpenReports: async (worldId) => reports.filter((x) => x.worldId === worldId && x.status === 'OPEN' && SEVERE_WORLD_REASONS.includes(x.reason)).length,
    async hold(id, note) { const r = rows.get(id); if (!r || r.status !== 'PUBLISHED') return false; rows.set(id, { ...r, status: 'PENDING', reviewNote: note }); return true; },
    adminList: async ({ status, take }) => [...rows.values()].filter((r) => (status ? r.status === status : r.status !== 'PRIVATE')).slice(0, take)
      .map((r) => ({ ...r, ownerEmail: emailOf(r.userId), openReports: reports.filter((x) => x.worldId === r.id && x.status === 'OPEN').length })),
    async review(id, { status, note, by, version }) {
      const r = rows.get(id);
      if (!r || r.version !== version || r.status === 'PRIVATE') return null;
      const next = { ...r, status, reviewNote: note, reviewedBy: by, reviewedAt: tick() };
      rows.set(id, next);
      return next;
    },
    adminReports: async (take) => reports.filter((x) => x.status === 'OPEN').slice(0, take).map((x) => ({ id: x.id, worldId: x.worldId, name: rows.get(x.worldId)?.name ?? '', worldStatus: rows.get(x.worldId)?.status ?? 'REJECTED', reporterKey: x.reporterKey, reason: x.reason, details: x.details, createdAt: x.createdAt })),
    async resolveReport(id, action, note, by) {
      const rep = reports.find((x) => x.id === id && x.status === 'OPEN');
      if (!rep) return null;
      if (action === 'takedown') {
        const r = rows.get(rep.worldId);
        if (r) rows.set(r.id, { ...r, status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: tick() });
        for (const x of reports) if (x.worldId === rep.worldId && x.status === 'OPEN') x.status = 'RESOLVED';
      } else rep.status = 'DISMISSED';
      return { worldId: rep.worldId };
    },
  };
}
