import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const LOCALE_KEY = 'justu.locale.v1';

/** 웹 <html lang>: 브라우저가 한자(CJK)를 그 언어의 글꼴로 그리게 한다 (안 하면 중국어가 한국어/일본어 글꼴과 섞여 보인다). */
const HTML_LANG: Record<AppLocale, string> = { en: 'en', ko: 'ko', ja: 'ja', zh: 'zh-CN', ar: 'ar' };

export type AppLocale = 'en' | 'ar' | 'ko' | 'ja' | 'zh';
export const APP_LOCALES: AppLocale[] = ['en', 'ko', 'ja', 'zh', 'ar'];

/** 화면 문구 고르기: pick(locale, { en, ar, ko, ja, zh }) */
export function pick<T>(locale: AppLocale, copies: Record<AppLocale, T>): T {
  return copies[locale];
}

type FontSet = {
  regular: string | undefined;
  medium: string | undefined;
  semibold: string | undefined;
  bold: string | undefined;
};

type LocaleContextValue = {
  locale: AppLocale;
  isRTL: boolean;
  fonts: FontSet;
  setLocale: (locale: AppLocale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

// Let iOS and Android use their native system font fallback for Korean and
// Arabic rather than bundling multi-megabyte copies of those system fonts.
const fontSets: Record<AppLocale, FontSet> = {
  en: {
    regular: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
  },
  ar: {
    regular: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
  },
  ko: {
    regular: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
  },
  ja: {
    regular: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
  },
  zh: {
    regular: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
  },
};

function defaultLocale(): AppLocale {
  const v = process.env.EXPO_PUBLIC_DEFAULT_LOCALE?.trim().toLowerCase();
  return v === 'ar' || v === 'ko' || v === 'ja' || v === 'zh' ? v : 'en';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(defaultLocale);
  // 고른 언어는 이 기기에 저장해 새로고침/재시작 후에도 유지한다.
  useEffect(() => {
    AsyncStorage.getItem(LOCALE_KEY)
      .then((v) => { if (v && (APP_LOCALES as string[]).includes(v)) setLocaleState(v as AppLocale); })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.lang = HTML_LANG[locale];
  }, [locale]);
  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    AsyncStorage.setItem(LOCALE_KEY, next).catch(() => {});
  }, []);
  const value = useMemo(
    () => ({
      locale,
      isRTL: locale === 'ar',
      fonts: fontSets[locale],
      setLocale,
    }),
    [locale, setLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider.');
  return value;
}
