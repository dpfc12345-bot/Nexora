import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES, isSupportedLocale } from '@nexora/i18n';
import { QA_CHAT_LIMITS, type QaChatMessage } from '@nexora/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, sendChat, streamChat } from './api/qa-chat';
import { useLocale } from './i18n/LocaleProvider';

interface UiMessage extends QaChatMessage {
  id: number;
  meta?: string;
  error?: boolean;
}

let nextId = 1;

export function App() {
  const { t, locale, setLocale } = useLocale();
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(true);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const patchMessage = (
    id: number,
    patch: Partial<UiMessage> | ((m: UiMessage) => Partial<UiMessage>),
  ) =>
    setMessages((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m,
      ),
    );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const userMsg: UiMessage = { id: nextId++, role: 'user', content: text };
    // 에러 메시지는 대화 이력에서 제외하고, 최근 메시지만 서버로 보낸다.
    const history = [...messages.filter((m) => !m.error && m.content), userMsg]
      .slice(-QA_CHAT_LIMITS.maxMessages)
      .map(({ role, content }) => ({ role, content }));
    const replyId = nextId++;
    setMessages((prev) => [...prev, userMsg, { id: replyId, role: 'assistant', content: '' }]);
    setInput('');
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (streaming) {
        for await (const event of streamChat(history, locale, controller.signal)) {
          if (event.type === 'delta')
            patchMessage(replyId, (m) => ({ content: m.content + event.text }));
          else if (event.type === 'done')
            patchMessage(replyId, {
              meta: t('qaChat.meta', { model: event.model, latency: event.latencyMs }),
            });
          else throw new ApiError(event.code, event.message);
        }
      } else {
        const res = await sendChat(history, locale, controller.signal);
        patchMessage(replyId, {
          content: res.reply,
          meta: t('qaChat.meta', { model: res.model, latency: res.latencyMs }),
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const detail = err instanceof ApiError ? `${err.code} — ${err.message}` : String(err);
      patchMessage(replyId, { content: `${t('qaChat.errorPrefix')}: ${detail}`, error: true });
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>
            {t('common.appName')} · {t('qaChat.title')}
          </h1>
          <p className="muted">{t('qaChat.subtitle')}</p>
        </div>
        <label className="lang">
          <span className="visually-hidden">{t('common.language')}</span>
          <select
            value={locale}
            onChange={(e) => isSupportedLocale(e.target.value) && setLocale(e.target.value)}
          >
            {SUPPORTED_LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NATIVE_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      </header>

      <main className="chat">
        {messages.length === 0 ? (
          <p className="empty muted">{t('qaChat.empty')}</p>
        ) : (
          <ol className="messages" ref={listRef}>
            {messages.map((m) => (
              <li key={m.id} className={`msg msg--${m.role}${m.error ? ' msg--error' : ''}`}>
                <span className="msg__who">
                  {m.role === 'user' ? t('qaChat.you') : t('qaChat.assistant')}
                </span>
                {/* dir="auto": 메시지 언어에 맞춰 개별적으로 방향을 결정 (영어/아랍어 혼용 대응) */}
                <p className="msg__text" dir="auto">
                  {m.content || (busy ? t('qaChat.thinking') : '')}
                </p>
                {m.meta && <span className="msg__meta">{m.meta}</span>}
              </li>
            ))}
          </ol>
        )}
      </main>

      <form className="composer" onSubmit={onSubmit}>
        <textarea
          dir="auto"
          value={input}
          maxLength={QA_CHAT_LIMITS.maxContentLength}
          placeholder={t('qaChat.placeholder')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={2}
        />
        <div className="composer__actions">
          <label className="toggle">
            <input
              type="checkbox"
              checked={streaming}
              onChange={(e) => setStreaming(e.target.checked)}
            />
            {t('qaChat.streaming')}
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() => setMessages([])}
            disabled={busy}
          >
            {t('qaChat.clear')}
          </button>
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()}>
              {t('qaChat.stop')}
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()}>
              {t('qaChat.send')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
