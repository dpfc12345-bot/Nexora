import type { PrismaClient } from '@nexora/db';

export const MEMORY_KINDS = ['profile', 'preference', 'people', 'event', 'relationship', 'story'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export interface MemoryRecord {
  id: string;
  kind: MemoryKind;
  text: string;
  importance: number;
  /** YYYY-MM-DD */
  eventDate: string | null;
  embedding: number[];
  embeddingModel: string | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemoryInput {
  kind: MemoryKind;
  text: string;
  importance: number;
  eventDate: string | null;
  embedding: number[];
  embeddingModel: string | null;
}

/** 기억의 주인: 로그인 유저 또는 게스트 체험 세션 */
export type MemoryOwner = { kind: 'user' | 'guest'; id: string };
export const ownerKey = (o: MemoryOwner) => `${o.kind}:${o.id}`;
export const ownerWhere = (o: MemoryOwner) => (o.kind === 'user' ? { userId: o.id } : { guestTrialId: o.id });

export interface MemoryStore {
  list(owner: MemoryOwner, characterId: string): Promise<MemoryRecord[]>;
  create(owner: MemoryOwner, characterId: string, input: MemoryInput): Promise<MemoryRecord>;
  update(owner: MemoryOwner, id: string, input: Partial<MemoryInput>): Promise<void>;
  remove(owner: MemoryOwner, ids: string[]): Promise<number>;
  removeAll(owner: MemoryOwner, characterId?: string): Promise<number>;
  touch(owner: MemoryOwner, ids: string[]): Promise<void>;
}

type Row = {
  id: string; kind: string; text: string; importance: number; eventDate: Date | null;
  embedding: number[]; embeddingModel: string | null; lastUsedAt: Date | null; createdAt: Date; updatedAt: Date;
};
const toRecord = (r: Row): MemoryRecord => ({
  ...r,
  kind: (MEMORY_KINDS as readonly string[]).includes(r.kind) ? (r.kind as MemoryKind) : 'story',
  eventDate: r.eventDate ? r.eventDate.toISOString().slice(0, 10) : null,
});
const toDate = (d: string | null | undefined) => (d ? new Date(`${d}T00:00:00Z`) : d === null ? null : undefined);

export function createMemoryStore(db: PrismaClient): MemoryStore {
  return {
    async list(owner, characterId) {
      const rows = await db.chatMemory.findMany({ where: { ...ownerWhere(owner), characterId }, orderBy: { createdAt: 'asc' } });
      return rows.map(toRecord);
    },
    async create(owner, characterId, input) {
      const row = await db.chatMemory.create({
        data: { ...ownerWhere(owner), characterId, ...input, eventDate: toDate(input.eventDate) ?? null },
      });
      return toRecord(row);
    },
    async update(owner, id, input) {
      const { eventDate, ...rest } = input;
      const date = toDate(eventDate);
      await db.chatMemory.updateMany({ where: { id, ...ownerWhere(owner) }, data: { ...rest, ...(date !== undefined ? { eventDate: date } : {}) } });
    },
    async remove(owner, ids) {
      if (!ids.length) return 0;
      return (await db.chatMemory.deleteMany({ where: { ...ownerWhere(owner), id: { in: ids } } })).count;
    },
    async removeAll(owner, characterId) {
      return (await db.chatMemory.deleteMany({ where: { ...ownerWhere(owner), ...(characterId ? { characterId } : {}) } })).count;
    },
    async touch(owner, ids) {
      if (!ids.length) return;
      await db.chatMemory.updateMany({ where: { ...ownerWhere(owner), id: { in: ids } }, data: { lastUsedAt: new Date() } });
    },
  };
}

/** 테스트용 메모리 내 저장소 */
export function createInMemoryMemoryStore(): MemoryStore & { all(): (MemoryRecord & { owner: string; characterId: string })[] } {
  let seq = 0;
  let rows: (MemoryRecord & { owner: string; characterId: string })[] = [];
  const mine = (o: MemoryOwner) => (r: { owner: string }) => r.owner === ownerKey(o);
  return {
    all: () => rows,
    async list(o, characterId) {
      return rows.filter((r) => mine(o)(r) && r.characterId === characterId).map((r) => ({ ...r }));
    },
    async create(o, characterId, input) {
      const now = new Date();
      const rec = { id: `m${++seq}`, owner: ownerKey(o), characterId, ...input, lastUsedAt: null, createdAt: now, updatedAt: now };
      rows.push(rec);
      return { ...rec };
    },
    async update(o, id, input) {
      rows = rows.map((r) => (r.id === id && mine(o)(r) ? { ...r, ...input, updatedAt: new Date() } : r));
    },
    async remove(o, ids) {
      const before = rows.length;
      rows = rows.filter((r) => !(mine(o)(r) && ids.includes(r.id)));
      return before - rows.length;
    },
    async removeAll(o, characterId) {
      const before = rows.length;
      rows = rows.filter((r) => !(mine(o)(r) && (!characterId || r.characterId === characterId)));
      return before - rows.length;
    },
    async touch(o, ids) {
      rows = rows.map((r) => (mine(o)(r) && ids.includes(r.id) ? { ...r, lastUsedAt: new Date() } : r));
    },
  };
}
