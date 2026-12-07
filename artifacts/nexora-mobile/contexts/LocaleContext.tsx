import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type AppLocale = 'en' | 'ar';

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
};

function defaultLocale(): AppLocale {
  return process.env.EXPO_PUBLIC_DEFAULT_LOCALE?.trim().toLowerCase() === 'ar'
    ? 'ar'
    : 'en';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<AppLocale>(defaultLocale);
  const value = useMemo(
    () => ({
      locale,
      isRTL: locale === 'ar',
      fonts: fontSets[locale],
      setLocale,
    }),
    [locale],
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
