import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import {
  CUSTOM_CHARACTER_PREFIX,
  customCharacterSchema,
  type CreatorCharacter,
  type CreatorCharacterVersion,
  type CreatorPublicCard,
  type CreatorPublishing,
  type CreatorSubmitBlock,
  type CreatorSubmitRequest,
  type CustomCharacter,
} from '@nexora/shared';
import { apiRequest } from '@/lib/query-client';
import { useAuth } from './AuthContext';
import { useChat, type ChatCharacterSnapshot } from './ChatContext';

/**
 * Creator Studio '내가 만들기' 캐릭터.
 * 서버(회원 계정 또는 게스트 체험 세션)에 저장하고, 기기에도 사본을 둔다 (바로 열리고 오프라인에서도 보이게).
 * 서버에 없는 기기 사본은 올린다 — 예전 버전(기기에만 저장)에서 만든 캐릭터, 로그인 전에 만든 캐릭터가 여기에 해당한다.
 */
const KEY = 'justu.myCharacters.v1';
const metaSchema = z.object({
  updatedAt: z.number().optional(),
  /** 서버 상태 (PRIVATE·PENDING·PUBLISHED·REJECTED) */
  status: z.string().optional(),
  version: z.number().optional(),
  reviewNote: z.string().nullable().optional(),
  /** 서버에 아직 못 올린 변경 */
  dirty: z.boolean().optional(),
  /** 리믹스 원작 */
  remixOf: z.object({ id: z.string(), name: z.string() }).nullable().optional(),
  /** 공개 설정 (서버 값) */
  publishing: z.object({
    visibility: z.string(), rating: z.string(), allowRemix: z.boolean(), allowVideo: z.boolean(), showPrompt: z.boolean(),
  }).optional(),
});
const storedSchema = z.array(customCharacterSchema.extend({ id: z.string().startsWith(CUSTOM_CHARACTER_PREFIX), createdAt: z.number() }).merge(metaSchema));
export type MyCharacter = CustomCharacter & { id: string; createdAt: number } & z.infer<typeof metaSchema>;

type Value = {
  list: MyCharacter[];
  ready: boolean;
  /** 서버와 맞추는 중 */
  syncing: boolean;
  get: (id: string | undefined) => MyCharacter | undefined;
  save: (input: CustomCharacter, id?: string, opts?: { note?: string; publishing?: CreatorPublishing }) => Promise<MyCharacter>;
  remove: (id: string) => Promise<void>;
  versions: (id: string) => Promise<CreatorCharacterVersion[]>;
  restore: (id: string, version: number) => Promise<MyCharacter | undefined>;
  /** 서버 응답(심사 상태 등)을 기기 사본에 반영 */
  applyServer: (c: CreatorCharacter) => void;
  /** 공개 신청 (회원만). 막히면 이유를 돌려준다 */
  submit: (id: string, publishing: CreatorSubmitRequest['publishing']) => Promise<{ ok: true } | { ok: false; reason: CreatorSubmitBlock }>;
  /** 공개 취소 → 비공개 */
  unpublish: (id: string) => Promise<void>;
  /** 스튜디오에서 보이는 순서 바꾸기 (이 기기에 저장) */
  move: (id: string, dir: -1 | 1) => void;
};
const Ctx = createContext<Value | null>(null);

