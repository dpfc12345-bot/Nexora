import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SwipeAction } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useSwipeAction, useSwipedIdsQuery } from '@/lib/api-hooks';

const GUEST_KEY = 'justu.guestSwipes.v1';
type Decisions = Record<string, SwipeAction>;

/**
 * 카드 덱의 Like/Pass 기록.
 * - 비회원: 가입 없이 바로 쓸 수 있게 기기(AsyncStorage)에 저장.
 * - 회원: 계정 DB에 저장(PUT /v1/me/swipes). 화면은 저장을 기다리지 않고 바로 다음 카드로 넘어간다.
 */
export function useDeckSwipes() {
  const { user } = useAuth();
  const swipe = useSwipeAction();
  const server = useSwipedIdsQuery(!!user);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [ready, setReady] = useState(false);
  const owner = user?.id ?? 'guest';
  const ownerRef = useRef(owner);
  ownerRef.current = owner;

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setDecisions({});
    if (user) {
      setReady(true);
      return;
    }
    AsyncStorage.getItem(GUEST_KEY)
      .then((raw) => {
        if (cancelled) return;
        try {
          const parsed: unknown = raw ? JSON.parse(raw) : {};
          if (parsed && typeof parsed === 'object') setDecisions(parsed as Decisions);
        } catch { /* 손상된 값은 무시 */ }
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [user]);

  const record = useCallback((characterId: string, action: SwipeAction) => {
    const forOwner = ownerRef.current;
    setDecisions((prev) => {
      const next = { ...prev, [characterId]: action };
      if (forOwner === 'guest') void AsyncStorage.setItem(GUEST_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
    if (forOwner !== 'guest') swipe.mutate({ characterId, action });
  }, [swipe]);

  /** 비회원: 넘긴 카드를 처음부터 다시 본다. (회원의 서버 기록은 그대로) */
  const reset = useCallback(() => {
    setDecisions({});
    if (ownerRef.current === 'guest') void AsyncStorage.removeItem(GUEST_KEY).catch(() => undefined);
  }, []);

  // 덱에서 뺄 캐릭터: 이 기기에서 방금 고른 것 + (회원) 서버에 저장된 기록
  const serverIds = server.data?.characterIds;
  const decided = useMemo(() => new Set([...(serverIds ?? []), ...Object.keys(decisions)]), [serverIds, decisions]);
  const loaded = ready && (!user || !server.isPending || server.isError);

  return { decisions, decided, record, reset, ready: loaded, saveError: swipe.isError };
}
