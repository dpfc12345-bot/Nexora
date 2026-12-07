import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  QA_CHAT_LIMITS,
  GUEST_TRIAL_LIMIT,
  guestChatResponseSchema,
  type GuestTrial,
  type AiCharacter,
  type CompanionMode,
  type QaChatMessage,
  type QaChatRequest,
  type QaChatResponse,
} from '@nexora/shared';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';

export type ChatTurn = QaChatMessage & { id: string; createdAt: number };
export type ChatStatus = 'idle' | 'pending' | 'error' | 'cancelled';
export type ChatCharacterSnapshot = Pick<AiCharacter, 'id' | 'name' | 'portrait' | 'occupation' | 'age'>;

export type ChatThread = {
  character: ChatCharacterSnapshot;
  turns: ChatTurn[];
  status: ChatStatus;
  error: string | null;
  updatedAt: number;
  guestRequestId?: string;
  requestLocale?: 'en' | 'ar';
};

type ChatContextValue = {
  threads: ChatThread[];
  getThread: (characterId: string) => ChatThread | undefined;
  ensureThread: (character: ChatCharacterSnapshot) => void;
  send: (characterId: string, text: string) => void;
  retry: (characterId: string) => void;
  cancel: (characterId: string) => void;
  isGuest: boolean;
  guestTrial: GuestTrial | null;
  guestTrialLoading: boolean;
  guestTrialError: string | null;
  trialExhausted: boolean;
  refreshGuestTrial: () => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);
