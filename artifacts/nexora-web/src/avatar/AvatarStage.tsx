import { forwardRef } from 'react';
import type { UsageTotals } from '../api/avatar';
import { useLocale } from '../i18n/LocaleProvider';
import { PhotoAvatar, type Expression } from './PhotoAvatar';
import type { Portrait } from './portrait';

const mmss = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 아바타 무대: 큰 Nora 얼굴 + 상태 + 세션 사용량 */
export const AvatarStage = forwardRef<
  HTMLDivElement,
  {
    name: string;
    expression: Expression;
    speaking: boolean;
    typing: boolean;
    mode: 'mock' | 'live';
    usage: UsageTotals | null;
    maxSeconds: number;
    notice: string | null;
    portrait?: Portrait;
  }
>(function AvatarStage(
  { name, expression, speaking, typing, mode, usage, maxSeconds, notice, portrait },
  ref,
) {
  const { t } = useLocale();
  return (
    <section className="avatar-stage" aria-label={name}>
      <div className="avatar-stage__frame">
        <PhotoAvatar ref={ref} expression={expression} speaking={speaking} portrait={portrait} name={name} />
        <div className="avatar-stage__caption">
          <strong>{name}</strong>
          <span className={speaking || typing ? 'is-live' : ''}>
            {speaking ? t('avatar.speaking') : typing ? t('chat.typingFemale') : t('chat.online')}
          </span>
        </div>
      </div>
      <div className="usage-chip" aria-live="polite">
        <span className={`usage-chip__mode usage-chip__mode--${mode}`}>
          {mode === 'live' ? t('avatar.modeLive') : t('avatar.modeMock')}
        </span>
        <span>
          {t('avatar.session', { used: mmss(usage?.seconds ?? 0), max: mmss(maxSeconds) })}
        </span>
        <span>
          {t('avatar.clips', { n: usage?.clips ?? 0, cached: usage?.cachedReplays ?? 0 })}
        </span>
        <span>{t('avatar.estCost', { usd: (usage?.estUsd ?? 0).toFixed(2) })}</span>
      </div>
      {notice && <p className="avatar-stage__notice">{notice}</p>}
    </section>
  );
});
