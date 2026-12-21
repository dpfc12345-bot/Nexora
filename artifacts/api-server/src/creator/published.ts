import type { AuthorRef, CreatorPublicCard, CreatorRating, CustomCharacter } from '@nexora/shared';
import { parseData, type CreatorRow, type CreatorStore } from './store';
import { noteCharacterUse } from '../usage/ledger';

/**
 * 공개된 크리에이터 캐릭터 (승인된 PUBLIC·LINK). 채팅 라우트는 동기 함수라 메모리에 들고 있는다.
 * 다른 사람이 공개 캐릭터와 대화할 때 앱은 설정을 보내지 않고, 서버가 여기서 찾아 연기한다
 * (창작자가 설정 공개를 끈 경우 설정 전문이 앱으로 나가지 않게).
 * 심사·공개 취소·편집 직후 refreshPublished() 로 바로 갱신하고, 1분마다 다시 읽는다.
 */
interface Entry { sheet: CustomCharacter; card: CreatorPublicCard; listed: boolean; ownerKey: string; remixOf?: string }
/** 캐릭터 id → 주인. 서버가 켜진 뒤 공개 목록에 있었던 캐릭터만 안다 (리믹스가 쓰일 때 원작자를 장부에 적는 데 쓴다) */
const owners = new Map<string, string>();

const MAX_PUBLISHED = 500;
let entries = new Map<string, Entry>();
let source: CreatorStore | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
/** 작가 표시를 카드에 붙이는 데 쓴다 (회원 id → 작가). 없으면 붙이지 않는다 */
let authorSource: { refsForUsers(userIds: string[]): Promise<Map<string, AuthorRef>> } | null = null;
export function setAuthorSource(src: typeof authorSource): void { authorSource = src; }

export function toPublicCard(row: CreatorRow, sheet: CustomCharacter): CreatorPublicCard {
  const first = sheet.scenarios?.[0];
  return {
    id: row.id,
    name: sheet.name,
    gender: sheet.gender,
    age: sheet.age,
    occupation: sheet.occupation,
    bio: sheet.bio,
    ...(sheet.tagline ? { tagline: sheet.tagline } : {}),
    ...(sheet.tags?.length ? { tags: sheet.tags } : {}),
    ...(sheet.imageUrl ? { imageUrl: sheet.imageUrl } : {}),
    ...(sheet.portrait ? { portrait: sheet.portrait } : {}),
    ...((first?.opening || sheet.openingLine) ? { opening: first?.opening || sheet.openingLine } : {}),
    ...(sheet.openingLine ? { openingLine: sheet.openingLine } : {}),
    ...(sheet.scenarios?.length ? { stories: sheet.scenarios.map((s) => ({ id: s.id, title: s.title, ...(s.opening ? { opening: s.opening } : {}), ...(s.coverUrl ? { coverUrl: s.coverUrl } : {}), ...(s.branches?.length ? { branches: s.branches } : {}) })) } : {}),
    ...(sheet.episodic ? { episodic: true } : {}),
    rating: row.rating as CreatorRating,
    allowVideo: row.allowVideo,
    allowRemix: row.allowRemix,
    ...(sheet.variables?.some((v) => !v.hidden) ? { status: sheet.variables.filter((v) => !v.hidden).map(({ key, label, initial, min, max }) => ({ key, label, initial, min, max })) } : {}),
    ...(row.showPrompt ? { sheet } : {}),
    ...(row.remixOfName ? { remixOfName: row.remixOfName } : {}),
    ...(row.chatterCount ? { chatters: row.chatterCount } : {}),
    publishedAt: (row.reviewedAt ?? row.updatedAt).toISOString(),
  };
}

