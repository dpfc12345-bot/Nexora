import type { CompanionMode } from '@nexora/shared';
import type { ReactNode } from 'react';
import { useLocale } from '../../i18n/LocaleProvider';
import { Avatar } from './Avatar';
import { SettingsIcon } from './Icons';

export function ChatHeader({
  name,
  mode,
  typing,
  typingLabel,
  onOpenSettings,
  actions,
}: {
  name: string;
  mode: CompanionMode;
  typing: boolean;
  typingLabel: string;
  onOpenSettings: () => void;
  /** 설정 버튼 앞에 놓일 추가 버튼 (아바타/음성 토글) */
  actions?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <header className="chat-header">
      <div className="chat-header__who">
        <Avatar name={name} mode={mode} size={42} online />
        <div className="chat-header__text">
          <div className="chat-header__name">
            <span>{name}</span>
            <span className="ai-badge" title={t('chat.aiBadgeTitle')}>
              {t('chat.aiBadge')}
            </span>
          </div>
          <div className={`chat-header__status${typing ? ' is-typing' : ''}`} aria-live="polite">
            {typing ? typingLabel : `${t('chat.online')} · ${t(`companionMode.${mode}`)}`}
          </div>
        </div>
      </div>
      <div className="chat-header__actions">
        {actions}
        <button
          type="button"
          className="icon-button"
          onClick={onOpenSettings}
          aria-label={t('chat.openSettings')}
          title={t('chat.openSettings')}
        >
          <SettingsIcon />
        </button>
      </div>
    </header>
  );
}
