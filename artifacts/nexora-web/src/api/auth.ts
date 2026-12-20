import type { AuthUser } from '@nexora/shared';
import { useCallback, useEffect, useState } from 'react';
import { env } from '../config/env';

type AuthMode = 'login' | 'register';

interface AuthErrorBody {
  error?: { code?: string; message?: string };
}

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as AuthErrorBody | null;
  return body?.error?.message ?? 'Something went wrong. Please try again.';
}

async function authRequest(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${env.VITE_API_BASE_URL.replace(/\/+$/, '')}/v1/auth${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
}

export interface AuthSessionController {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  authenticate: (
    mode: AuthMode,
    credentials: { email: string; password: string },
  ) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

/** Browser-side auth state; the session token stays in the API's HttpOnly cookie. */
export function useAuthSession(): AuthSessionController {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await authRequest('/me', { method: 'GET' });
      if (response.status === 401) {
        setUser(null);
        setError(null);
        return;
      }
      if (!response.ok) throw new Error(await readError(response));
      const body = (await response.json()) as { user: AuthUser };
      setUser(body.user);
      setError(null);
    } catch (cause) {
      setUser(null);
      setError(cause instanceof Error ? cause.message : 'Unable to check your session.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const authenticate = useCallback(
    async (mode: AuthMode, credentials: { email: string; password: string }) => {
      setError(null);
      const response = await authRequest(`/${mode}`, {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (!response.ok) {
        const message = await readError(response);
        setError(message);
        throw new Error(message);
      }
      const body = (await response.json()) as { user: AuthUser };
      setUser(body.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    setError(null);
    const response = await authRequest('/logout', { method: 'POST', body: '{}' });
    if (!response.ok) {
      const message = await readError(response);
      setError(message);
      throw new Error(message);
    }
    setUser(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { user, loading, error, authenticate, logout, clearError };
}