const CHAT_MODE: CompanionMode = 'caring';
export const guestTrialQueryKey = ['/v1/guest/session'] as const;
let seq = 0;
const newId = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, status: authStatus, handoffUserId } = useAuth();
  const { locale } = useLocale();
  const userId = user?.id ?? 'guest';
  const isGuest = !user;
  const trialQuery = useQuery<GuestTrial>({
    queryKey: guestTrialQueryKey,
    enabled: isGuest && authStatus !== 'loading',
    retry: false,
    refetchOnMount: 'always',
  });
  // Memory only: keyed by user id, then character id. Never persisted.
  const [store, setStore] = useState<{ owner: string; threads: Record<string, ChatThread> }>({ owner: 'guest', threads: {} });
  const controllers = useRef<Record<string, AbortController>>({});
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    // Explicit guest sign-in adopts only this session's chats. Logout and
    // account changes clear them; late responses cannot cross owners.
    Object.values(controllers.current).forEach((c) => c.abort());
    controllers.current = {};
    setStore((prev) => {
      if (prev.owner === userId) return prev;
      if (prev.owner === 'guest' && userId !== 'guest' && handoffUserId === userId) {
        return { owner: userId, threads: Object.fromEntries(Object.entries(prev.threads).map(([id, thread]) => [
          id, { ...thread, status: thread.status === 'pending' ? 'cancelled' as const : thread.status },
        ])) };
      }
      return { owner: userId, threads: {} };
    });
  }, [userId, handoffUserId]);

  const patch = useCallback((owner: string, characterId: string, fn: (t: ChatThread) => ChatThread) => {
    setStore((prev) => {
      if (prev.owner !== owner) return prev;
      const current = prev.threads[characterId];
      if (!current) return prev;
      return { owner, threads: { ...prev.threads, [characterId]: fn(current) } };
    });
  }, []);

  const request = useCallback(async (owner: string, characterId: string, turns: ChatTurn[], requestId?: string, requestLocale?: 'en' | 'ar') => {
    controllers.current[characterId]?.abort();
    const controller = new AbortController();
    controllers.current[characterId] = controller;
    const requestedLocale = requestLocale ?? localeRef.current;
    const ar = requestedLocale === 'ar';
    const body: QaChatRequest = {
      messages: turns.slice(-QA_CHAT_LIMITS.maxMessages).map(({ role, content }) => ({ role, content })),
      stream: false,
      locale: requestedLocale,
      mode: CHAT_MODE,
      arabicDialect: 'white',
    };
    try {
      let res: Pick<QaChatResponse, 'reply'>;
      if (owner === 'guest') {
        await queryClient.fetchQuery<GuestTrial>({ queryKey: guestTrialQueryKey, staleTime: 0 });
        if (controller.signal.aborted) return;
        const payload = await apiRequest('v1/guest/chat', {
          method: 'POST',
          body: JSON.stringify({ characterId, requestId, messages: body.messages, locale: body.locale }),
          signal: controller.signal,
        });
        const parsed = guestChatResponseSchema.parse(payload);
        await queryClient.cancelQueries({ queryKey: guestTrialQueryKey });
        queryClient.setQueryData(guestTrialQueryKey, parsed.trial);
        res = parsed;
      } else {
        res = await apiRequest<QaChatResponse>('v1/qa/chat', { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      }
      if (controller.signal.aborted) return;
      const reply = typeof res?.reply === 'string' ? res.reply.trim() : '';
      if (!reply) throw new Error(ar ? 'وصل رد فارغ من خدمة المعاينة.' : 'The preview service returned an empty reply.');
      patch(owner, characterId, (t) => ({ ...t, status: 'idle', error: null, updatedAt: Date.now(), turns: [...t.turns, { id: newId(), role: 'assistant', content: reply, createdAt: Date.now() }] }));
    } catch (err) {
      if (controller.signal.aborted) return;
      if (owner === 'guest' && err instanceof ApiError && err.code === 'TRIAL_LIMIT_REACHED') {
        queryClient.setQueryData<GuestTrial>(guestTrialQueryKey, (previous) => previous ? {
          ...previous, used: GUEST_TRIAL_LIMIT, remaining: 0,
        } : previous);
      }
      const raw = err instanceof Error ? err.message : '';
      const message = ar
        ? `لم يصل الرد. ${raw || 'تحقق من الاتصال وحاول مرة أخرى.'}`
        : `Reply didn't arrive. ${raw || 'Check your connection and try again.'}`;
      patch(owner, characterId, (t) => ({ ...t, status: 'error', error: message }));
    } finally {
      if (controllers.current[characterId] === controller) delete controllers.current[characterId];
    }
  }, [patch]);

  const ensureThread = useCallback((character: ChatCharacterSnapshot) => {
    setStore((prev) => {
      if (prev.owner !== userId) return prev;
      const existing = prev.threads[character.id];
      const snapshot = { id: character.id, name: character.name, portrait: character.portrait, occupation: character.occupation, age: character.age };
      if (existing) {
        if (existing.character.name === snapshot.name && existing.character.portrait === snapshot.portrait) return prev;
        return { owner: userId, threads: { ...prev.threads, [character.id]: { ...existing, character: snapshot } } };
      }
      return { owner: userId, threads: { ...prev.threads, [character.id]: { character: snapshot, turns: [], status: 'idle', error: null, updatedAt: Date.now() } } };
    });
  }, [userId]);

  const send = useCallback((characterId: string, text: string) => {
    const content = text.trim().slice(0, QA_CHAT_LIMITS.maxContentLength);
    const thread = storeRef.current.threads[characterId];
    if (!userId || storeRef.current.owner !== userId || !content || !thread || thread.status === 'pending' || controllers.current[characterId]) return;
    const turns = [...thread.turns, { id: newId(), role: 'user' as const, content, createdAt: Date.now() }];
    const requestId = `trial_${newId()}_${Math.random().toString(36).slice(2, 10)}`;
    const requestLocale = localeRef.current;
    patch(userId, characterId, (t) => ({ ...t, turns, guestRequestId: requestId, requestLocale, status: 'pending', error: null, updatedAt: Date.now() }));
    void request(userId, characterId, turns, requestId, requestLocale);
  }, [patch, request, userId]);

  const retry = useCallback((characterId: string) => {
    const thread = storeRef.current.threads[characterId];
    if (!userId || storeRef.current.owner !== userId || !thread || thread.status === 'pending' || controllers.current[characterId]) return;
    if (thread.turns[thread.turns.length - 1]?.role !== 'user') return;
    patch(userId, characterId, (t) => ({ ...t, status: 'pending', error: null }));
    void request(userId, characterId, thread.turns, thread.guestRequestId, thread.requestLocale);
  }, [patch, request, userId]);

  const cancel = useCallback((characterId: string) => {
    controllers.current[characterId]?.abort();
    delete controllers.current[characterId];
    if (userId) patch(userId, characterId, (t) => (t.status === 'pending' ? { ...t, status: 'cancelled', error: null } : t));
  }, [patch, userId]);

  const value = useMemo<ChatContextValue>(() => {
    const visible = store.owner === userId ? store.threads : {};
    return {
      threads: Object.values(visible).filter((t) => t.turns.length > 0).sort((a, b) => b.updatedAt - a.updatedAt),
      getThread: (id) => visible[id],
      ensureThread, send, retry, cancel,
      isGuest,
      guestTrial: trialQuery.data ?? null,
      guestTrialLoading: trialQuery.isPending,
      guestTrialError: trialQuery.error instanceof Error ? trialQuery.error.message : null,
      trialExhausted: isGuest && trialQuery.data?.remaining === 0,
      refreshGuestTrial: async () => { await trialQuery.refetch(); },
    };
  }, [store, userId, ensureThread, send, retry, cancel, isGuest, trialQuery.data, trialQuery.isPending, trialQuery.error, trialQuery.refetch]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside ChatProvider.');
  return value;
}
