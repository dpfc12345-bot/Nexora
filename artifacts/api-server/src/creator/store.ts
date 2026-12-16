import type { PrismaClient } from '@nexora/db';
import {
  CREATOR_VERSION_KEEP,
  customCharacterSchema,
  type CreatorCharacter,
  type CreatorCharacterVersion,
  type CreatorPublishing,
  type CreatorRating,
  type CreatorStatus,
  type CreatorVisibility,
  type CustomCharacter,
} from '@nexora/shared';
import type { MemoryOwner } from '../memory/store';

/** 캐릭터 주인: 회원 또는 게스트 체험 세션 (기억·영상과 같은 규칙) */
export type CreatorOwner = MemoryOwner;

export interface CreatorRow {
  id: string;
  userId: string | null;
  guestTrialId: string | null;
  data: unknown;
  name: string;
  status: string;
  visibility: string;
  rating: string;
  allowRemix: boolean;
  allowVideo: boolean;
  showPrompt: boolean;
  reviewNote: string | null;
  reviewedAt: Date | null;
  reviewedBy: string | null;
  version: number;
  remixOf?: string | null;
  remixOfName?: string | null;
  chatCount?: number;
  chatterCount?: number;
  remixCount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportRow {
  id: string; characterId: string; reporterKey: string; reason: string; details: string | null; status: string; note: string | null;
  resolvedBy: string | null; resolvedAt: Date | null; createdAt: Date;
}
export type AdminReportRow = ReportRow & { characterName: string; characterStatus: string; openCount: number };
export type RemixResult = SaveResult | { ok: false; reason: 'NOT_ALLOWED' };

interface VersionRow { version: number; note: string | null; createdAt: Date; data: unknown }

export type SaveResult = { ok: true; row: CreatorRow } | { ok: false; reason: 'OWNED_BY_OTHER' | 'LIMIT' };

export interface ReviewPatch { status: CreatorStatus; reviewNote: string | null; reviewedBy: string; rating?: CreatorRating; version: number }
export type AdminCreatorRow = CreatorRow & { ownerEmail?: string | null };

export interface CreatorStore {
  list(owner: CreatorOwner): Promise<CreatorRow[]>;
  get(owner: CreatorOwner, id: string): Promise<CreatorRow | null>;
  /** 없으면 만들고, 있으면 버전을 올려 저장한다 (이력은 최근 N개만) */
  save(owner: CreatorOwner, id: string, data: CustomCharacter, publishing: CreatorPublishing | undefined, note: string | undefined, maxPerOwner: number): Promise<SaveResult>;
  remove(owner: CreatorOwner, id: string): Promise<boolean>;
  versions(owner: CreatorOwner, id: string): Promise<VersionRow[] | null>;
  /** 공개 신청 (PENDING). 이미 공개된 캐릭터를 고치면 다시 심사 대기로 돌아간다. */
  setStatus(owner: CreatorOwner, id: string, status: CreatorStatus, publishing?: CreatorPublishing): Promise<CreatorRow | null>;
  // ── 어드민 ──
  adminList(filter: { status?: CreatorStatus; take: number }): Promise<AdminCreatorRow[]>;
  adminGet(id: string): Promise<AdminCreatorRow | null>;
  /** patch.version 이 지금 버전과 다르면 null (그 사이에 고쳐짐) */
  review(id: string, patch: ReviewPatch): Promise<CreatorRow | null>;
  /** 승인된 캐릭터 (PUBLIC·LINK). 탐색 목록은 PUBLIC 만 */
  published(take: number): Promise<CreatorRow[]>;
  // ── 신고 · 리믹스 · 성과 ──
  /** 공개 캐릭터 신고 (한 사람 한 번) */
  report(characterId: string, reporterKey: string, reason: string, details: string | null): Promise<'ok' | 'already' | 'missing'>;
  adminReports(filter: { status?: string; take: number }): Promise<AdminReportRow[]>;
  /** takedown 이면 캐릭터를 REJECTED 로 내리고 그 캐릭터의 열린 신고를 모두 RESOLVED 로 */
  resolveReport(id: string, action: 'takedown' | 'dismiss', note: string, by: string): Promise<{ characterId: string } | null>;
  /** 공개 캐릭터에 다른 사람이 메시지를 보낼 때 (주인 대화는 세지 않는다) */
  recordChat(characterId: string, ownerKey: string): Promise<void>;
  /** 리믹스 허용 공개 캐릭터를 내 새 캐릭터로 복사 */
  remix(owner: CreatorOwner, sourceId: string, newId: string, maxPerOwner: number): Promise<RemixResult>;
  /** 심각한 신고(미성년자·실존 인물) 수 (처리 전) */
  severeOpenReports(characterId: string): Promise<number>;
  /** 공개 중인 캐릭터를 심사 대기로 돌려 공개 목록에서 내린다 (신고 누적) */
  hold(characterId: string, note: string): Promise<boolean>;
  /** 내 캐릭터 + 처리 전 신고 수 */
  stats(owner: CreatorOwner): Promise<(CreatorRow & { openReports: number })[]>;
}

export const SEVERE_REPORT_REASONS = ['minor', 'real_person'];
export const ownerKeyOf = (o: CreatorOwner) => `${o.kind}:${o.id}`;
/** 리믹스 복사본: 원작 그림·공개 설정은 가져오지 않는다 (외모 설명은 남긴다) */
export function remixData(data: CustomCharacter): CustomCharacter {
  const rest: CustomCharacter = { ...data };
  delete rest.imageUrl;
  delete rest.portrait;
  return { ...rest, mode: rest.mode ?? 'advanced' };
}

const ownerData = (o: CreatorOwner) => (o.kind === 'user' ? { userId: o.id, guestTrialId: null } : { userId: null, guestTrialId: o.id });
const ownerWhere = (o: CreatorOwner) => (o.kind === 'user' ? { userId: o.id } : { guestTrialId: o.id });
export const isOwnedBy = (row: Pick<CreatorRow, 'userId' | 'guestTrialId'>, o: CreatorOwner) =>
  o.kind === 'user' ? row.userId === o.id : row.guestTrialId === o.id;

/** 저장된 JSON 을 다시 검사한다 (스키마가 바뀌어도 깨진 값이 앱으로 나가지 않게) */
export function parseData(data: unknown): CustomCharacter | null {
  const parsed = customCharacterSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export function toCreatorCharacter(r: CreatorRow): CreatorCharacter | null {
  const data = parseData(r.data);
  if (!data) return null;
  return {
    id: r.id,
    data,
    status: r.status as CreatorStatus,
    visibility: r.visibility as CreatorVisibility,
    rating: r.rating as CreatorRating,
    allowRemix: r.allowRemix,
    allowVideo: r.allowVideo,
    showPrompt: r.showPrompt,
    reviewNote: r.reviewNote,
    version: r.version,
    ...(r.remixOf ? { remixOf: { id: r.remixOf, name: r.remixOfName ?? '' } } : {}),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toCreatorVersion(v: VersionRow): CreatorCharacterVersion | null {
  const data = parseData(v.data);
  return data ? { version: v.version, note: v.note, createdAt: v.createdAt.toISOString(), data } : null;
}

const publishingData = (p: CreatorPublishing | undefined) => ({
  ...(p?.visibility ? { visibility: p.visibility } : {}),
  ...(p?.rating ? { rating: p.rating } : {}),
  ...(p?.allowRemix !== undefined ? { allowRemix: p.allowRemix } : {}),
  ...(p?.allowVideo !== undefined ? { allowVideo: p.allowVideo } : {}),
  ...(p?.showPrompt !== undefined ? { showPrompt: p.showPrompt } : {}),
});

/** 공개된 캐릭터를 고치면 다시 심사를 받는다 (심사 뒤에 내용을 바꿔 우회하지 못하게) */
const statusAfterEdit = (status: string): CreatorStatus => (status === 'PUBLISHED' || status === 'PENDING' ? 'PENDING' : status === 'REJECTED' ? 'PRIVATE' : 'PRIVATE');

const withEmail = <T extends CreatorRow & { user?: { email: string } | null }>(rows: T[]): AdminCreatorRow[] =>
  rows.map(({ user, ...row }) => ({ ...row, ownerEmail: user?.email ?? null }));

export function createCreatorStore(db: PrismaClient): CreatorStore {
  return {
    list: (owner) => db.creatorCharacter.findMany({ where: ownerWhere(owner), orderBy: { updatedAt: 'desc' } }),
    get: (owner, id) => db.creatorCharacter.findFirst({ where: { id, ...ownerWhere(owner) } }),
    async save(owner, id, data, publishing, note, maxPerOwner) {
      return db.$transaction(async (tx) => {
        const existing = await tx.creatorCharacter.findUnique({ where: { id } });
        if (existing && !isOwnedBy(existing, owner)) return { ok: false as const, reason: 'OWNED_BY_OTHER' as const };
        if (!existing) {
          const count = await tx.creatorCharacter.count({ where: ownerWhere(owner) });
          if (count >= maxPerOwner) return { ok: false as const, reason: 'LIMIT' as const };
          const row = await tx.creatorCharacter.create({
            data: { id, ...ownerData(owner), data, name: data.name, version: 1, ...publishingData(publishing) },
          });
          await tx.creatorCharacterVersion.create({ data: { characterId: id, version: 1, data, note: note ?? null } });
          return { ok: true as const, row };
        }
        const version = existing.version + 1;
        const row = await tx.creatorCharacter.update({
          where: { id },
          data: { data, name: data.name, version, status: statusAfterEdit(existing.status), ...publishingData(publishing) },
        });
        await tx.creatorCharacterVersion.create({ data: { characterId: id, version, data, note: note ?? null } });
        await tx.creatorCharacterVersion.deleteMany({ where: { characterId: id, version: { lte: version - CREATOR_VERSION_KEEP } } });
        return { ok: true as const, row };
      });
    },
    async remove(owner, id) {
      return (await db.creatorCharacter.deleteMany({ where: { id, ...ownerWhere(owner) } })).count > 0;
    },
    async versions(owner, id) {
      const row = await db.creatorCharacter.findFirst({ where: { id, ...ownerWhere(owner) }, select: { id: true } });
      if (!row) return null;
      return db.creatorCharacterVersion.findMany({ where: { characterId: id }, orderBy: { version: 'desc' }, select: { version: true, note: true, createdAt: true, data: true } });
    },
    async setStatus(owner, id, status, publishing) {
      const done = await db.creatorCharacter.updateMany({ where: { id, ...ownerWhere(owner) }, data: { status, ...publishingData(publishing), ...(status === 'PENDING' ? { reviewNote: null } : {}) } });
      return done.count ? db.creatorCharacter.findUnique({ where: { id } }) : null;
    },
    adminList: async ({ status, take }) =>
      withEmail(await db.creatorCharacter.findMany({ where: status ? { status } : {}, orderBy: { updatedAt: status === 'PENDING' ? 'asc' : 'desc' }, take, include: { user: { select: { email: true } } } })),
    adminGet: async (id) => {
      const row = await db.creatorCharacter.findUnique({ where: { id }, include: { user: { select: { email: true } } } });
      return row ? withEmail([row])[0]! : null;
    },
    async review(id, patch) {
      const done = await db.creatorCharacter.updateMany({
        where: { id, version: patch.version },
        data: { status: patch.status, reviewNote: patch.reviewNote, reviewedBy: patch.reviewedBy, reviewedAt: new Date(), ...(patch.rating ? { rating: patch.rating } : {}) },
      });
      return done.count ? db.creatorCharacter.findUnique({ where: { id } }) : null;
    },
    published: (take) =>
      db.creatorCharacter.findMany({ where: { status: 'PUBLISHED', visibility: { in: ['PUBLIC', 'LINK'] } }, orderBy: { updatedAt: 'desc' }, take }),
    async report(characterId, reporterKey, reason, details) {
      const row = await db.creatorCharacter.findFirst({ where: { id: characterId, status: 'PUBLISHED' }, select: { id: true } });
      if (!row) return 'missing';
      const done = await db.creatorReport.createMany({ data: [{ characterId, reporterKey, reason, details }], skipDuplicates: true });
      return done.count ? 'ok' : 'already';
    },
    async adminReports({ status, take }) {
      const rows = await db.creatorReport.findMany({ where: status ? { status } : {}, orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' }, take, include: { character: { select: { name: true, status: true } } } });
      const ids = [...new Set(rows.map((r) => r.characterId))];
      const open = ids.length ? await db.creatorReport.groupBy({ by: ['characterId'], where: { characterId: { in: ids }, status: 'OPEN' }, _count: { _all: true } }) : [];
      const counts = new Map(open.map((o) => [o.characterId, o._count._all]));
      return rows.map(({ character, ...r }) => ({ ...r, characterName: character.name, characterStatus: character.status, openCount: counts.get(r.characterId) ?? 0 }));
    },
    async resolveReport(id, action, note, by) {
      return db.$transaction(async (tx) => {
        const r = await tx.creatorReport.findUnique({ where: { id } });
        if (!r || r.status !== 'OPEN') return null;
        const done = { note, resolvedBy: by, resolvedAt: new Date() };
        if (action === 'dismiss') {
          await tx.creatorReport.update({ where: { id }, data: { status: 'DISMISSED', ...done } });
        } else {
          await tx.creatorCharacter.update({ where: { id: r.characterId }, data: { status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: new Date() } });
          await tx.creatorReport.updateMany({ where: { characterId: r.characterId, status: 'OPEN' }, data: { status: 'RESOLVED', ...done } });
        }
        return { characterId: r.characterId };
      });
    },
    async recordChat(characterId, ownerKey) {
      const row = await db.creatorCharacter.findFirst({ where: { id: characterId, status: 'PUBLISHED' }, select: { userId: true, guestTrialId: true } });
      if (!row || ownerKey === (row.userId ? `user:${row.userId}` : `guest:${row.guestTrialId}`)) return;
      const first = (await db.creatorChatter.createMany({ data: [{ characterId, ownerKey }], skipDuplicates: true })).count > 0;
      // 목록 순서(updatedAt)를 바꾸지 않게 직접 올린다
      await db.$executeRaw`UPDATE "creator_characters" SET "chatCount" = "chatCount" + 1, "chatterCount" = "chatterCount" + ${first ? 1 : 0} WHERE "id" = ${characterId}`;
    },
    async remix(owner, sourceId, newId, maxPerOwner) {
      return db.$transaction(async (tx) => {
        const src = await tx.creatorCharacter.findFirst({ where: { id: sourceId, status: 'PUBLISHED', allowRemix: true, visibility: { in: ['PUBLIC', 'LINK'] } } });
        const data = src ? parseData(src.data) : null;
        if (!src || !data) return { ok: false as const, reason: 'NOT_ALLOWED' as const };
        const count = await tx.creatorCharacter.count({ where: ownerWhere(owner) });
        if (count >= maxPerOwner) return { ok: false as const, reason: 'LIMIT' as const };
        const copy = remixData(data);
        const row = await tx.creatorCharacter.create({ data: { id: newId, ...ownerData(owner), data: copy, name: copy.name, version: 1, remixOf: src.id, remixOfName: src.name } });
        await tx.creatorCharacterVersion.create({ data: { characterId: newId, version: 1, data: copy, note: `Remix: ${src.name}`.slice(0, 80) } });
        await tx.$executeRaw`UPDATE "creator_characters" SET "remixCount" = "remixCount" + 1 WHERE "id" = ${src.id}`;
        return { ok: true as const, row };
      });
    },
    severeOpenReports: (characterId) => db.creatorReport.count({ where: { characterId, status: 'OPEN', reason: { in: SEVERE_REPORT_REASONS } } }),
    hold: async (characterId, note) => (await db.creatorCharacter.updateMany({ where: { id: characterId, status: 'PUBLISHED' }, data: { status: 'PENDING', reviewNote: note } })).count > 0,
    async stats(owner) {
      const rows = await db.creatorCharacter.findMany({ where: ownerWhere(owner), orderBy: { updatedAt: 'desc' } });
      const open = rows.length ? await db.creatorReport.groupBy({ by: ['characterId'], where: { characterId: { in: rows.map((r) => r.id) }, status: 'OPEN' }, _count: { _all: true } }) : [];
      const counts = new Map(open.map((o) => [o.characterId, o._count._all]));
      return rows.map((r) => ({ ...r, openReports: counts.get(r.id) ?? 0 }));
    },
  };
}

/** 테스트용 */
export function createInMemoryCreatorStore(): CreatorStore {
  const rows = new Map<string, CreatorRow>();
  const history = new Map<string, VersionRow[]>();
  const reports: ReportRow[] = [];
  const chatters = new Set<string>();
  let clock = Date.now();
  const now = () => new Date(++clock);
  const mine = (o: CreatorOwner) => [...rows.values()].filter((r) => isOwnedBy(r, o));
  return {
    list: async (o) => mine(o).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    get: async (o, id) => { const r = rows.get(id); return r && isOwnedBy(r, o) ? r : null; },
    async save(o, id, data, publishing, note, maxPerOwner) {
      const existing = rows.get(id);
      if (existing && !isOwnedBy(existing, o)) return { ok: false, reason: 'OWNED_BY_OTHER' };
      if (!existing && mine(o).length >= maxPerOwner) return { ok: false, reason: 'LIMIT' };
      const t = now();
      const version = existing ? existing.version + 1 : 1;
      const row: CreatorRow = existing
        ? { ...existing, data, name: data.name, version, status: statusAfterEdit(existing.status), updatedAt: t, ...publishingData(publishing) }
        : {
            id, ...ownerData(o), data, name: data.name, status: 'PRIVATE', visibility: 'PRIVATE', rating: 'GENERAL',
            allowRemix: false, allowVideo: false, showPrompt: false, reviewNote: null, reviewedAt: null, reviewedBy: null,
            version, createdAt: t, updatedAt: t, ...publishingData(publishing),
          };
      rows.set(id, row);
      const list = [{ version, note: note ?? null, createdAt: t, data }, ...(history.get(id) ?? [])].slice(0, CREATOR_VERSION_KEEP);
      history.set(id, list);
      return { ok: true, row };
    },
    async remove(o, id) { const r = rows.get(id); if (!r || !isOwnedBy(r, o)) return false; rows.delete(id); history.delete(id); return true; },
    async versions(o, id) { const r = rows.get(id); return r && isOwnedBy(r, o) ? history.get(id) ?? [] : null; },
    async setStatus(o, id, status, publishing) { const r = rows.get(id); if (!r || !isOwnedBy(r, o)) return null; const n = { ...r, status, ...publishingData(publishing), ...(status === 'PENDING' ? { reviewNote: null } : {}) }; rows.set(id, n); return n; },
    adminList: async ({ status, take }) => [...rows.values()].filter((r) => !status || r.status === status).slice(0, take),
    adminGet: async (id) => rows.get(id) ?? null,
    async review(id, patch) {
      const r = rows.get(id); if (!r || r.version !== patch.version) return null;
      const n = { ...r, status: patch.status, reviewNote: patch.reviewNote, reviewedBy: patch.reviewedBy, reviewedAt: now(), ...(patch.rating ? { rating: patch.rating } : {}) };
      rows.set(id, n); return n;
    },
    published: async (take) => [...rows.values()].filter((r) => r.status === 'PUBLISHED' && (r.visibility === 'PUBLIC' || r.visibility === 'LINK')).slice(0, take),
    async report(characterId, reporterKey, reason, details) {
      const r = rows.get(characterId);
      if (!r || r.status !== 'PUBLISHED') return 'missing';
      if (reports.some((x) => x.characterId === characterId && x.reporterKey === reporterKey)) return 'already';
      reports.push({ id: `rep${reports.length + 1}`, characterId, reporterKey, reason, details, status: 'OPEN', note: null, resolvedBy: null, resolvedAt: null, createdAt: now() });
      return 'ok';
    },
    adminReports: async ({ status, take }) => reports.filter((x) => !status || x.status === status).slice(0, take).map((x) => ({
      ...x, characterName: rows.get(x.characterId)?.name ?? '', characterStatus: rows.get(x.characterId)?.status ?? 'PRIVATE',
      openCount: reports.filter((y) => y.characterId === x.characterId && y.status === 'OPEN').length,
    })),
    async resolveReport(id, action, note, by) {
      const r = reports.find((x) => x.id === id);
      if (!r || r.status !== 'OPEN') return null;
      const done = { note, resolvedBy: by, resolvedAt: now() };
      if (action === 'dismiss') Object.assign(r, { status: 'DISMISSED', ...done });
      else {
        const c = rows.get(r.characterId);
        if (c) rows.set(c.id, { ...c, status: 'REJECTED', reviewNote: note, reviewedBy: by, reviewedAt: now() });
        for (const x of reports) if (x.characterId === r.characterId && x.status === 'OPEN') Object.assign(x, { status: 'RESOLVED', ...done });
      }
      return { characterId: r.characterId };
    },
    async recordChat(characterId, ownerKey) {
      const r = rows.get(characterId);
      if (!r || r.status !== 'PUBLISHED' || ownerKey === (r.userId ? `user:${r.userId}` : `guest:${r.guestTrialId}`)) return;
      const key = `${characterId} ${ownerKey}`;
      const first = !chatters.has(key);
      chatters.add(key);
      rows.set(characterId, { ...r, chatCount: (r.chatCount ?? 0) + 1, chatterCount: (r.chatterCount ?? 0) + (first ? 1 : 0) });
    },
    async remix(o, sourceId, newId, maxPerOwner) {
      const src = rows.get(sourceId);
      const data = src && src.status === 'PUBLISHED' && src.allowRemix && src.visibility !== 'PRIVATE' ? parseData(src.data) : null;
      if (!src || !data) return { ok: false, reason: 'NOT_ALLOWED' };
      if (mine(o).length >= maxPerOwner) return { ok: false, reason: 'LIMIT' };
      const copy = remixData(data);
      const t = now();
      const row: CreatorRow = {
        id: newId, ...ownerData(o), data: copy, name: copy.name, status: 'PRIVATE', visibility: 'PRIVATE', rating: 'GENERAL',
        allowRemix: false, allowVideo: false, showPrompt: false, reviewNote: null, reviewedAt: null, reviewedBy: null,
        version: 1, remixOf: src.id, remixOfName: src.name, createdAt: t, updatedAt: t,
      };
      rows.set(newId, row);
      history.set(newId, [{ version: 1, note: `Remix: ${src.name}`, createdAt: t, data: copy }]);
      rows.set(src.id, { ...src, remixCount: (src.remixCount ?? 0) + 1 });
      return { ok: true, row };
    },
    severeOpenReports: async (id) => reports.filter((x) => x.characterId === id && x.status === 'OPEN' && SEVERE_REPORT_REASONS.includes(x.reason)).length,
    async hold(id, note) { const r = rows.get(id); if (!r || r.status !== 'PUBLISHED') return false; rows.set(id, { ...r, status: 'PENDING', reviewNote: note }); return true; },
    stats: async (o) => mine(o).map((r) => ({ ...r, openReports: reports.filter((x) => x.characterId === r.id && x.status === 'OPEN').length })),
  };
}
