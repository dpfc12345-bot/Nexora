import type { en } from './locales/en';

/** en의 키 구조는 유지하되 값은 임의의 문자열을 허용하는 타입. 번역 누락은 컴파일 에러가 된다. */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

export type TranslationShape = Widen<typeof en>;
