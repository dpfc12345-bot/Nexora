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
  createdAt: Date;
  updatedAt: Date;
}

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
  };
}

/** 테스트용 */
export function createInMemoryCreatorStore(): CreatorStore {
  const rows = new Map<string, CreatorRow>();
  const history = new Map<string, VersionRow[]>();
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
  };
}
