import { ar } from './locales/ar';
import { en } from './locales/en';
import type { TranslationShape } from './types';

export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export type TextDirection = 'ltr' | 'rtl';
const RTL_LOCALES: ReadonlySet<Locale> = new Set<Locale>(['ar']);

/** 언어 선택 UI에 표시할 각 언어의 자국어 이름 */
export const LOCALE_NATIVE_NAMES: Record<Locale, string> = { en: 'English', ar: 'العربية' };

export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function isRTL(locale: Locale): boolean {
  return RTL_LOCALES.has(locale);
}

export function getDirection(locale: Locale): TextDirection {
  return isRTL(locale) ? 'rtl' : 'ltr';
}

/** "ar-SA", "en_US" 같은 기기 로케일을 지원 로케일로 정규화한다. */
export function resolveLocale(tag: string | null | undefined): Locale {
  const base = tag?.toLowerCase().split(/[-_]/)[0];
  return isSupportedLocale(base) ? base : DEFAULT_LOCALE;
}

export const resources: Record<Locale, TranslationShape> = { en, ar };

/** "qaChat.title" 같은 점 표기 키 (타입 안전) */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type TranslationKey = Leaves<TranslationShape>;

/** 키로 번역문을 찾고 {{name}} 자리표시자를 치환한다. 누락 시 영어로 대체한다. */
export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const lookup = (tree: unknown) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], tree);
  const found = lookup(resources[locale]) ?? lookup(resources.en);
  const text = typeof found === 'string' ? found : key;
  return params
    ? text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? ''))
    : text;
}

export type { TranslationShape };
