import { z } from 'zod';

/**
 * 스튜디오 AI 이미지·영상 생성 (외부 생성 API 연결용 계약) + 크레딧 과금.
 * 실제 업체는 서버의 MediaProvider 어댑터로 붙이며, 기본값은 비용이 들지 않는 mock 이다.
 */
export const MEDIA_KINDS = ['image', 'video'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** 생성 1회당 차감 크레딧 (기본값). 서버 환경변수 MEDIA_IMAGE_CREDITS / MEDIA_VIDEO_CREDITS 로 바꿀 수 있다. */
export const DEFAULT_MEDIA_CREDIT_COST: Record<MediaKind, number> = { image: 10, video: 50 };

const promptText = z.string().max(1000).transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500));

export const mediaGenerateRequestSchema = z.object({
  kind: z.enum(MEDIA_KINDS),
  /** 외모 설명 (예: 은발, 차가운 눈매, 검은 코트) */
  prompt: promptText.pipe(z.string().min(3)),
  style: z.enum(['ILLUSTRATED', 'REALISTIC']).default('ILLUSTRATED'),
  gender: z.enum(['FEMALE', 'MALE']).optional(),
  /** 재시도해도 두 번 과금되지 않도록 클라이언트가 만든 고유 키 */
  requestId: z.string().min(12).max(96).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
export type MediaGenerateRequest = z.input<typeof mediaGenerateRequestSchema>;

export const mediaGenerationSchema = z.object({
  id: z.string(),
  kind: z.enum(MEDIA_KINDS),
  status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED']),
  url: z.string().nullable(),
  cost: z.number().int().nonnegative(),
  provider: z.string(),
  createdAt: z.string(),
});
export type MediaGeneration = z.infer<typeof mediaGenerationSchema>;

export const creditBalanceSchema = z.object({
  balance: z.number().int().nonnegative(),
  costs: z.object({ image: z.number().int().nonnegative(), video: z.number().int().nonnegative() }),
  /** 'mock' 이면 실제 업체 미연결 (테스트용 이미지가 나온다) */
  provider: z.string(),
});
export type CreditBalance = z.infer<typeof creditBalanceSchema>;

export const mediaGenerateResponseSchema = z.object({
  generation: mediaGenerationSchema,
  balance: z.number().int().nonnegative(),
});
export type MediaGenerateResponse = z.infer<typeof mediaGenerateResponseSchema>;
