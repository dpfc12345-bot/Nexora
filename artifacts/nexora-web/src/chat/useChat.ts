import {
  QA_CHAT_LIMITS,
  type CompanionMode,
  type QaChatMessage,
  type QaChatTurnMeta,
} from '@nexora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, sendChat, type ChatSettings } from '../api/qa-chat';
import { loadJson, removeKey, saveJson } from './storage';

export interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  ts: number;
  /** 사용자 메시지 전송 실패 */
  failed?: boolean;
  meta?: QaChatTurnMeta;
  latencyMs?: number;
}

const storageKey = (mode: CompanionMode) => `nexora.chat.v1.${mode}`;
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * 대화 상태 관리: 전송, 실패/재시도, 모드별 대화 보관.
 * 서버에는 실패하지 않은 메시지 중 최근 N개만 보낸다.
 */
export function useChat(settings: ChatSettings & { mode: CompanionMode }) {
  const [messages, setMessages] = useState<UiMessage[]>(() =>
    loadJson<UiMessage[]>(storageKey(settings.mode), []),
  );
  const [pending, setPending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const modeRef = useRef(settings.mode);

  // 모드가 바뀌면 그 모드의 대화를 불러온다
  useEffect(() => {
    if (modeRef.current === settings.mode) return;
    modeRef.current = settings.mode;
    abortRef.current?.abort();
    setPending(false);
    setMessages(loadJson<UiMessage[]>(storageKey(settings.mode), []));
  }, [settings.mode]);

  useEffect(() => {
    saveJson(storageKey(settings.mode), messages.slice(-200));
  }, [messages, settings.mode]);

  const request = useCallback(
    async (history: UiMessage[], userMsgId: string) => {
      const payload: QaChatMessage[] = history
        .filter((m) => !m.failed && m.content.trim())
        .slice(-QA_CHAT_LIMITS.maxMessages)
        .map(({ role, content }) => ({ role, content }));

      const controller = new AbortController();
      abortRef.current = controller;
      setPending(true);
      try {
        const res = await sendChat(payload, settings, controller.signal);
        setMessages((prev) => [
          ...prev.map((m) => (m.id === userMsgId ? { ...m, failed: false } : m)),
          {
            id: newId(),
            role: 'assistant',
            content: res.reply,
            ts: Date.now(),
            meta: res.meta,
            latencyMs: res.latencyMs,
          },
        ]);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiError)) console.error(err);
        setMessages((prev) => prev.map((m) => (m.id === userMsgId ? { ...m, failed: true } : m)));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setPending(false);
        }
      }
    },
    [settings],
  );

  const send = useCallback(
    (text: string) => {
      const content = text.trim().slice(0, QA_CHAT_LIMITS.maxContentLength);
      if (!content || pending) return;
      const userMsg: UiMessage = { id: newId(), role: 'user', content, ts: Date.now() };
      const next = [...messages, userMsg];
      setMessages(next);
      void request(next, userMsg.id);
    },
    [messages, pending, request],
  );

  /** 실패한 메시지 재전송: 그 메시지까지의 대화로 다시 요청 */
  const retry = useCallback(
    (id: string) => {
      if (pending) return;
      const idx = messages.findIndex((m) => m.id === id);
      if (idx === -1) return;
      const history = messages
        .slice(0, idx + 1)
        .map((m) => (m.id === id ? { ...m, failed: false } : m));
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, failed: false } : m)));
      void request(history, id);
    },
    [messages, pending, request],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPending(false);
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setPending(false);
    setMessages([]);
    removeKey(storageKey(settings.mode));
  }, [settings.mode]);

  return { messages, pending, send, retry, stop, reset };
}
