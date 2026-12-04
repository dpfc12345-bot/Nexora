import { QA_CHAT_LIMITS } from '@nexora/shared';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useLocale } from '../../i18n/LocaleProvider';
import { SendIcon, StopIcon } from './Icons';

const MAX_HEIGHT = 140;

export function Composer({
  companionName,
  pending,
  onSend,
  onStop,
}: {
  companionName: string;
  pending: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const { t } = useLocale();
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  // 입력 내용에 맞춰 높이 자동 조절
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.blockSize = 'auto';
    el.style.blockSize = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (pending || !text.trim()) return;
    onSend(text);
    setText('');
    ref.current?.focus();
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        ref={ref}
        dir="auto"
        rows={1}
        value={text}
        maxLength={QA_CHAT_LIMITS.maxContentLength}
        placeholder={t('chat.placeholder', { name: companionName })}
        aria-label={t('chat.placeholder', { name: companionName })}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter 전송, Shift+Enter 줄바꿈, 한글/아랍어 IME 조합 중에는 전송하지 않음
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {pending ? (
        <button
          type="button"
          className="send-button send-button--stop"
          onClick={onStop}
          aria-label={t('chat.stop')}
          title={t('chat.stop')}
        >
          <StopIcon />
        </button>
      ) : (
        <button
          type="submit"
          className="send-button"
          disabled={!text.trim()}
          aria-label={t('chat.send')}
          title={t('chat.send')}
        >
          <SendIcon className="flip-rtl" />
        </button>
      )}
    </form>
  );
}
