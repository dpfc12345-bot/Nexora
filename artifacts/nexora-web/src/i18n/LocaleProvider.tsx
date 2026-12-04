import {
  getDirection,
  isSupportedLocale,
  translate,
  type Locale,
  type TextDirection,
  type TranslationKey,
} from '@nexora/i18n';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { env } from '../config/env';

const STORAGE_KEY = 'nexora.admin.locale';

interface LocaleContextValue {
  locale: Locale;
  dir: TextDirection;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readStoredLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isSupportedLocale(stored)) return stored;
  } catch {
    // 저장소 접근 불가(사생활 보호 모드 등) → 기본값 사용
  }
  return env.VITE_DEFAULT_LOCALE;
}

/**
 * 언어 상태를 관리하고 <html lang dir>을 동기화한다.
 * 웹은 dir 속성만 바꾸면 즉시 RTL로 전환된다 (CSS는 논리 속성만 사용).
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);
  const dir = getDirection(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 무시
    }
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, dir, setLocale, t: (key, params) => translate(locale, key, params) }),
    [locale, dir, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used inside <LocaleProvider>');
  return ctx;
}
