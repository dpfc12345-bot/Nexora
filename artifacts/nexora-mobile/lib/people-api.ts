import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { PeopleCandidate, PeopleConnection, PeopleIntent, PeopleMe, PeopleMessage } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, queryClient } from './query-client';

function usePeopleActive() {
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  return focused && foreground;
}

export function usePeopleMe() {
  const { user } = useAuth();
  const active = usePeopleActive();
  return useQuery<PeopleMe>({
    queryKey: ['people', user?.id, 'me'],
    queryFn: ({ signal }) => apiRequest('v1/people/me', { signal }),
    enabled: !!user && active, staleTime: 0, refetchOnMount: 'always',
    retry: false,
  });
}

export function usePeopleRecommendations(intent: PeopleIntent, enabled: boolean) {
  const { user } = useAuth();
  const active = usePeopleActive();
  return useQuery<{ people: PeopleCandidate[] }>({
    queryKey: ['people', user?.id, 'recommendations', intent],
    queryFn: ({ signal }) => apiRequest(`v1/people/recommendations?intent=${intent}`, { signal }),
    enabled: !!user && enabled && active, retry: false, staleTime: 0,
  });
}

export function usePeopleConnections(enabled: boolean) {
  const { user } = useAuth();
  const active = usePeopleActive();
  return useQuery<{ connections: PeopleConnection[] }>({
    queryKey: ['people', user?.id, 'connections'],
    queryFn: ({ signal }) => apiRequest('v1/people/connections', { signal }),
    enabled: !!user && enabled && active, retry: false, staleTime: 0, refetchInterval: enabled && active ? 5000 : false,
  });
}

export function usePeopleMessages(connectionId: string | undefined, enabled = true) {
  const { user } = useAuth();
  const active = usePeopleActive();
  return useQuery<{ messages: PeopleMessage[]; hasMore: boolean; oldestSequence: number | null }>({
    queryKey: ['people', user?.id, 'messages', connectionId],
    queryFn: ({ signal }) => apiRequest(`v1/people/conversations/${encodeURIComponent(connectionId!)}/messages`, { signal }),
    enabled: !!user && !!connectionId && enabled && active, retry: false, staleTime: 0,
    refetchInterval: enabled && active ? 3000 : false,
  });
}

/** All mutations use the authenticated cookie. No user ID is accepted for the sender. */
export async function peopleAction<T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T> {
  const value = await apiRequest<T>(`v1/people/${path}`, {
    method,
    body: JSON.stringify(body ?? {}),
  });
  await queryClient.invalidateQueries({ queryKey: ['people'] });
  return value;
}
