import type { PrismaClient } from '@nexora/db';
import type { ShortStatus } from '@nexora/shared';

/** 숏츠(공개 게재한 영상) 저장소. 게재는 회원만. */
export interface ShortRow {
  id: string;
  jobId: string;
  userId: string;
  characterId: string;
  characterName: string;
  originOwnerKey: string | null;
  title: string;
  caption: string | null;
  url: string;
  aspectRatio: string;
  durationSec: number;
  status: string;
  reviewNote: string | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  viewCount: number;
  likeCount: number;
  createdAt: Date;
}
export type NewShort = Pick<ShortRow, 'jobId' | 'userId' | 'characterId' | 'characterName' | 'originOwnerKey' | 'title' | 'caption' | 'url' | 'aspectRatio' | 'durationSec'>;
export type AdminShortRow = ShortRow & { ownerEmail: string; prompt: string | null; openReports: number };
export interface ShortReportRow {
  id: string; shortId: string; title: string; shortStatus: string; reporterKey: string; reason: string; details: string | null;
  status: string; note: string | null; createdAt: Date;
}

export const SEVERE_SHORT_REASONS = ['minor', 'real_person'];

export interface ShortStore {
  /** 게재 신청. 같은 작업을 이미 올렸으면: 반려된 것은 다시 신청(PENDING), 그 밖에는 'exists' */
  /** publish: 심사 없이 바로 공개 (테스트 기간 설정) */
  submit(input: NewShort, opts?: { publish?: boolean }): Promise<ShortRow | 'exists'>;
  mine(userId: string): Promise<ShortRow[]>;
  /** 내 게재를 내린다 (지운다) */
  remove(userId: string, id: string): Promise<boolean>;
  get(id: string): Promise<ShortRow | null>;
  /** 공개된 숏츠, 최근 승인 순. cursor 다음부터 */
  feed(take: number, cursor?: { at: Date; id: string }): Promise<ShortRow[]>;
  byUser(userId: string, take: number): Promise<ShortRow[]>;
  addView(id: string): Promise<number | null>;
  /** 좋아요 켜기·끄기 (공개 중인 영상만). 이미 그 상태면 그대로 */
  setLike(shortId: string, likerKey: string, on: boolean): Promise<{ likes: number; liked: boolean } | null>;
  /** ids 가운데 이 사람이 좋아요한 것 */
  likedOf(likerKey: string, ids: string[]): Promise<Set<string>>;
  report(shortId: string, reporterKey: string, reason: string, details: string | null): Promise<'ok' | 'already' | 'missing'>;
  severeOpenReports(shortId: string): Promise<number>;
  /** 공개 중인 영상을 심사 대기로 돌린다 (신고 누적) */
  hold(id: string, note: string): Promise<boolean>;
  // ── 어드민 ──
  adminList(filter: { status?: ShortStatus; take: number }): Promise<AdminShortRow[]>;
  review(id: string, input: { status: 'PUBLISHED' | 'REJECTED'; note: string | null; by: string }): Promise<ShortRow | null>;
  adminReports(filter: { status?: string; take: number }): Promise<ShortReportRow[]>;
  /** takedown 이면 영상을 REJECTED 로 내리고 그 영상의 열린 신고를 모두 RESOLVED 로 */
  resolveReport(id: string, action: 'takedown' | 'dismiss', note: string, by: string): Promise<{ shortId: string } | null>;
}

