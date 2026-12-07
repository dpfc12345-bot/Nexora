import { QueryClient, type QueryFunctionContext } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { getQueryPath } from './query-path';
import {
  aiCharacterSchema,
  authUserResponseSchema,
  discoveryResponseSchema,
  guestTrialSchema,
  preferencesSchema,
} from '@nexora/shared';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getApiUrl(): URL {
  const configuredBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  const previewDomain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  // Browser previews must keep credentials same-origin. Metro proxies /api
  // exclusively to the loopback mock server; no cross-site cookie/CORS bypass.
  // On a native device there is no browser origin, so use the preview web host.
  const value = previewDomain
    ? Platform.OS === 'web' && typeof window !== 'undefined'
      ? `${window.location.origin}/api/`
      : `https://${previewDomain.replace(/^https?:\/\//, '')}/api/`
    : configuredBase || '';

  if (!value) {
    throw new ApiError(
      'The API URL is not configured. Set EXPO_PUBLIC_API_BASE_URL for this environment.',
      0,
      'API_NOT_CONFIGURED',
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ApiError(
      'The API URL must be an absolute HTTP or HTTPS URL.',
      0,
      'INVALID_API_URL',
    );
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ApiError(
      'The API URL must use HTTP or HTTPS.',
      0,
      'INVALID_API_URL',
    );
  }

  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

export async function apiRequest<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const baseUrl = getApiUrl();
  const url = new URL(path.replace(/^\/+/, ''), baseUrl);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });
  const text = await response.text();
  let payload: unknown;

  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError('The server returned an invalid response.', response.status);
    }
  }

  if (!response.ok) {
    const error = readApiError(payload);
    throw new ApiError(
      error.message ?? `Request failed with status ${response.status}.`,
      response.status,
      error.code,
    );
  }

  return payload as T;
}

function readApiError(payload: unknown): { message?: string; code?: string } {
  if (!payload || typeof payload !== 'object' || !('error' in payload)) return {};
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== 'object') return {};
  const record = error as Record<string, unknown>;
  return {
    message: typeof record.message === 'string' ? record.message : undefined,
    code: typeof record.code === 'string' ? record.code : undefined,
  };
}

async function apiQueryFn({
  queryKey,
  signal,
}: QueryFunctionContext<readonly unknown[]>): Promise<unknown> {
  const [resource, id] = queryKey;
  if (typeof resource !== 'string') {
    throw new ApiError('This query has no API route.', 0, 'INVALID_QUERY');
  }

  const path = getQueryPath(resource, id);

  try {
    const payload = await apiRequest(path, { signal });
    if (path === '/v1/auth/me') {
      return authUserResponseSchema.parse(payload).user;
    }
    if (path === '/v1/guest/session') return guestTrialSchema.parse(payload);
    if (path === '/v1/me/preferences') return preferencesSchema.parse(payload);
    if (path === '/v1/discovery' || path === '/v1/guest/characters') {
      return discoveryResponseSchema.parse(payload).characters;
    }
    if (path.startsWith('/v1/discovery/') || path.startsWith('/v1/guest/characters/')) {
      if (!payload || typeof payload !== 'object' || !('character' in payload)) {
        throw new ApiError('The profile response was incomplete.', 502);
      }
      return aiCharacterSchema.parse(
        (payload as { character: unknown }).character,
      );
    }
    return payload;
  } catch (error) {
    if (
      path === '/v1/auth/me' &&
      error instanceof ApiError &&
      error.status === 401
    ) {
      return null;
    }
    throw error;
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: apiQueryFn,
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status === 401) &&
        failureCount < 1,
      staleTime: 30_000,
    },
  },
});
