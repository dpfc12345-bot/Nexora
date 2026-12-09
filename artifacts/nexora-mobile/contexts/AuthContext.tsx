import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  authUserResponseSchema,
  type AuthUser,
} from '@nexora/shared';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';

export const authQueryKey = ['/v1/auth/me'] as const;

export type AuthMode = 'login' | 'register';
export type AuthStatus =
  | 'loading'
  | 'signed-out'
  | 'signed-in'
  | 'error';

type AuthContextValue = {
  user: AuthUser | null;
  /** Only an explicit sign-in/register may adopt this session's guest chat. */
  handoffUserId: string | null;
  status: AuthStatus;
  busy: boolean;
  error: string | null;
  authenticate: (
    mode: AuthMode,
    credentials: { email: string; password: string },
  ) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  clearError: () => void;
  retrySession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function messageFor(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const sessionQuery = useQuery<AuthUser | null>({
    queryKey: authQueryKey,
    retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [handoffUserId, setHandoffUserId] = useState<string | null>(null);

  const authenticate = useCallback(
    async (
      mode: AuthMode,
      credentials: { email: string; password: string },
    ) => {
      setBusy(true);
      setActionError(null);
      try {
        await queryClient.cancelQueries({ queryKey: authQueryKey });
        const payload = await apiRequest(`v1/auth/${mode}`, {
          method: 'POST',
          body: JSON.stringify({
            email: credentials.email.trim(),
            password: credentials.password,
          }),
        });
        const user = authUserResponseSchema.parse(payload).user;
        setHandoffUserId(user.id);
        queryClient.removeQueries({ queryKey: ['/v1/discovery'] }); queryClient.removeQueries({ queryKey: ['/v1/me/swipes'] });
        queryClient.setQueryData(authQueryKey, user);
        return user;
      } catch (error) {
        const message = messageFor(error);
        setActionError(message);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      await apiRequest('v1/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setHandoffUserId(null);
      queryClient.setQueryData(authQueryKey, null);
      await queryClient.cancelQueries({ queryKey: ['people'] });
      queryClient.removeQueries({ queryKey: ['people'] });
      queryClient.removeQueries({ queryKey: ['/v1/me/preferences'] });
      queryClient.removeQueries({ queryKey: ['/v1/discovery'] }); queryClient.removeQueries({ queryKey: ['/v1/me/swipes'] });
    } catch (error) {
      const message = messageFor(error);
      setActionError(message);
      throw error;
    } finally {
      setBusy(false);
    }
  }, []);

  const retrySession = useCallback(async () => {
    await sessionQuery.refetch();
  }, [sessionQuery]);

  const status: AuthStatus = sessionQuery.isPending
    ? 'loading'
    : sessionQuery.isError
      ? 'error'
      : sessionQuery.data
        ? 'signed-in'
        : 'signed-out';

  const value = useMemo<AuthContextValue>(
    () => ({
      user: sessionQuery.data ?? null,
      handoffUserId,
      status,
      busy,
      error:
        actionError ??
        (sessionQuery.error instanceof ApiError
          ? sessionQuery.error.message
          : sessionQuery.error
            ? messageFor(sessionQuery.error)
            : null),
      authenticate,
      signOut,
      clearError: () => setActionError(null),
      retrySession,
    }),
    [
      actionError,
      authenticate,
      busy,
      handoffUserId,
      retrySession,
      sessionQuery.data,
      sessionQuery.error,
      sessionQuery.isError,
      sessionQuery.isPending,
      signOut,
      status,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