export function createShortStore(db: PrismaClient): ShortStore {
  return {
    async submit(input, opts) {
      const review = opts?.publish
        ? { status: 'PUBLISHED', reviewNote: null, reviewedAt: new Date(), reviewedBy: 'auto' }
        : { status: 'PENDING', reviewNote: null, reviewedAt: null, reviewedBy: null };
      const old = await db.shortVideo.findUnique({ where: { jobId: input.jobId } });
      if (old) {
        if (old.userId !== input.userId || old.status !== 'REJECTED') return 'exists';
        return db.shortVideo.update({ where: { id: old.id }, data: { title: input.title, caption: input.caption, ...review } });
      }
      return db.shortVideo.create({ data: { ...input, ...review } });
    },
    mine: (userId) => db.shortVideo.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 200 }),
    remove: async (userId, id) => (await db.shortVideo.deleteMany({ where: { id, userId } })).count > 0,
    get: (id) => db.shortVideo.findUnique({ where: { id } }),
    feed: (take, cursor) => db.shortVideo.findMany({
      where: { status: 'PUBLISHED', ...(cursor ? { OR: [{ reviewedAt: { lt: cursor.at } }, { reviewedAt: cursor.at, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }], take,
    }),
    byUser: (userId, take) => db.shortVideo.findMany({ where: { userId, status: 'PUBLISHED' }, orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }], take }),
    async addView(id) {
      const n = await db.shortVideo.updateMany({ where: { id, status: 'PUBLISHED' }, data: { viewCount: { increment: 1 } } });
      return n.count ? (await db.shortVideo.findUnique({ where: { id }, select: { viewCount: true } }))?.viewCount ?? null : null;
    },
    async setLike(shortId, likerKey, on) {
      return db.$transaction(async (tx) => {
        const row = await tx.shortVideo.findFirst({ where: { id: shortId, status: 'PUBLISHED' }, select: { likeCount: true } });
        if (!row) return null;
        const changed = on
          ? (await tx.shortLike.createMany({ data: [{ shortId, likerKey }], skipDuplicates: true })).count
          : (await tx.shortLike.deleteMany({ where: { shortId, likerKey } })).count;
        if (!changed) return { likes: row.likeCount, liked: on };
        const next = await tx.shortVideo.update({ where: { id: shortId }, data: { likeCount: { increment: on ? 1 : -1 } }, select: { likeCount: true } });
        return { likes: Math.max(0, next.likeCount), liked: on };
      });
    },
    async likedOf(likerKey, ids) {
      if (!ids.length) return new Set<string>();
      const rows = await db.shortLike.findMany({ where: { likerKey, shortId: { in: ids } }, select: { shortId: true } });
      return new Set(rows.map((r) => r.shortId));
    },
    async report(shortId, reporterKey, reason, details) {
      const row = await db.shortVideo.findFirst({ where: { id: shortId, status: 'PUBLISHED' }, select: { id: true } });
      if (!row) return 'missing';
      const made = await db.shortReport.createMany({ data: [{ shortId, reporterKey, reason, details }], skipDuplicates: true });
      return made.count ? 'ok' : 'already';
    },
    severeOpenReports: (shortId) => db.shortReport.count({ where: { shortId, status: 'OPEN', reason: { in: SEVERE_SHORT_REASONS } } }),
    hold: async (id, note) => (await db.shortVideo.updateMany({ where: { id, status: 'PUBLISHED' }, data: { status: 'PENDING', reviewNote: note } })).count > 0,
    async adminList({ status, take }) {
      const rows = await db.shortVideo.findMany({
        where: status ? { status } : {}, orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' }, take,
        include: { user: { select: { email: true } }, _count: { select: { reports: { where: { status: 'OPEN' } } } } },
      });
      const jobs = await db.videoJob.findMany({ where: { id: { in: rows.map((r) => r.jobId) } }, select: { id: true, prompt: true } });
      const prompts = new Map(jobs.map((j) => [j.id, j.prompt]));
      return rows.map(({ user, _count, ...r }) => ({ ...r, ownerEmail: user.email, prompt: prompts.get(r.jobId) ?? null, openReports: _count.reports }));
    },
    async review(id, { status, note, by }) {
      const found = await db.shortVideo.findUnique({ where: { id }, select: { id: true } });
      return found ? db.shortVideo.update({ where: { id }, data: { status, reviewNote: note, reviewedBy: by, reviewedAt: new Date() } }) : null;
    },
    async adminReports({ status, take }) {
      const rows = await db.shortReport.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take, include: { short: { select: { title: true, status: true } } } });
      return rows.map(({ short, ...r }) => ({ ...r, title: short.title, shortStatus: short.status }));
    },
    async resolveReport(id, action, note, by) {
      return db.$transaction(async (tx) => {
        const report = await tx.shortReport.findFirst({ where: { id, status: 'OPEN' } });
        if (!report) return null;
        const done = { note, resolvedBy: by, resolvedAt: new Date() };
        if (action === 'takedown') {
          await tx.shortVideo.update({ where: { id: report.shortId }, data: { status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: new Date() } });
          await tx.shortReport.updateMany({ where: { shortId: report.shortId, status: 'OPEN' }, data: { status: 'RESOLVED', ...done } });
        } else {
          await tx.shortReport.update({ where: { id }, data: { status: 'DISMISSED', ...done } });
        }
        return { shortId: report.shortId };
      });
    },
  };
}

