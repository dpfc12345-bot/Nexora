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
import {
  QA_CHAT_LIMITS,
  type AiCharacter,
  type CompanionMode,
  type QaChatMessage,
  type QaChatRequest,
  type QaChatResponse,
} from '@nexora/shared';
import { apiRequest } from '@/lib/query-client';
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
};

type ChatContextValue = {
  threads: ChatThread[];
  getThread: (characterId: string) => ChatThread | undefined;
  ensureThread: (character: ChatCharacterSnapshot) => void;
  send: (characterId: string, text: string) => void;
  retry: (characterId: string) => void;
  cancel: (characterId: string) => void;
};

const ChatContext = createContext<ChatContextValue | null>(null);
const CHAT_MODE: CompanionMode = 'caring';
let seq = 0;
const newId = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { locale } = useLocale();
  const userId = user?.id ?? null;
  // Memory only: keyed by user id, then character id. Never persisted.
  const [store, setStore] = useState<{ owner: string | null; threads: Record<string, ChatThread> }>({ owner: null, threads: {} });
  const controllers = useRef<Record<string, AbortController>>({});
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    // Logout or account switch: drop everything and abort in-flight requests.
    Object.values(controllers.current).forEach((c) => c.abort());
    controllers.current = {};
    setStore({ owner: userId, threads: {} });
  }, [userId]);

  const patch = useCallback((owner: string, characterId: string, fn: (t: ChatThread) => ChatThread) => {
    setStore((prev) => {
      if (prev.owner !== owner) return prev;
      const current = prev.threads[characterId];
      if (!current) return prev;
      return { owner, threads: { ...prev.threads, [characterId]: fn(current) } };
    });
  }, []);

  const request = useCallback(async (owner: string, characterId: string, turns: ChatTurn[]) => {
    controllers.current[characterId]?.abort();
    const controller = new AbortController();
    controllers.current[characterId] = controller;
    const ar = localeRef.current === 'ar';
    const body: QaChatRequest = {
      messages: turns.slice(-QA_CHAT_LIMITS.maxMessages).map(({ role, content }) => ({ role, content })),
      stream: false,
      locale: localeRef.current,
      mode: CHAT_MODE,
      arabicDialect: 'white',
    };
    try {
      const res = await apiRequest<QaChatResponse>('v1/qa/chat', { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      if (controller.signal.aborted) return;
      const reply = typeof res?.reply === 'string' ? res.reply.trim() : '';
      if (!reply) throw new Error(ar ? 'وصل رد فارغ من خدمة المعاينة.' : 'The preview service returned an empty reply.');
      patch(owner, characterId, (t) => ({ ...t, status: 'idle', error: null, updatedAt: Date.now(), turns: [...t.turns, { id: newId(), role: 'assistant', content: reply, createdAt: Date.now() }] }));
    } catch (err) {
      if (controller.signal.aborted) return;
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
    if (!userId) return;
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
    patch(userId, characterId, (t) => ({ ...t, turns, status: 'pending', error: null, updatedAt: Date.now() }));
    void request(userId, characterId, turns);
  }, [patch, request, userId]);

  const retry = useCallback((characterId: string) => {
    const thread = storeRef.current.threads[characterId];
    if (!userId || storeRef.current.owner !== userId || !thread || thread.status === 'pending' || controllers.current[characterId]) return;
    if (thread.turns[thread.turns.length - 1]?.role !== 'user') return;
    patch(userId, characterId, (t) => ({ ...t, status: 'pending', error: null }));
    void request(userId, characterId, thread.turns);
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
    };
  }, [store, userId, ensureThread, send, retry, cancel]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside ChatProvider.');
  return value;
}
