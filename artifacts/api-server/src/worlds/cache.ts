import { USER_WORLD_PREFIX, userWorldSchema, type UserWorld } from '@nexora/shared';
import type { UserWorldRow, UserWorldStore } from './store';
import { findWorld } from '../content/state';

/**
 * 사용자가 만든 세계관 캐시 (반려되지 않은 것 전부). 채팅·영상 라우트가 동기 함수라 메모리에 들고 있는다.
 * 저장·심사·신고 처리 직후 refreshUserWorlds() 로 바로 갱신하고, 1분마다 다시 읽는다.
 *
 * 누가 쓸 수 있나 (access):
 * - 'public': 다른 사람도 대화하는 공개 캐릭터 → 운영팀이 승인한(PUBLISHED) 세계관만 대화에 들어간다.
 * - 'own': 앱이 캐릭터 설정을 직접 보낸 내 캐릭터 → 심사 전인 내 세계관도 쓴다 (반려된 것은 안 쓴다).
 */
export type WorldAccess = 'own' | 'public';
interface Entry { data: UserWorld; ownerKey: string; userId: string; status: string; publishedAt: string }

const MAX_WORLDS = 5000;
let entries = new Map<string, Entry>();
let source: UserWorldStore | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

export const isUserWorldId = (id: string | undefined): id is string => !!id && id.startsWith(USER_WORLD_PREFIX);

export function setUserWorldRows(rows: UserWorldRow[]): void {
  const next = new Map<string, Entry>();
  for (const row of rows) {
    if (row.status === 'REJECTED') continue;
    const parsed = userWorldSchema.safeParse(row.data);
    if (parsed.success) next.set(row.id, { data: parsed.data, ownerKey: `user:${row.userId}`, userId: row.userId, status: row.status, publishedAt: (row.reviewedAt ?? row.updatedAt).toISOString() });
  }
  entries = next;
}

export async function refreshUserWorlds(store: UserWorldStore | null = source): Promise<void> {
  if (!store) return;
  try {
    setUserWorldRows(await store.usable(MAX_WORLDS));
  } catch (e) {
    console.warn('[worlds] refresh failed:', e instanceof Error ? e.message : 'error');
  }
}

export function startUserWorldCache(store: UserWorldStore, everyMs = 60_000): void {
  source = store;
  void refreshUserWorlds();
  if (timer) clearInterval(timer);
  timer = setInterval(() => void refreshUserWorlds(), everyMs);
  timer.unref?.();
}

/** 대화·영상에 쓸 세계관 (없거나 쓸 수 없으면 undefined) */
export function userWorldFor(id: string | undefined, access: WorldAccess): UserWorld | undefined {
  const e = isUserWorldId(id) ? entries.get(id) : undefined;
  return e && (access === 'own' || e.status === 'PUBLISHED') ? e.data : undefined;
}
/** 세계관 주인 (사용 기록 장부용). 공개된 세계관만 */
export const userWorldOwner = (id: string | undefined): string | undefined => {
  const e = isUserWorldId(id) ? entries.get(id) : undefined;
  return e?.status === 'PUBLISHED' ? e.ownerKey : undefined;
};
/** 캐릭터에 붙일 수 있나: 내 세계관이거나 공개된 세계관 */
export const canAttachUserWorld = (id: string, userId: string | null): boolean => {
  const e = entries.get(id);
  return !!e && (e.status === 'PUBLISHED' || (!!userId && e.userId === userId));
};
/**
 * 채팅방에서 고른 세계관(레고식 조립)을 써도 되는지 확인한다: 운영팀 기본 세계관, 공개된 사용자 세계관, 또는 내 세계관.
 * 쓸 수 없으면 undefined (캐릭터의 원래 세계관으로 대화한다).
 */
export function playableWorldId(id: string | undefined, userId: string | null): string | undefined {
  if (!id) return undefined;
  if (isUserWorldId(id)) return canAttachUserWorld(id, userId) ? id : undefined;
  return findWorld(id) ? id : undefined;
}

export interface PublishedWorld { id: string; data: UserWorld; userId: string; publishedAt: string }
export const publishedUserWorlds = (): PublishedWorld[] =>
  [...entries.entries()].filter(([, e]) => e.status === 'PUBLISHED').map(([id, e]) => ({ id, data: e.data, userId: e.userId, publishedAt: e.publishedAt }))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
export const publishedUserWorld = (id: string): PublishedWorld | undefined => publishedUserWorlds().find((w) => w.id === id);
