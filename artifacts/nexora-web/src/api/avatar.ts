import type { ApiErrorBody } from '@nexora/shared';
import { env } from '../config/env';
import { ApiError } from './qa-chat';

const BASE = `${env.VITE_API_BASE_URL.replace(/\/+$/, '')}/v1/qa/avatar`;

export interface UsageTotals {
  sessions: number;
  clips: number;
  cachedReplays: number;
  chars: number;
  seconds: number;
  estUsd: number;
}

export interface AvatarConfig {
  mode: 'mock' | 'live';
  provider: string;
  liveConfigured: boolean;
  isAdmin: boolean;
  sessionMaxSeconds: number;
  dailyMaxSeconds: number;
}

export interface UsageSummary {
  today: UsageTotals;
  activeSessions: number;
  limits: { sessionMaxSeconds: number; dailyMaxSeconds: number };
}

async function call<T>(path: string, init: RequestInit = {}, adminToken?: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(adminToken ? { 'x-qa-admin-token': adminToken } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      body?.error.code ?? `HTTP_${res.status}`,
      body?.error.message ?? res.statusText,
    );
  }
  return (await res.json()) as T;
}

export const avatarApi = {
  config: (adminToken?: string) => call<AvatarConfig>('/config', {}, adminToken),
  usage: () => call<UsageSummary>('/usage'),
  start: (mode: 'mock' | 'live', adminToken?: string) =>
    call<{ sessionId: string; maxSeconds: number; usage: UsageTotals }>(
      '/sessions',
      { method: 'POST', body: JSON.stringify({ mode }) },
      adminToken,
    ),
  speech: (
    sessionId: string,
    body: { messageId: string; lang: 'en' | 'ar'; chars: number; seconds: number; cached: boolean },
  ) =>
    call<{ usage: UsageTotals; remainingSeconds: number; limitReached: boolean }>(
      `/sessions/${sessionId}/speech`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  end: (sessionId: string) =>
    call<{ usage: UsageTotals }>(`/sessions/${sessionId}/end`, { method: 'POST' }),
  /** 페이지 종료 시 세션 정리 (응답을 기다리지 않음) */
  endOnUnload: (sessionId: string) => {
    try {
      navigator.sendBeacon?.(
        `${BASE}/sessions/${sessionId}/end`,
        new Blob([], { type: 'application/json' }),
      );
    } catch {
      // 무시
    }
  },
};
