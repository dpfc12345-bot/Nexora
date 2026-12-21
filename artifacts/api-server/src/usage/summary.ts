import type { CreatorUsageItem, CreatorUsageResponse } from '@nexora/shared';
import type { AssetUseCount } from './store';

/** 장부 집계 → 내 창작물별 요약 (금액 없음). 지워진 창작물의 기록은 이름 없이 건너뛴다 */
export function usageSummary(mine: { id: string; name: string }[], counts: AssetUseCount[], days: number): CreatorUsageResponse {
  const items = new Map<string, CreatorUsageItem>(mine.map((m) => [m.id, { assetType: 'CHARACTER', id: m.id, name: m.name, chats: 0, chatters: 0, videos: 0, viaRemix: { chats: 0, videos: 0 } }]));
  for (const c of counts) {
    const item = c.assetType === 'CHARACTER' ? items.get(c.assetId) : undefined;
    if (!item) continue;
    if (c.role === 'DIRECT') {
      if (c.kind === 'CHAT_REPLY') { item.chats += c.count; item.chatters += c.people; }
      if (c.kind === 'VIDEO_CREATED') item.videos += c.count;
    } else {
      if (c.kind === 'CHAT_REPLY') item.viaRemix.chats += c.count;
      if (c.kind === 'VIDEO_CREATED') item.viaRemix.videos += c.count;
    }
  }
  const list = [...items.values()];
  return {
    days,
    items: list,
    totals: list.reduce((t, i) => ({ chats: t.chats + i.chats, videos: t.videos + i.videos, viaRemixChats: t.viaRemixChats + i.viaRemix.chats, viaRemixVideos: t.viaRemixVideos + i.viaRemix.videos }), { chats: 0, videos: 0, viaRemixChats: 0, viaRemixVideos: 0 }),
  };
}
