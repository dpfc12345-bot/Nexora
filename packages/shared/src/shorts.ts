import { z } from 'zod';
import { CREATOR_REPORT_REASONS } from './creator';

/** 숏츠: 회원이 만든 영상을 공개 게재 → 운영팀 심사 → 피드. */
export const SHORT_LIMITS = { title: 60, caption: 200, pageSize: 12 } as const;
export const SHORT_STATUSES = ['PENDING', 'PUBLISHED', 'REJECTED'] as const;
export type ShortStatus = (typeof SHORT_STATUSES)[number];

const oneLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n\u0000-\u001f]*$/);
export const shortSubmitSchema = z.object({
  /** 내 영상 작업 id (완성된 것만) */
  jobId: z.string().min(1).max(64),
  title: oneLine(SHORT_LIMITS.title).min(2),
  caption: z.string().trim().max(SHORT_LIMITS.caption).optional(),
}).strict();
export type ShortSubmitRequest = z.infer<typeof shortSubmitSchema>;

/** 피드·작가 페이지에 보이는 숏츠 */
export interface ShortItem {
  id: string;
  title: string;
  caption?: string;
  url: string;
  aspectRatio: string;
  durationSec: number;
  views: number;
  likes: number;
  /** 지금 보는 사람이 좋아요를 눌렀는지 (세션이 있을 때만 true 가 될 수 있다) */
  liked: boolean;
  character: { id: string; name: string };
  /** 올린 작가 (작가 페이지가 있고 숨겨지지 않은 경우) */
  author?: { id: string; name: string };
  publishedAt: string;
}
export interface ShortFeedResponse { shorts: ShortItem[]; nextCursor?: string }

/** 내가 게재 신청한 영상 (상태·반려 사유 포함) */
export interface MyShort {
  id: string; jobId: string; title: string; caption?: string; status: ShortStatus; reviewNote?: string; views: number; likes: number; createdAt: string;
}
export interface MyShortsResponse {
  shorts: MyShort[];
  /** true 면 공개하기가 심사 없이 바로 숏츠에 올라간다 */
  instant?: boolean;
}
export type ShortSubmitResponse = { short: MyShort };
export interface ShortViewResponse { views: number }
export interface ShortLikeResponse { likes: number; liked: boolean }

export const shortReportSchema = z.object({ reason: z.enum(CREATOR_REPORT_REASONS), details: z.string().trim().max(500).optional() }).strict();
export type ShortReportResponse = { ok: true; already?: boolean };

// ── 어드민 ──
export interface AdminShort {
  id: string; title: string; caption: string | null; url: string; aspectRatio: string; durationSec: number; status: ShortStatus;
  reviewNote: string | null; reviewedBy: string | null; reviewedAt: string | null; views: number; likes: number; createdAt: string;
  characterId: string; characterName: string; ownerEmail: string;
  /** 다른 사람의 공개 캐릭터로 만든 영상 */
  usesOthersCharacter: boolean;
  /** 업체에 보낸 최종 프롬프트 (심사 참고용) */
  prompt: string | null;
  openReports: number;
}
export const adminShortReviewSchema = z.object({ status: z.enum(['PUBLISHED', 'REJECTED']), note: z.string().trim().max(300).optional() }).strict()
  .refine((v) => v.status !== 'REJECTED' || (v.note ?? '').length >= 2, { message: 'Write a short reason when rejecting.' });
export interface AdminShortReport {
  id: string; shortId: string; title: string; shortStatus: ShortStatus; reason: (typeof CREATOR_REPORT_REASONS)[number]; details: string | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED'; note: string | null; reporter: 'user' | 'guest'; createdAt: string;
}
export const adminShortReportResolveSchema = z.object({ action: z.enum(['takedown', 'dismiss']), note: z.string().trim().min(2).max(300) }).strict();