export function createInMemoryShortStore(deps: { emailOf?: (userId: string) => string; promptOf?: (jobId: string) => string | null } = {}): ShortStore {
  const rows = new Map<string, ShortRow>();
  type Rep = { id: string; shortId: string; reporterKey: string; reason: string; details: string | null; status: string; note: string | null; createdAt: Date };
  const reports: Rep[] = [];
  const likes = new Set<string>();
  let seq = 0;
  let clock = Date.now();
  const tick = () => new Date(++clock);
  const published = () => [...rows.values()].filter((r) => r.status === 'PUBLISHED').sort((a, b) => (b.reviewedAt!.getTime() - a.reviewedAt!.getTime()) || b.id.localeCompare(a.id));
  return {
    async submit(input, opts) {
      const review = opts?.publish
        ? { status: 'PUBLISHED', reviewNote: null, reviewedAt: tick(), reviewedBy: 'auto' }
        : { status: 'PENDING', reviewNote: null, reviewedAt: null, reviewedBy: null };
      const old = [...rows.values()].find((r) => r.jobId === input.jobId);
      if (old) {
        if (old.userId !== input.userId || old.status !== 'REJECTED') return 'exists';
        const next = { ...old, title: input.title, caption: input.caption, ...review };
        rows.set(old.id, next);
        return next;
      }
      const row: ShortRow = { id: `s${String(++seq).padStart(4, '0')}`, ...input, ...review, viewCount: 0, likeCount: 0, createdAt: tick() };
      rows.set(row.id, row);
      return row;
    },
    mine: async (userId) => [...rows.values()].filter((r) => r.userId === userId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    async remove(userId, id) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return false;
      rows.delete(id);
      return true;
    },
    get: async (id) => rows.get(id) ?? null,
    async feed(take, cursor) {
      const all = published();
      const from = cursor ? all.findIndex((r) => r.reviewedAt!.getTime() < cursor.at.getTime() || (r.reviewedAt!.getTime() === cursor.at.getTime() && r.id < cursor.id)) : 0;
      return from < 0 ? [] : all.slice(from, from + take);
    },
    byUser: async (userId, take) => published().filter((r) => r.userId === userId).slice(0, take),
    async addView(id) {
      const r = rows.get(id);
      if (!r || r.status !== 'PUBLISHED') return null;
      rows.set(id, { ...r, viewCount: r.viewCount + 1 });
      return r.viewCount + 1;
    },
    async setLike(shortId, likerKey, on) {
      const r = rows.get(shortId);
      if (!r || r.status !== 'PUBLISHED') return null;
      const key = `${shortId} ${likerKey}`;
      if (likes.has(key) === on) return { likes: r.likeCount, liked: on };
      if (on) likes.add(key); else likes.delete(key);
      const likeCount = Math.max(0, r.likeCount + (on ? 1 : -1));
      rows.set(shortId, { ...r, likeCount });
      return { likes: likeCount, liked: on };
    },
    likedOf: async (likerKey, ids) => new Set(ids.filter((id) => likes.has(`${id} ${likerKey}`))),
    async report(shortId, reporterKey, reason, details) {
      if (rows.get(shortId)?.status !== 'PUBLISHED') return 'missing';
      if (reports.some((x) => x.shortId === shortId && x.reporterKey === reporterKey)) return 'already';
      reports.push({ id: `r${++seq}`, shortId, reporterKey, reason, details, status: 'OPEN', note: null, createdAt: tick() });
      return 'ok';
    },
    severeOpenReports: async (shortId) => reports.filter((x) => x.shortId === shortId && x.status === 'OPEN' && SEVERE_SHORT_REASONS.includes(x.reason)).length,
    async hold(id, note) {
      const r = rows.get(id);
      if (!r || r.status !== 'PUBLISHED') return false;
      rows.set(id, { ...r, status: 'PENDING', reviewNote: note });
      return true;
    },
    adminList: async ({ status, take }) => [...rows.values()].filter((r) => !status || r.status === status).slice(0, take).map((r) => ({
      ...r, ownerEmail: deps.emailOf?.(r.userId) ?? `${r.userId}@test.local`, prompt: deps.promptOf?.(r.jobId) ?? null,
      openReports: reports.filter((x) => x.shortId === r.id && x.status === 'OPEN').length,
    })),
    async review(id, { status, note, by }) {
      const r = rows.get(id);
      if (!r) return null;
      const next = { ...r, status, reviewNote: note, reviewedBy: by, reviewedAt: tick() };
      rows.set(id, next);
      return next;
    },
    adminReports: async ({ status, take }) => reports.filter((x) => !status || x.status === status).slice(0, take).map((x) => ({ ...x, title: rows.get(x.shortId)?.title ?? '', shortStatus: rows.get(x.shortId)?.status ?? 'REJECTED' })),
    async resolveReport(id, action, note, by) {
      const rep = reports.find((x) => x.id === id && x.status === 'OPEN');
      if (!rep) return null;
      if (action === 'takedown') {
        const r = rows.get(rep.shortId);
        if (r) rows.set(r.id, { ...r, status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: tick() });
        for (const x of reports) if (x.shortId === rep.shortId && x.status === 'OPEN') { x.status = 'RESOLVED'; x.note = note; }
      } else { rep.status = 'DISMISSED'; rep.note = note; }
      return { shortId: rep.shortId };
    },
  };
}
