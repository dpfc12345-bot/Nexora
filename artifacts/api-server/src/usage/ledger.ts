import { publishedOrigin, publishedSheet } from '../creator/published';
import { userWorldOwner } from '../worlds/cache';
import type { AssetUseInput, AssetUseKind, AssetUseStore } from './store';

/**
 * 사용 기록 장부에 적기. 대화·영상 라우트가 부른다 (실패해도 대화·영상에는 영향 없음).
 * 규칙:
 * - 공개된 다른 사람의 창작물을 쓸 때만 적는다. 주인 본인이 쓴 것은 적지 않는다.
 * - 캐릭터가 다른 사람의 공개 세계관을 쓰면 세계관 주인에게도 한 줄 (assetType=WORLD, role=ORIGIN, viaId=캐릭터 id).
 * - 리믹스(2차 창작물)가 쓰이면 원작에도 한 줄 (role=ORIGIN, viaId=리믹스 id). 원작자 본인이 쓴 것은 원작 줄을 적지 않는다.
 */
let source: AssetUseStore | null = null;
export function startAssetLedger(store: AssetUseStore | null): void { source = store; }

/** 캐릭터 사용 한 건 → 장부에 적을 줄들 (순수 함수, 테스트용으로도 쓴다) */
export function characterUses(kind: AssetUseKind, actorKey: string, characterId: string, refId?: string): AssetUseInput[] {
  const own = publishedOrigin(characterId);
  if (!own || own.ownerKey === actorKey) return [];
  const ref = refId ? { refId } : {};
  const uses: AssetUseInput[] = [{ kind, actorKey, assetType: 'CHARACTER', assetId: characterId, ownerKey: own.ownerKey, role: 'DIRECT', ...ref }];
  if (own.remixOf && own.remixOf.ownerKey !== actorKey && own.remixOf.ownerKey !== own.ownerKey) {
    uses.push({ kind, actorKey, assetType: 'CHARACTER', assetId: own.remixOf.id, ownerKey: own.remixOf.ownerKey, role: 'ORIGIN', viaId: characterId, ...ref });
  }
  // 이 캐릭터가 다른 사람이 만든 공개 세계관 안에 있으면 세계관 주인에게도 한 줄 (캐릭터를 통해 쓰였으므로 ORIGIN)
  const worldId = publishedSheet(characterId)?.worldId;
  const worldOwner = userWorldOwner(worldId);
  if (worldId && worldOwner && worldOwner !== actorKey && worldOwner !== own.ownerKey) {
    uses.push({ kind, actorKey, assetType: 'WORLD', assetId: worldId, ownerKey: worldOwner, role: 'ORIGIN', viaId: characterId, ...ref });
  }
  return uses;
}

/**
 * 공개 영상(숏츠) 조회 한 건 → 장부 줄. 올린 사람 본인이 본 것은 적지 않는다.
 * - 영상 주인에게 한 줄 (VIDEO, DIRECT)
 * - 다른 사람의 공개 캐릭터로 만든 영상이면 그 캐릭터 주인에게도 한 줄 (CHARACTER, ORIGIN, viaId = 영상 id)
 * refId 로 같은 사람의 같은 날 조회는 한 번만 적힌다.
 */
export function videoViewUses(v: { id: string; ownerKey: string; characterId: string; originOwnerKey: string | null }, actorKey: string, refId: string): AssetUseInput[] {
  if (v.ownerKey === actorKey) return [];
  const uses: AssetUseInput[] = [{ kind: 'VIDEO_VIEW', actorKey, assetType: 'VIDEO', assetId: v.id, ownerKey: v.ownerKey, role: 'DIRECT', refId }];
  if (v.originOwnerKey && v.originOwnerKey !== actorKey && v.originOwnerKey !== v.ownerKey) {
    uses.push({ kind: 'VIDEO_VIEW', actorKey, assetType: 'CHARACTER', assetId: v.characterId, ownerKey: v.originOwnerKey, role: 'ORIGIN', viaId: v.id, refId });
  }
  return uses;
}
export function noteVideoView(v: Parameters<typeof videoViewUses>[0], actorKey: string, refId: string): void {
  if (!source) return;
  const uses = videoViewUses(v, actorKey, refId);
  if (uses.length) source.record(uses).catch((e) => console.warn('[usage] record failed:', e instanceof Error ? e.message : 'error'));
}

/**
 * 채팅방에서 직접 고른 세계관(레고식 조립)을 쓴 한 건. 다른 사람이 만든 공개 세계관일 때만 적는다.
 * viaId = 그 세계관 안에서 대화한 캐릭터.
 */
export function worldUses(kind: AssetUseKind, actorKey: string, worldId: string | undefined, characterId: string, refId?: string): AssetUseInput[] {
  const owner = userWorldOwner(worldId);
  if (!worldId || !owner || owner === actorKey) return [];
  return [{ kind, actorKey, assetType: 'WORLD', assetId: worldId, ownerKey: owner, role: 'DIRECT', viaId: characterId, ...(refId ? { refId } : {}) }];
}
export function noteWorldUse(kind: AssetUseKind, actorKey: string, worldId: string | undefined, characterId: string, refId?: string): void {
  if (!source) return;
  const uses = worldUses(kind, actorKey, worldId, characterId, refId);
  if (uses.length) source.record(uses).catch((e) => console.warn('[usage] record failed:', e instanceof Error ? e.message : 'error'));
}

export function noteCharacterUse(kind: AssetUseKind, actorKey: string, characterId: string, refId?: string): void {
  if (!source) return;
  const uses = characterUses(kind, actorKey, characterId, refId);
  if (uses.length) source.record(uses).catch((e) => console.warn('[usage] record failed:', e instanceof Error ? e.message : 'error'));
}
