import type { CompanionMode } from '@nexora/shared';
import { useLocale } from '../../i18n/LocaleProvider';
import { Avatar } from './Avatar';
import { SparkIcon } from './Icons';

export function EmptyState({
  name,
  mode,
  onPick,
}: {
  name: string;
  mode: CompanionMode;
  onPick: (text: string) => void;
}) {
  const { t } = useLocale();
  const suggestions = [t('chat.suggestion1'), t('chat.suggestion2'), t('chat.suggestion3')];
  return (
    <div className="empty-state">
      <Avatar name={name} mode={mode} size={84} />
      <h2>{t('chat.emptyTitle', { name })}</h2>
      <p className="empty-state__desc">{t(`companionModeDesc.${mode}`)}</p>
      <div className="chips">
        {suggestions.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => onPick(s)} dir="auto">
            <SparkIcon /> {s}
          </button>
        ))}
      </div>
      <p className="empty-state__hint">{t('chat.emptySubtitle')}</p>
    </div>
  );
}