export const isMyCharacterId = (id: string | undefined) => !!id && id.startsWith(CUSTOM_CHARACTER_PREFIX);
export const newMyCharacterId = () => `${CUSTOM_CHARACTER_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const META_KEYS = ['id', 'createdAt', 'updatedAt', 'status', 'version', 'reviewNote', 'dirty', 'publishing', 'remixOf'] as const;
/** 캐릭터 시트만 (서버 메타 제외) */
export function sheetOf(c: MyCharacter): CustomCharacter {
  const copy: Record<string, unknown> = { ...c };
  for (const k of META_KEYS) delete copy[k];
  return customCharacterSchema.parse(copy);
}

/** 채팅 스레드용 스냅샷 (서버에는 custom 설정이 함께 전송된다) */
export function mySnapshot(c: MyCharacter): ChatCharacterSnapshot {
  const custom = sheetOf(c);
  // 기본 이미지가 없으면 '' → 화면에서 AI 이미지(custom.imageUrl) 또는 이름 첫 글자로 표시
  return { id: c.id, name: c.name, portrait: (c.portrait ?? '') as ChatCharacterSnapshot['portrait'], occupation: c.occupation, age: c.age, gender: c.gender, openingLine: c.openingLine, custom };
}

/** 다른 사람이 공개한 캐릭터의 채팅 스냅샷 (설정은 보내지 않는다 — 서버가 저장된 설정으로 연기) */
export function publicSnapshot(card: CreatorPublicCard): ChatCharacterSnapshot {
  return {
    id: card.id, name: card.name, portrait: (card.portrait ?? '') as ChatCharacterSnapshot['portrait'], occupation: card.occupation, age: card.age, gender: card.gender,
    ...(card.imageUrl ? { imageUrl: card.imageUrl } : {}),
    creator: { ...(card.stories ? { stories: card.stories } : {}), ...(card.episodic ? { episodic: true } : {}), ...(card.openingLine ? { openingLine: card.openingLine } : {}), ...(card.status ? { status: card.status } : {}) },
  };
}

const fromServer = (c: CreatorCharacter, createdAt?: number): MyCharacter => ({
  ...c.data,
  id: c.id,
  createdAt: createdAt ?? Date.parse(c.createdAt),
  updatedAt: Date.parse(c.updatedAt),
  status: c.status,
  version: c.version,
  reviewNote: c.reviewNote,
  ...(c.remixOf ? { remixOf: c.remixOf } : {}),
  publishing: { visibility: c.visibility, rating: c.rating, allowRemix: c.allowRemix, allowVideo: c.allowVideo, showPrompt: c.showPrompt },
});

const ORDER_KEY = 'justu.myCharacters.order.v1';

export function MyCharactersProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<MyCharacter[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const listRef = useRef(list);
  listRef.current = list;
  const { user } = useAuth();
  const { isGuest, guestTrial } = useChat();
  // 서버 주인: 회원이면 회원 ID, 게스트면 체험 세션이 생긴 뒤에만
  const owner = user ? `user:${user.id}` : isGuest && guestTrial ? 'guest' : null;

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) { const parsed = storedSchema.safeParse(JSON.parse(raw)); if (parsed.success) setList(parsed.data); } })
      .catch(() => undefined)
      .finally(() => setReady(true));
    AsyncStorage.getItem(ORDER_KEY)
      .then((raw) => { const v: unknown = raw ? JSON.parse(raw) : null; if (Array.isArray(v)) setOrder(v.filter((x): x is string => typeof x === 'string').slice(0, 200)); })
      .catch(() => undefined);
  }, []);

  const persist = useCallback(async (next: MyCharacter[]) => {
    listRef.current = next;
    setList(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  const upload = useCallback(async (c: MyCharacter, opts?: { note?: string; publishing?: CreatorPublishing }) => {
    const res = await apiRequest<{ character: CreatorCharacter | null }>(`/v1/creator/characters/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({ data: sheetOf(c), ...(opts?.note ? { note: opts.note.slice(0, 80) } : {}), ...(opts?.publishing ? { publishing: opts.publishing } : {}) }),
    });
    return res.character;
  }, []);

  // 서버와 맞추기: 서버 목록을 받아 더 새 것을 쓰고, 서버에 없거나 못 올린 기기 사본은 올린다.
  useEffect(() => {
    if (!ready || !owner) return;
    let cancelled = false;
    setSyncing(true);
    void (async () => {
      try {
        const { characters } = await apiRequest<{ characters: CreatorCharacter[] }>('/v1/creator/characters');
        if (cancelled) return;
        const local = listRef.current;
        const byId = new Map(local.map((c) => [c.id, c]));
        const merged: MyCharacter[] = characters.map((s) => {
          const mine = byId.get(s.id);
          return mine?.dirty && (mine.updatedAt ?? 0) > Date.parse(s.updatedAt) ? mine : fromServer(s, mine?.createdAt);
        });
        const onServer = new Set(characters.map((s) => s.id));
        const toUpload = local.filter((c) => !onServer.has(c.id) || merged.find((m) => m.id === c.id)?.dirty);
        for (const c of local) if (!onServer.has(c.id)) merged.push(c);
        merged.sort((a, b) => b.createdAt - a.createdAt);
        await persist(merged);
        for (const c of toUpload) {
          const saved = await upload(c).catch(() => null);
          if (cancelled) return;
          if (saved) await persist(listRef.current.map((x) => (x.id === saved.id ? fromServer(saved, x.createdAt) : x)));
        }
      } catch {
        // 서버에 닿지 않으면 기기 사본으로 계속 쓴다 (다음에 다시 맞춘다)
      } finally {
        if (!cancelled) setSyncing(false);
      }
    })();
    return () => { cancelled = true; };
  }, [ready, owner, persist, upload]);

  const save = useCallback<Value['save']>(async (input, id, opts) => {
    const clean = customCharacterSchema.parse(input);
    const existing = id ? listRef.current.find((c) => c.id === id) : undefined;
    const item: MyCharacter = {
      ...clean,
      id: existing?.id ?? newMyCharacterId(),
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      ...(existing?.status ? { status: existing.status } : {}),
      ...(existing?.version ? { version: existing.version } : {}),
      ...(existing?.publishing ? { publishing: existing.publishing } : {}),
      dirty: true,
    };
    await persist(existing ? listRef.current.map((c) => (c.id === item.id ? item : c)) : [item, ...listRef.current]);
    if (!owner) return item;
    const saved = await upload(item, opts).catch(() => null);
    if (!saved) return item;
    const synced = fromServer(saved, item.createdAt);
    await persist(listRef.current.map((c) => (c.id === synced.id ? synced : c)));
    return synced;
  }, [owner, persist, upload]);

  const remove = useCallback(async (id: string) => {
    await persist(listRef.current.filter((c) => c.id !== id));
    if (owner) await apiRequest(`/v1/creator/characters/${id}`, { method: 'DELETE' }).catch(() => undefined);
  }, [owner, persist]);

  const versions = useCallback(async (id: string) => {
    const res = await apiRequest<{ versions: CreatorCharacterVersion[] }>(`/v1/creator/characters/${id}/versions`);
    return res.versions;
  }, []);

  const applyServer = useCallback((c: CreatorCharacter) => {
    const mine = listRef.current.find((x) => x.id === c.id);
    void persist(mine ? listRef.current.map((x) => (x.id === c.id ? fromServer(c, x.createdAt) : x)) : [fromServer(c), ...listRef.current]);
  }, [persist]);

  const restore = useCallback(async (id: string, version: number) => {
    const res = await apiRequest<{ character: CreatorCharacter | null }>(`/v1/creator/characters/${id}/restore`, { method: 'POST', body: JSON.stringify({ version }) });
    if (!res.character) return undefined;
    applyServer(res.character);
    return fromServer(res.character);
  }, [applyServer]);

  const submit = useCallback(async (id: string, publishing: CreatorSubmitRequest['publishing']) => {
    try {
      const res = await apiRequest<{ character?: CreatorCharacter | null; blocked?: CreatorSubmitBlock }>(`/v1/creator/characters/${id}/submit`, { method: 'POST', body: JSON.stringify({ publishing }) });
      if (res.blocked) return { ok: false as const, reason: res.blocked };
      if (res.character) applyServer(res.character);
      return { ok: true as const };
    } catch {
      return { ok: false as const, reason: 'failed' as const };
    }
  }, [applyServer]);

  const unpublish = useCallback(async (id: string) => {
    const res = await apiRequest<{ character: CreatorCharacter | null }>(`/v1/creator/characters/${id}/unpublish`, { method: 'POST' });
    if (res.character) applyServer(res.character);
  }, [applyServer]);

  const get = useCallback((id: string | undefined) => list.find((c) => c.id === id), [list]);
  // 순서를 정하지 않은(새로 만든) 캐릭터가 앞에, 그다음 내가 정한 순서
  const ordered = useMemo(() => {
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...list.filter((c) => !rank.has(c.id)), ...list.filter((c) => rank.has(c.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)];
  }, [list, order]);
  const move = useCallback((id: string, dir: -1 | 1) => {
    const ids = ordered.map((c) => c.id);
    const i = ids.indexOf(id); const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    setOrder(ids);
    void AsyncStorage.setItem(ORDER_KEY, JSON.stringify(ids)).catch(() => undefined);
  }, [ordered]);

  const value = useMemo(() => ({ list: ordered, ready, syncing, get, save, remove, versions, restore, applyServer, submit, unpublish, move }), [ordered, ready, syncing, get, save, remove, versions, restore, applyServer, submit, unpublish, move]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMyCharacters() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMyCharacters must be inside MyCharactersProvider');
  return v;
}
