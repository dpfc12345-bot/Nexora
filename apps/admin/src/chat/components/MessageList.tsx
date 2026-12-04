import type { CompanionMode } from '@nexora/shared';
import { Fragment, useEffect, useRef } from 'react';
import { useLocale } from '../../i18n/LocaleProvider';
import type { UiMessage } from '../useChat';
import { Avatar } from './Avatar';
import { RetryIcon, SpeakerIcon, StopIcon } from './Icons';

const GROUP_GAP_MS = 5 * 60 * 1000;

/** 같은 사람이 5분 안에 연달아 보낸 메시지를 한 묶음으로 */
function groupMessages(messages: UiMessage[]): UiMessage[][] {
  const groups: UiMessage[][] = [];
  for (const m of messages) {
    const last = groups.at(-1);
    const prev = last?.at(-1);
    if (last && prev && prev.role === m.role && m.ts - prev.ts < GROUP_GAP_MS) last.push(m);
    else groups.push([m]);
  }
  return groups;
}

/** AI 답변의 빈 줄 단락은 메신저처럼 말풍선을 나눠 보여준다 */
const splitParagraphs = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

export function MessageList({
  messages,
  pending,
  companionName,
  mode,
  showTurnDetails,
  onRetry,
  onPlay,
  speakingId,
}: {
  messages: UiMessage[];
  pending: boolean;
  companionName: string;
  mode: CompanionMode;
  showTurnDetails: boolean;
  onRetry: (id: string) => void;
  /** 음성 재생 (아바타/음성 모드가 켜져 있을 때만 전달) */
  onPlay?: (message: UiMessage) => void;
  speakingId?: string | null;
}) {
  const { t, locale } = useLocale();
  const endRef = useRef<HTMLDivElement>(null);
  const time = new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en', {
    hour: 'numeric',
    minute: '2-digit',
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, pending]);

  return (
    <div className="message-list" role="log" aria-live="polite" aria-relevant="additions">
      {groupMessages(messages).map((group) => {
        const role = group[0]!.role;
        const last = group.at(-1)!;
        return (
          <div key={group[0]!.id} className={`msg-group msg-group--${role}`}>
            {role === 'assistant' && (
              <div className="msg-group__avatar">
                <Avatar name={companionName} mode={mode} size={30} />
              </div>
            )}
            <div className="msg-group__bubbles">
              {group.map((m) => (
                <Fragment key={m.id}>
                  {(role === 'assistant' ? splitParagraphs(m.content) : [m.content]).map(
                    (part, i) => (
                      <p
                        key={i}
                        className={`bubble bubble--${role}${m.failed ? ' bubble--failed' : ''}`}
                        dir="auto"
                      >
                        {part}
                      </p>
                    ),
                  )}
                  {role === 'assistant' && onPlay && (
                    <button
                      type="button"
                      className={`play-button${speakingId === m.id ? ' is-playing' : ''}`}
                      onClick={() => onPlay(m)}
                      aria-label={speakingId === m.id ? t('avatar.stopVoice') : t('avatar.play')}
                      title={speakingId === m.id ? t('avatar.stopVoice') : t('avatar.play')}
                    >
                      {speakingId === m.id ? <StopIcon size={12} /> : <SpeakerIcon size={14} />}
                    </button>
                  )}
                  {m.failed && (
                    <button type="button" className="retry" onClick={() => onRetry(m.id)}>
                      <RetryIcon /> {t('chat.failed')} · {t('chat.retry')}
                    </button>
                  )}
                  {showTurnDetails && m.meta && (
                    <div className="turn-details" dir="ltr">
                      {/* QA용 기술 정보: 언어와 무관하게 영어 고정 (RTL에서 순서 섞임 방지) */}
                      {`intent ${m.meta.intent} · ${m.meta.acts.join('+')} · ${m.latencyMs ?? 0} ms`}
                      {m.meta.repair !== 'none' &&
                        ` · critic ${m.meta.repair}: ${m.meta.violations.join(', ') || '-'}`}
                    </div>
                  )}
                </Fragment>
              ))}
              <time className="msg-group__time" dateTime={new Date(last.ts).toISOString()}>
                {time.format(last.ts)}
              </time>
            </div>
          </div>
        );
      })}

      {pending && (
        <div className="msg-group msg-group--assistant">
          <div className="msg-group__avatar">
            <Avatar name={companionName} mode={mode} size={30} />
          </div>
          <div className="bubble bubble--assistant typing-bubble" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
