import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import {
  appContentSchema,
  characterWorlds,
  defaultAppSettings,
  type AppContent,
  type CharacterWorld,
} from '@nexora/shared';
import { apiRequest } from '@/lib/query-client';

/**
 * 어드민에서 바꾸는 앱 콘텐츠 (세계관 · 홈 배너 · 공지 · 기능 켜기/끄기 · 점검 안내).
 * GET v1/content 를 주기적으로 받아 쓰고, 마지막으로 받은 값은 이 기기에 저장해
 * 불러오는 중이거나 오프라인일 때 쓴다. 한 번도 받지 못했으면 앱에 포함된 기본값을 쓴다.
 */

const CACHE_KEY = 'justu.content.v1';
const CREATOR_ALL_ON: NonNullable<AppContent['creator']> = { modes: { beginner: true, advanced: true, professional: true }, aiWriter: true, publishing: true };
export const contentQueryKey = ['v1/content'] as const;

function bundledContent(): AppContent {
  const s = defaultAppSettings();
  return {
    version: 'bundled',
    worlds: characterWorlds,
    home: s.home,
    notice: s.notice,
    features: s.operations.features,
    maintenance: s.operations.maintenance,
    guestTrialLimit: s.operations.guestTrialLimit,
  };
}

type ContentValue = {
  content: AppContent;
  /** 서버에서 받은 값인지 (false면 저장본 또는 기본값) */
  live: boolean;
  worlds: CharacterWorld[];
  findWorld: (id: string | undefined | null) => CharacterWorld | undefined;
  home: AppContent['home'];
  notice: AppContent['notice'];
  features: AppContent['features'];
  maintenance: AppContent['maintenance'];
  guestTrialLimit: number;
  /** Creator Studio 운영 설정 (보이는 모드, AI 작가, 공개 신청) */
  creator: NonNullable<AppContent['creator']>;
  /** 테스트 기간: 게스트 체험 제한 없음 (체험 안내·소진 화면 숨김) */
  guestTrialUnlimited: boolean;
  refresh: () => Promise<void>;
  /** 이번 실행 동안 닫은 공지 (공지 문구 기준) */
  dismissedNotices: ReadonlySet<string>;
  dismissNotice: (key: string) => void;
};

const ContentContext = createContext<ContentValue | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  const [cached, setCached] = useState<AppContent | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());

  // 마지막으로 받은 콘텐츠 복원 (불러오는 중 · 오프라인일 때 사용)
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const parsed = appContentSchema.safeParse(JSON.parse(raw));
        if (parsed.success) setCached(parsed.data);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const query = useQuery<AppContent>({
    queryKey: contentQueryKey,
    queryFn: async ({ signal }) => {
      const data = appContentSchema.parse(await apiRequest('v1/content', { signal }));
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data)).catch(() => undefined);
      return data;
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

  // 휴대폰 앱: 앱이 다시 앞으로 오면 새로 받는다 (웹은 refetchOnWindowFocus 가 처리)
  const { refetch } = query;
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);

  const refresh = useCallback(async () => { await refetch(); }, [refetch]);
  const dismissNotice = useCallback((key: string) => {
    setDismissed((prev) => new Set(prev).add(key));
  }, []);

  const value = useMemo<ContentValue>(() => {
    const content = query.data ?? cached ?? bundledContent();
    const worlds = content.worlds.length ? content.worlds : characterWorlds;
    const byId = new Map(worlds.map((w) => [w.id, w]));
    return {
      content,
      live: !!query.data,
      worlds,
      findWorld: (id) => (id ? byId.get(id) : undefined),
      home: content.home,
      notice: content.notice,
      features: content.features,
      maintenance: content.maintenance,
      guestTrialLimit: content.guestTrialLimit,
      creator: content.creator ?? CREATOR_ALL_ON,
      guestTrialUnlimited: !!content.guestTrialUnlimited,
      refresh,
      dismissedNotices: dismissed,
      dismissNotice,
    };
  }, [query.data, cached, refresh, dismissed, dismissNotice]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentValue {
  const value = useContext(ContentContext);
  if (!value) throw new Error('useContent must be used inside ContentProvider.');
  return value;
}
