import type { PrismaClient } from '@nexora/db';

/**
 * 사용 기록 장부 저장소. 누가 누구의 창작물을 어떻게 썼는지 한 줄씩 (금액 없음, 추가만).
 * 가격·배분율이 정해지면 이 기록에 곱해 정산한다.
 */
export const ASSET_USE_KINDS = ['CHAT_REPLY', 'VIDEO_CREATED', 'VIDEO_VIEW'] as const;
export type AssetUseKind = (typeof ASSET_USE_KINDS)[number];
export const ASSET_TYPES = ['CHARACTER', 'VIDEO', 'WORLD'] as const;
export type AssetType = (typeof ASSET_TYPES)[number];
/** DIRECT = 이 창작물을 바로 씀 / ORIGIN = 이 창작물로 만든 2차 창작물이 쓰임 */
export type AssetUseRole = 'DIRECT' | 'ORIGIN';

export interface AssetUseInput {
  kind: AssetUseKind;
  actorKey: string;
  assetType: AssetType;
  assetId: string;
  ownerKey: string;
  role: AssetUseRole;
  viaId?: string;
  /** 같은 일을 두 번 적지 않게 하는 키 (영상 작업 id 등). 없으면 매번 새 줄 */
  refId?: string;
}

export interface AssetUseCount { assetType: AssetType; assetId: string; kind: AssetUseKind; role: AssetUseRole; count: number; people: number }

export interface AssetUseStore {
  record(uses: AssetUseInput[]): Promise<void>;
  /** 내 창작물이 쓰인 횟수 (창작물 × 종류 × 직접/원작). since 이후만 */
  countsForOwner(ownerKey: string, since?: Date): Promise<AssetUseCount[]>;
}

export function createAssetUseStore(db: PrismaClient): AssetUseStore {
  return {
    async record(uses) {
      if (uses.length) await db.assetUse.createMany({ data: uses.map((u) => ({ ...u, viaId: u.viaId ?? null, refId: u.refId ?? null })), skipDuplicates: true });
    },
    async countsForOwner(ownerKey, since) {
      const where = { ownerKey, ...(since ? { createdAt: { gte: since } } : {}) };
      const [totals, people] = await Promise.all([
        db.assetUse.groupBy({ by: ['assetType', 'assetId', 'kind', 'role'], where, _count: { _all: true } }),
        db.assetUse.groupBy({ by: ['assetType', 'assetId', 'kind', 'role', 'actorKey'], where }),
      ]);
      const key = (r: { assetType: string; assetId: string; kind: string; role: string }) => `${r.assetType} ${r.assetId} ${r.kind} ${r.role}`;
      const peopleBy = new Map<string, number>();
      for (const p of people) peopleBy.set(key(p), (peopleBy.get(key(p)) ?? 0) + 1);
      return totals.map((t) => ({
        assetType: t.assetType as AssetType, assetId: t.assetId, kind: t.kind as AssetUseKind, role: t.role as AssetUseRole,
        count: t._count._all, people: peopleBy.get(key(t)) ?? 0,
      }));
    },
  };
}

export function createInMemoryAssetUseStore(): AssetUseStore & { all(): (AssetUseInput & { createdAt: Date })[] } {
  const rows: (AssetUseInput & { createdAt: Date })[] = [];
  return {
    all: () => rows,
    async record(uses) {
      for (const u of uses) {
        if (u.refId && rows.some((r) => r.kind === u.kind && r.refId === u.refId && r.assetType === u.assetType && r.assetId === u.assetId)) continue;
        rows.push({ ...u, createdAt: new Date() });
      }
    },
    async countsForOwner(ownerKey, since) {
      const groups = new Map<string, AssetUseCount & { actors: Set<string> }>();
      for (const r of rows) {
        if (r.ownerKey !== ownerKey || (since && r.createdAt < since)) continue;
        const k = `${r.assetType} ${r.assetId} ${r.kind} ${r.role}`;
        const g = groups.get(k) ?? { assetType: r.assetType, assetId: r.assetId, kind: r.kind, role: r.role, count: 0, people: 0, actors: new Set<string>() };
        g.count++; g.actors.add(r.actorKey); g.people = g.actors.size;
        groups.set(k, g);
      }
      return [...groups.values()].map(({ actors: _a, ...g }) => g);
    },
  };
}
