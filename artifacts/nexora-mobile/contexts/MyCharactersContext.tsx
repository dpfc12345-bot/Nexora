import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import { CUSTOM_CHARACTER_PREFIX, customCharacterSchema, type CustomCharacter } from '@nexora/shared';
import type { ChatCharacterSnapshot } from './ChatContext';

/**
 * 스튜디오 '내가 만들기' 캐릭터. 지금은 이 기기에만 저장되고 나만 볼 수 있다 (공개·서버 저장은 다음 단계).
 */
const KEY = 'justu.myCharacters.v1';
const storedSchema = z.array(customCharacterSchema.extend({ id: z.string().startsWith(CUSTOM_CHARACTER_PREFIX), createdAt: z.number() }));
export type MyCharacter = CustomCharacter & { id: string; createdAt: number };

type Value = {
  list: MyCharacter[];
  ready: boolean;
  get: (id: string | undefined) => MyCharacter | undefined;
  save: (input: CustomCharacter, id?: string) => Promise<MyCharacter>;
  remove: (id: string) => Promise<void>;
};
const Ctx = createContext<Value | null>(null);

export const isMyCharacterId = (id: string | undefined) => !!id && id.startsWith(CUSTOM_CHARACTER_PREFIX);

/** 채팅 스레드용 스냅샷 (서버에는 custom 설정이 함께 전송된다) */
export function mySnapshot(c: MyCharacter): ChatCharacterSnapshot {
  const { id, createdAt: _createdAt, ...custom } = c;
  // 기본 이미지가 없으면 '' → 화면에서 AI 이미지(custom.imageUrl) 또는 이름 첫 글자로 표시
  return { id, name: c.name, portrait: (c.portrait ?? '') as ChatCharacterSnapshot['portrait'], occupation: c.occupation, age: c.age, gender: c.gender, openingLine: c.openingLine, custom };
}

export function MyCharactersProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<MyCharacter[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) { const parsed = storedSchema.safeParse(JSON.parse(raw)); if (parsed.success) setList(parsed.data); } })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const persist = useCallback(async (next: MyCharacter[]) => {
    setList(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  const save = useCallback(async (input: CustomCharacter, id?: string) => {
    const clean = customCharacterSchema.parse(input);
    const existing = id ? list.find((c) => c.id === id) : undefined;
    const item: MyCharacter = {
      ...clean,
      id: existing?.id ?? `${CUSTOM_CHARACTER_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await persist(existing ? list.map((c) => (c.id === item.id ? item : c)) : [item, ...list]);
    return item;
  }, [list, persist]);

  const remove = useCallback(async (id: string) => { await persist(list.filter((c) => c.id !== id)); }, [list, persist]);
  const get = useCallback((id: string | undefined) => list.find((c) => c.id === id), [list]);

  const value = useMemo(() => ({ list, ready, get, save, remove }), [list, ready, get, save, remove]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMyCharacters() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMyCharacters must be inside MyCharactersProvider');
  return v;
}
