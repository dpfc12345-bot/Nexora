import { z } from 'zod';
import { characterWorldSchema } from './worlds';

/**
 * 어드민에서 관리하는 앱 콘텐츠 (앱 업데이트 없이 바뀐다).
 * 앱은 GET /v1/content 로 받아 쓰고, 값이 없으면 앱에 포함된 기본값을 쓴다.
 */

export const CONTENT_LOCALES = ['en', 'ko', 'ja', 'zh', 'ar'] as const;
export type ContentLocale = (typeof CONTENT_LOCALES)[number];

/** 언어별 문구 (비어 있으면 앱 기본 문구) */
export const localizedTextSchema = (max: number) =>
  z.object({
    en: z.string().trim().max(max).optional(),
    ko: z.string().trim().max(max).optional(),
    ja: z.string().trim().max(max).optional(),
    zh: z.string().trim().max(max).optional(),
    ar: z.string().trim().max(max).optional(),
  });
export type LocalizedText = z.infer<ReturnType<typeof localizedTextSchema>>;

/** 앱 언어 문구 고르기: 그 언어 → 영어 → 한국어 순. 모두 비면 undefined (앱 기본 문구 사용) */
export function pickText(text: LocalizedText | undefined, locale: string): string | undefined {
  if (!text) return undefined;
  const v = text[locale as ContentLocale] || text.en || text.ko;
  return v?.trim() ? v : undefined;
}

const characterId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** 홈 상단 배너 */
export const homeSettingsSchema = z.object({
  eyebrow: localizedTextSchema(60).default({}),
  title: localizedTextSchema(80).default({}),
  subtitle: localizedTextSchema(200).default({}),
  /** 배너 오른쪽 캐릭터 그림 (Him / Her / 선택 전) */
  heroCharacters: z
    .object({
      all: z.array(characterId).max(2).default([]),
      forHim: z.array(characterId).max(2).default([]),
      forHer: z.array(characterId).max(2).default([]),
    })
    .default({ all: [], forHim: [], forHer: [] }),
});
export type HomeSettings = z.infer<typeof homeSettingsSchema>;

/** 홈 공지 띠 */
export const noticeSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  tone: z.enum(['info', 'event', 'warning']).default('info'),
  text: localizedTextSchema(300).default({}),
  /** 누르면 열 주소 (https만) */
  linkUrl: z.union([z.url({ protocol: /^https$/ }), z.literal('')]).optional(),
});
export type NoticeSettings = z.infer<typeof noticeSettingsSchema>;

/** Creator Studio 운영 (어드민 > 운영 설정) */
export const creatorSettingsSchema = z.object({
  /** 앱에 보이는 편집 모드 (끈 모드의 값은 지워지지 않는다) */
  modes: z
    .object({ beginner: z.boolean().default(true), advanced: z.boolean().default(true), professional: z.boolean().default(true) })
    .default({ beginner: true, advanced: true, professional: true })
    .refine((m) => m.beginner || m.advanced || m.professional, 'Keep at least one mode on'),
  /** AI 작가 (한 문장 생성·자연어 수정·인터뷰, 사내 LLM) */
  aiWriter: z.boolean().default(true),
  /** 공개 신청 받기 */
  publishing: z.boolean().default(true),
  /** 한 사람이 만들 수 있는 캐릭터 수 */
  maxCharacters: z.number().int().min(1).max(500).default(50),
  /** 한 사람의 AI 작가 사용 횟수 (24시간, 생성·수정·인터뷰 합산) */
  aiDailyLimit: z.number().int().min(1).max(10000).default(100),
});
export type CreatorSettings = z.infer<typeof creatorSettingsSchema>;
const CREATOR_SETTINGS_DEFAULT: CreatorSettings = { modes: { beginner: true, advanced: true, professional: true }, aiWriter: true, publishing: true, maxCharacters: 50, aiDailyLimit: 100 };

/** 운영 설정 */
export const operationsSettingsSchema = z.object({
  /** 비회원 무료 체험 대화 횟수 (24시간) */
  guestTrialLimit: z.number().int().min(0).max(1000).default(30),
  /** 스튜디오 AI 생성 1회당 크레딧 */
  mediaImageCredits: z.number().int().min(0).max(100000).default(10),
  mediaVideoCredits: z.number().int().min(0).max(100000).default(50),
  /** 기능 켜고 끄기 */
  features: z
    .object({
      swipe: z.boolean().default(true),
      studio: z.boolean().default(true),
      people: z.boolean().default(true),
    })
    .default({ swipe: true, studio: true, people: true }),
  /** 점검 안내 (켜면 앱 전체에 안내 화면) */
  maintenance: z
    .object({ enabled: z.boolean().default(false), message: localizedTextSchema(300).default({}) })
    .default({ enabled: false, message: {} }),
  creator: creatorSettingsSchema.default(CREATOR_SETTINGS_DEFAULT),
});
export type OperationsSettings = z.infer<typeof operationsSettingsSchema>;

export const SETTING_SCHEMAS = {
  home: homeSettingsSchema,
  notice: noticeSettingsSchema,
  operations: operationsSettingsSchema,
} as const;
export type SettingKey = keyof typeof SETTING_SCHEMAS;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];

export type AppSettings = { home: HomeSettings; notice: NoticeSettings; operations: OperationsSettings };
export const defaultAppSettings = (): AppSettings => ({
  home: homeSettingsSchema.parse({}),
  notice: noticeSettingsSchema.parse({}),
  operations: operationsSettingsSchema.parse({}),
});

/** GET /v1/content 응답 (앱 공개용) */
export const appContentSchema = z.object({
  /** 콘텐츠가 바뀔 때마다 달라지는 값 (앱 캐시 갱신용) */
  version: z.string(),
  worlds: z.array(characterWorldSchema),
  home: homeSettingsSchema,
  notice: noticeSettingsSchema,
  features: operationsSettingsSchema.shape.features,
  maintenance: operationsSettingsSchema.shape.maintenance,
  guestTrialLimit: z.number().int(),
  /** Creator Studio: 보이는 모드, AI 작가, 공개 신청 (예전 캐시에는 없음 → 모두 켜짐) */
  creator: z.object({ modes: creatorSettingsSchema.shape.modes, aiWriter: z.boolean(), publishing: z.boolean() }).optional(),
  /** 테스트 기간: 게스트 체험 제한 없음 (앱은 체험 안내·소진 화면을 숨긴다) */
  guestTrialUnlimited: z.boolean().optional(),
});
export type AppContent = z.infer<typeof appContentSchema>;