export function setPublishedRows(rows: CreatorRow[], authors: Map<string, AuthorRef> = new Map()): void {
  const next = new Map<string, Entry>();
  for (const row of rows) {
    if (row.status !== 'PUBLISHED' || (row.visibility !== 'PUBLIC' && row.visibility !== 'LINK')) continue;
    const sheet = parseData(row.data);
    if (!sheet) continue;
    const ownerKey = row.userId ? `user:${row.userId}` : `guest:${row.guestTrialId}`;
    owners.set(row.id, ownerKey);
    const author = row.userId ? authors.get(row.userId) : undefined;
    next.set(row.id, { sheet, card: { ...toPublicCard(row, sheet), ...(author ? { author } : {}) }, listed: row.visibility === 'PUBLIC', ownerKey, ...(row.remixOf ? { remixOf: row.remixOf } : {}) });
  }
  entries = next;
}

export async function refreshPublished(store: CreatorStore | null = source): Promise<void> {
  if (!store) return;
  try {
    const rows = await store.published(MAX_PUBLISHED);
    const userIds = [...new Set(rows.map((r) => r.userId).filter((id): id is string => !!id))];
    const authors = authorSource ? await authorSource.refsForUsers(userIds).catch(() => new Map<string, AuthorRef>()) : new Map<string, AuthorRef>();
    setPublishedRows(rows, authors);
  } catch (e) {
    console.warn('[creator] published refresh failed:', e instanceof Error ? e.message : 'error');
  }
}

/** 서버 시작 때 한 번 (store 가 없으면 아무것도 하지 않는다) */
/** 공개 캐릭터와의 대화를 성과에 센다 (주인 대화는 저장소에서 뺀다). 실패해도 대화에는 영향 없음 */
export function notePublicChat(characterId: string, ownerKey: string): void {
  if (!source || !entries.has(characterId)) return;
  source.recordChat(characterId, ownerKey).catch(() => undefined);
  noteCharacterUse('CHAT_REPLY', ownerKey, characterId);
}

export function startPublishedCache(store: CreatorStore, everyMs = 60_000): void {
  source = store;
  void refreshPublished();
  if (timer) clearInterval(timer);
  timer = setInterval(() => void refreshPublished(), everyMs);
  timer.unref?.();
}

/** 승인된 캐릭터의 설정 (채팅에서 앱이 설정을 보내지 않았을 때) */
export const publishedSheet = (id: string): CustomCharacter | undefined => entries.get(id)?.sheet;
/** 영상: 창작자가 영상 만들기를 허용한 공개 캐릭터만 */
export const publishedVideoSheet = (id: string): CustomCharacter | undefined => {
  const e = entries.get(id);
  return e?.card.allowVideo ? e.sheet : undefined;
};
/** 공개 캐릭터의 주인과 (리믹스면) 원작·원작자. 사용 기록 장부용 */
export function publishedOrigin(id: string): { ownerKey: string; remixOf?: { id: string; ownerKey: string } } | undefined {
  const e = entries.get(id);
  if (!e) return undefined;
  const origin = e.remixOf ? owners.get(e.remixOf) : undefined;
  return { ownerKey: e.ownerKey, ...(e.remixOf && origin ? { remixOf: { id: e.remixOf, ownerKey: origin } } : {}) };
}
export const publishedCard = (id: string): CreatorPublicCard | undefined => entries.get(id)?.card;
/** 이 세계관 안에 있는 공개 캐릭터 수 */
export const publicCountByWorld = (worldId: string): number => [...entries.values()].filter((e) => e.listed && e.sheet.worldId === worldId).length;
/** 한 작가의 공개 캐릭터 (PUBLIC 만, 최근 승인 순) */
export const publicCardsByOwner = (ownerKey: string): CreatorPublicCard[] =>
  [...entries.values()].filter((e) => e.listed && e.ownerKey === ownerKey).map((e) => e.card).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
/** 탐색 목록 (PUBLIC 만, 최근 승인 순) */
export const publicCards = (): CreatorPublicCard[] =>
  [...entries.values()].filter((e) => e.listed).map((e) => e.card).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
