import type { AiCharacter, SwipeAction } from '@nexora/shared';
import { useCallback, useEffect, useState } from 'react';
import { env } from '../config/env';

interface ApiErrorBody {
  error?: { message?: string };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(
    `${env.VITE_API_BASE_URL.replace(/\/+$/, '')}${path}`,
    {
      ...init,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new Error(body?.error?.message ?? 'Unable to load Discovery. Please try again.');
  }
  return (await response.json()) as T;
}

export interface DiscoveryController {
  characters: AiCharacter[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  getCharacter: (id: string) => Promise<AiCharacter>;
  swipe: (id: string, action: SwipeAction) => Promise<void>;
}

export function useDiscoveryData(enabled: boolean): DiscoveryController {
  const [characters, setCharacters] = useState<AiCharacter[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setCharacters([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const body = await request<{ characters: AiCharacter[] }>('/v1/discovery');
      setCharacters(body.characters);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Discovery.');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const getCharacter = useCallback(async (id: string) => {
    const body = await request<{ character: AiCharacter }>(
      `/v1/discovery/${encodeURIComponent(id)}`,
    );
    return body.character;
  }, []);

  const swipe = useCallback(async (id: string, action: SwipeAction) => {
    await request(`/v1/me/swipes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ action }),
    });
    setCharacters((current) => current.filter((character) => character.id !== id));
    setError(null);
  }, []);

  return { characters, loading, error, refresh, getCharacter, swipe };
}
