import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { audienceModeSchema, audiencePreferencesSchema, type AudienceMode } from '@nexora/shared';
import { useAuth } from './AuthContext';
import { apiRequest, queryClient } from '@/lib/query-client';

const GUEST_KEY = 'justu:guest-audience-mode';
const audienceQueryKey = (userId: string) => ['audience-preference', userId] as const;
type AudienceValue = {
  mode: AudienceMode | null; loading: boolean; saving: boolean; error: string | null; isGuest: boolean;
  setMode: (mode: AudienceMode | null) => Promise<void>;
  retry: () => Promise<void>;
};
const AudienceContext = createContext<AudienceValue | null>(null);

export function AudienceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const owner = user?.id ?? 'guest';
  const [guest, setGuest] = useState<AudienceMode | null>(null);
  const [guestLoaded, setGuestLoaded] = useState(false);
  const [action, setAction] = useState<{ owner: string; busy: boolean; error: string | null }>({ owner, busy: false, error: null });
  const pending = useRef<{ owner: string } | null>(null);
  const failedSave = useRef<{ owner: string; mode: AudienceMode | null } | null>(null);
  const loadGuest = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(GUEST_KEY);
      setGuest(stored === null ? null : audienceModeSchema.parse(stored));
      setAction(previous => previous.owner === 'guest' ? { ...previous, error: null } : previous);
    } catch {
      setAction({ owner: 'guest', busy: false, error: 'Could not restore your content mode. Retry or choose again.' });
    } finally { setGuestLoaded(true); }
  }, []);
  useEffect(() => { void loadGuest(); }, [loadGuest]);
  const preference = useQuery({
    queryKey: audienceQueryKey(user?.id ?? ''), enabled: Boolean(user), retry: false,
    queryFn: async ({ signal }) => audiencePreferencesSchema.parse(await apiRequest('v1/me/audience', { signal })),
  });
  const setMode = useCallback(async (mode: AudienceMode | null) => {
    audienceModeSchema.nullable().parse(mode);
    if (pending.current?.owner === owner) return;
    const operation = { owner };
    pending.current = operation;
    setAction({ owner, busy: true, error: null });
    try {
      if (user) {
        await queryClient.cancelQueries({ queryKey: audienceQueryKey(user.id) });
        const result = audiencePreferencesSchema.parse(await apiRequest('v1/me/audience', {
          method: 'PUT', body: JSON.stringify({ mode }),
        }));
        queryClient.setQueryData(audienceQueryKey(user.id), result);
      } else {
        if (mode === null) await AsyncStorage.removeItem(GUEST_KEY);
        else await AsyncStorage.setItem(GUEST_KEY, mode);
        setGuest(mode);
      }
      if (failedSave.current?.owner === owner) failedSave.current = null;
      setAction({ owner, busy: false, error: null });
    } catch {
      failedSave.current = { owner, mode };
      setAction({ owner, busy: false, error: 'Could not save your content mode. Please try again.' });
      throw new Error('Content mode could not be saved');
    } finally { if (pending.current === operation) pending.current = null; }
  }, [owner, user]);
  return <AudienceContext.Provider value={{
    mode: user ? preference.data?.mode ?? null : guest,
    loading: user ? preference.isPending : !guestLoaded,
    saving: action.owner === owner && action.busy,
    error: action.owner === owner && action.error ? action.error : user && preference.isError ? 'Could not load your content mode. Please retry.' : null,
    isGuest: !user, setMode,
    retry: async () => {
      if (failedSave.current?.owner === owner) await setMode(failedSave.current.mode);
      else if (user) await preference.refetch();
      else await loadGuest();
    },
  }}>{children}</AudienceContext.Provider>;
}

export function useAudience() {
  const value = useContext(AudienceContext);
  if (!value) throw new Error('useAudience must be inside AudienceProvider');
  return value;
}

// Boot and outer error boundaries can paint the neutral default without a provider.
export const useAudienceMode = () => useContext(AudienceContext)?.mode ?? null;
