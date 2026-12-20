import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { genderSchema, preferencesSchema, type Gender, type UserPreferences } from '@nexora/shared';
import { useAuth } from './AuthContext';
import { apiRequest, queryClient } from '@/lib/query-client';

const GUEST_KEY = 'justu:guest-gender';
export const preferencesQueryKey = (userId: string) => ['/v1/me/preferences', userId] as const;
type PreferencesValue = {
  gender: Gender | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  isGuest: boolean;
  setGender: (gender: Gender | null) => Promise<void>;
  retry: () => Promise<void>;
};
const PreferencesContext = createContext<PreferencesValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const owner = user?.id ?? 'guest';
  const [guest, setGuest] = useState<Gender | null>(null);
  const [guestLoaded, setGuestLoaded] = useState(false);
  const [action, setAction] = useState<{ owner: string; error: string | null; busy: boolean }>({ owner: 'guest', error: null, busy: false });
  const loadGuest = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(GUEST_KEY);
      const value = stored === null ? null : genderSchema.parse(stored);
      setGuest(value);
      setAction((previous) => previous.owner === 'guest' ? { ...previous, error: null } : previous);
    } catch {
      setAction({ owner: 'guest', busy: false, error: 'Could not restore the device preference. Choose again or retry.' });
    } finally { setGuestLoaded(true); }
  }, []);
  useEffect(() => { void loadGuest(); }, [loadGuest]);
  const preferences = useQuery<UserPreferences>({
    queryKey: preferencesQueryKey(user?.id ?? ''),
    enabled: Boolean(user),
    retry: false,
  });
  const setGender = useCallback(async (gender: Gender | null) => {
    genderSchema.nullable().parse(gender);
    setAction({ owner, error: null, busy: true });
    try {
      if (user) {
        await queryClient.cancelQueries({ queryKey: preferencesQueryKey(user.id) });
        const payload = await apiRequest('v1/me/preferences', { method: 'PUT', body: JSON.stringify({ gender }) });
        queryClient.setQueryData(preferencesQueryKey(user.id), preferencesSchema.parse(payload));
      } else {
        if (gender === null) await AsyncStorage.removeItem(GUEST_KEY);
        else await AsyncStorage.setItem(GUEST_KEY, gender);
        setGuest(gender);
      }
      setAction({ owner, error: null, busy: false });
    } catch {
      setAction({ owner, busy: false, error: 'Your preference could not be saved. Please retry.' });
      throw new Error('Preference could not be saved');
    }
  }, [owner, user]);
  return <PreferencesContext.Provider value={{
    // Never apply a device/previous-account preference to a different account.
    gender: user ? preferences.data?.gender ?? null : guest,
    loading: user ? preferences.isPending : !guestLoaded,
    saving: action.owner === owner && action.busy,
    error: action.owner === owner && action.error ? action.error : user && preferences.isError ? 'Could not load your account preference. Please retry.' : null,
    isGuest: !user,
    setGender,
    retry: async () => { if (user) await preferences.refetch(); else await loadGuest(); },
  }}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences must be inside PreferencesProvider');
  return value;
}
