import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/qa-chat';
import { avatarApi, type UsageSummary, type UsageTotals } from '../api/avatar';

export type SessionNotice = 'limit' | 'daily' | 'liveNotConfigured' | 'adminOnly' | null;

/**
 * Avatar/Voice 세션 관리.
 * - 아바타 또는 음성 모드가 켜져 있을 때만 서버 세션을 연다 (꺼지면 즉시 종료)
 * - 재생마다 길이/시간을 기록하고 세션·일일 한도를 넘으면 자동으로 끈다
 * - 같은 메시지를 다시 재생하면 "캐시 재생"으로 기록 (새 생성 아님)
 */
export function useAvatarSession(
  active: boolean,
  wantLive: boolean,
  adminToken: string,
  onLimit: () => void,
) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [mode, setMode] = useState<'mock' | 'live'>('mock');
  const [usage, setUsage] = useState<UsageTotals | null>(null);
  const [maxSeconds, setMaxSeconds] = useState(300);
  const [today, setToday] = useState<UsageSummary | null>(null);
  const [notice, setNotice] = useState<SessionNotice>(null);
  const generated = useRef(new Set<string>());
  const sessionRef = useRef<string | null>(null);

  const refreshToday = useCallback(() => {
    avatarApi
      .usage()
      .then(setToday)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const open = async () => {
      let started: Awaited<ReturnType<typeof avatarApi.start>> | null = null;
      let usedMode: 'mock' | 'live' = 'mock';
      if (wantLive) {
        try {
          started = await avatarApi.start('live', adminToken);
          usedMode = 'live';
        } catch (err) {
          // live 불가 → 비용 없는 mock으로 진행
          const code = err instanceof ApiError ? err.code : '';
          setNotice(code === 'ADMIN_ONLY' ? 'adminOnly' : 'liveNotConfigured');
        }
      }
      started ??= await avatarApi.start('mock');
      if (cancelled) {
        void avatarApi.end(started.sessionId).catch(() => undefined);
        return;
      }
      sessionRef.current = started.sessionId;
      setSessionId(started.sessionId);
      setMode(usedMode);
      setUsage(started.usage);
      setMaxSeconds(started.maxSeconds);
      refreshToday();
    };
    open().catch(() => undefined);

    const onUnload = () => sessionRef.current && avatarApi.endOnUnload(sessionRef.current);
    window.addEventListener('pagehide', onUnload);
    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', onUnload);
      const id = sessionRef.current;
      sessionRef.current = null;
      setSessionId(null);
      if (id)
        void avatarApi
          .end(id)
          .then(refreshToday)
          .catch(() => undefined);
    };
  }, [active, wantLive, adminToken, refreshToday]);

  /** 재생 기록. 한도 초과면 false */
  const record = useCallback(
    async (messageId: string, lang: 'en' | 'ar', chars: number, seconds: number) => {
      const id = sessionRef.current;
      if (!id) return true;
      const cached = generated.current.has(messageId);
      generated.current.add(messageId);
      try {
        const r = await avatarApi.speech(id, { messageId, lang, chars, seconds, cached });
        setUsage(r.usage);
        refreshToday();
        if (r.limitReached) {
          setNotice('limit');
          onLimit();
          return false;
        }
        return true;
      } catch (err) {
        const code = err instanceof ApiError ? err.code : '';
        if (code === 'SESSION_LIMIT' || code === 'DAILY_LIMIT') {
          setNotice(code === 'DAILY_LIMIT' ? 'daily' : 'limit');
          onLimit();
          return false;
        }
        return true;
      }
    },
    [onLimit, refreshToday],
  );

  /** 세션이 남아 있는지 (재생 전에 확인) */
  const canSpeak = useCallback(() => !usage || usage.seconds < maxSeconds, [usage, maxSeconds]);

  return {
    sessionId,
    mode,
    usage,
    maxSeconds,
    today,
    notice,
    setNotice,
    record,
    canSpeak,
    refreshToday,
  };
}
