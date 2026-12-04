import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES, isSupportedLocale } from '@nexora/i18n';
import {
  COMPANION_GENDERS,
  COMPANION_MODES,
  USER_GENDERS,
  type CompanionMode,
} from '@nexora/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocale } from '../../i18n/LocaleProvider';
import { Avatar } from './Avatar';
import { CloseIcon } from './Icons';

export type CompanionGender = (typeof COMPANION_GENDERS)[number];
export type UserGender = (typeof USER_GENDERS)[number];

export interface Preferences {
  mode: CompanionMode;
  companionGender: CompanionGender;
  userGender: UserGender;
  showTurnDetails: boolean;
  /** 아바타 표시 */
  avatarOn: boolean;
  /** 음성 모드: 새 답변 자동 읽기 */
  voiceOn: boolean;
  /** 관리자: 실제 유료 Avatar API 사용 요청 */
  useLive: boolean;
}

/** 설정 시트: 모바일은 아래에서 올라오는 시트, 데스크톱은 옆 패널 (네이티브 <dialog>) */
export function SettingsSheet({
  open,
  onClose,
  prefs,
  onChange,
  companionName,
  onNewChat,
  qaExtra,
}: {
  open: boolean;
  onClose: () => void;
  prefs: Preferences;
  onChange: (next: Partial<Preferences>) => void;
  companionName: string;
  onNewChat: () => void;
  /** QA tools에 추가로 표시할 내용 (사용량, 관리자 설정) */
  qaExtra?: ReactNode;
}) {
  const { t, locale, setLocale } = useLocale();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(e) => {
        // 바깥(backdrop) 클릭 시 닫기
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sheet__inner">
        <div className="sheet__header">
          <h2 id="settings-title">{t('settingsPanel.title')}</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label={t('settingsPanel.close')}
          >
            <CloseIcon />
          </button>
        </div>

        <section className="sheet__section">
          <h3>{t('settingsPanel.relationship')}</h3>
          <div
            className="mode-cards"
            role="radiogroup"
            aria-label={t('settingsPanel.relationship')}
          >
            {COMPANION_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={prefs.mode === m}
                className={`mode-card${prefs.mode === m ? ' is-selected' : ''}`}
                onClick={() => onChange({ mode: m })}
              >
                <Avatar name={companionName} mode={m} size={34} />
                <span className="mode-card__text">
                  <strong>{t(`companionMode.${m}`)}</strong>
                  <span>{t(`companionModeDesc.${m}`)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="sheet__section sheet__grid">
          <label>
            <span>{t('settingsPanel.companion')}</span>
            <select
              value={prefs.companionGender}
              onChange={(e) => onChange({ companionGender: e.target.value as CompanionGender })}
            >
              {COMPANION_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {t(`gender.${g}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('settingsPanel.you')}</span>
            <select
              value={prefs.userGender}
              onChange={(e) => onChange({ userGender: e.target.value as UserGender })}
            >
              {USER_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {t(`gender.${g}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t('settingsPanel.language')}</span>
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
        </section>

        <section className="sheet__section">
          <button
            type="button"
            className="danger-button"
            onClick={() => {
              if (window.confirm(t('settingsPanel.newChatConfirm'))) {
                onNewChat();
                onClose();
              }
            }}
          >
            {t('settingsPanel.newChat')}
          </button>
        </section>

        <details className="sheet__section qa-tools">
          <summary>{t('settingsPanel.qaTools')}</summary>
          <label className="switch">
            <input
              type="checkbox"
              checked={prefs.showTurnDetails}
              onChange={(e) => onChange({ showTurnDetails: e.target.checked })}
            />
            <span>{t('settingsPanel.showTurnDetails')}</span>
          </label>
          {qaExtra}
        </details>
      </div>
    </dialog>
  );
}
