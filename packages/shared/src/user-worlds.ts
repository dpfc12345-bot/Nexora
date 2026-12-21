import { z } from 'zod';
import { CREATOR_IMAGE_MAX_CHARS, CREATOR_REPORT_REASONS } from './creator';

/**
 * 사용자가 만드는 세계관 (설정집). 회원이 만들고, 자기 캐릭터에 붙여 쓰거나 공개해서 다른 사람도 쓰게 한다.
 * 운영팀이 만든 기본 세계관(worlds.ts)과 구분하려고 id 는 'uw-' 로 시작한다.
 */
export const USER_WORLD_PREFIX = 'uw-';
export const userWorldIdSchema = z.string().regex(/^uw-[a-f0-9]{12,24}$/);
export const USER_WORLD_LIMITS = { perOwner: 20, groups: 12, rules: 12, places: 12, terms: 30, hooks: 6, avoid: 8 } as const;
export const USER_WORLD_STATUSES = ['PRIVATE', 'PENDING', 'PUBLISHED', 'REJECTED'] as const;
export type UserWorldStatus = (typeof USER_WORLD_STATUSES)[number];

/**
 * 세계관 대표 그림: 회원이 올린 사진(서버가 사내 AI 로 검사한 뒤 저장) 또는 AI 로 그린 그림.
 * 서버가 이 회원에게 만들어 준 파일만 받는다 (`/v1/files/wcv-…`). 개발용 가짜 그림(`/v1/media/mock/…`)도 허용.
 */
export const userWorldCoverUrlSchema = z.string().max(200).regex(/^\/v1\/(files\/wcv-[a-z0-9-]+\.(jpg|png|webp)|media\/mock\/[A-Za-z0-9._%-]+\?[A-Za-z0-9=&_.%-]*)$/);
/** 예전 방식(앱에 들어 있던 그림 중 고르기). 더 이상 고를 수 없고, 저장된 값은 무시한다 */
export const USER_WORLD_COVERS = ['murim', 'neon', 'campus', 'castle', 'space', 'sea', 'forest', 'city'] as const;
export type UserWorldCoverKey = (typeof USER_WORLD_COVERS)[number];

const line = (max: number) => z.string().trim().max(max).regex(/^[^\r\n\u0000-\u001f]*$/);
const text = (max: number) => z.string().trim().max(max).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f]*$/);

export const userWorldSchema = z.object({
  name: line(30).min(2),
  genre: line(30).min(1),
  tagline: line(80).optional(),
  /** 시대 (예: 조선 후기, 2090년대 근미래) */
  era: line(120).optional(),
  /** 장소·배경 */
  place: text(300).min(2),
  /** 국가·조직·학교 등 */
  groups: z.array(z.object({ name: line(30).min(1), about: line(160).min(1) }).strict()).max(USER_WORLD_LIMITS.groups).optional(),
  /** 지금 벌어지고 있는 이야기 */
  premise: text(600).optional(),
  /** 세계관 규칙 (이 세계에서 항상 지켜지는 것) */
  rules: z.array(line(120).min(1)).max(USER_WORLD_LIMITS.rules).optional(),
  /** 출력 방식: 서술·대사 형식 (예: 3인칭 과거형, 장면 묘사를 먼저) */
  narration: text(300).optional(),
  /** 분위기 (예: 쓸쓸하고 서늘한, 유쾌한 소동극) */
  tone: line(80).optional(),
  /** 주요 장소 (도시·건물·지역) */
  places: z.array(z.object({ name: line(30).min(1), about: line(200).min(1) }).strict()).max(USER_WORLD_LIMITS.places).optional(),
  /** 역사·과거 사건 */
  history: text(800).optional(),
  /** 힘의 체계 (마법·무공·초능력·기술 — 누가 어떻게 쓰고 대가는 무엇인지) */
  powers: text(600).optional(),
  /** 사회·문화·생활 (신분, 돈, 먹고 사는 법, 호칭·말투) */
  society: text(600).optional(),
  /** 용어집: 대화에 그 말이 나올 때만 AI 가 참고한다 */
  terms: z.array(z.object({ word: line(30).min(1), meaning: line(200).min(1) }).strict()).max(USER_WORLD_LIMITS.terms).optional(),
  /** 이야기 소재: 이야기가 멈출 때 AI 가 꺼낼 수 있는 사건 */
  hooks: z.array(line(160).min(1)).max(USER_WORLD_LIMITS.hooks).optional(),
  /** 이 세계에 절대 나오면 안 되는 것 */
  avoid: z.array(line(80).min(1)).max(USER_WORLD_LIMITS.avoid).optional(),
  /** 예전 대표 그림 선택 (더 이상 쓰지 않음, 예전 저장값을 읽기 위해 남겨 둔다) */
  cover: z.enum(USER_WORLD_COVERS).optional(),
  /** 대표 그림 (올린 사진 또는 AI 그림). 없으면 앱이 이름 색 배경을 보여 준다 */
  coverUrl: userWorldCoverUrlSchema.optional(),
}).strict();
export type UserWorld = z.infer<typeof userWorldSchema>;

export const saveUserWorldSchema = z.object({ data: userWorldSchema }).strict();

/** AI 초안: 아이디어 한두 문장 → 세계관 설정집. keep = 이미 쓴 항목 (그대로 두고 빈 칸만 채운다) */
export const userWorldDraftSchema = z.object({
  idea: z.string().trim().min(2).max(500),
  locale: z.enum(['ko', 'en', 'ja', 'zh', 'ar']).optional(),
  keep: userWorldSchema.partial().optional(),
}).strict();
export type UserWorldDraftRequest = z.infer<typeof userWorldDraftSchema>;
export type UserWorldDraftResponse = { data: UserWorld; filled: string[] } | { blocked: 'minor' | 'real_person' | 'failed' };

/** 내 세계관 (편집 화면용) */
export interface MyUserWorld {
  id: string; data: UserWorld; status: UserWorldStatus; reviewNote?: string; version: number; updatedAt: string;
}
export interface MyUserWorldsResponse { worlds: MyUserWorld[]; max: number }
export type UserWorldSaveResponse = { world: MyUserWorld };

/** 목록 카드 (공개된 세계관, 캐릭터 편집기의 선택 칩) */
export interface UserWorldCard {
  id: string; name: string; genre: string; tagline?: string; coverUrl?: string;
  author?: { id: string; name: string };
  /** 이 세계관을 쓰는 공개 캐릭터 수 */
  characters: number;
}
export interface UserWorldPublic extends UserWorldCard { data: UserWorld; publishedAt: string; mine: boolean }
export interface UserWorldListResponse { worlds: UserWorldCard[]; /** 마켓의 장르 칩 (많이 쓰인 순) */ genres?: string[] }
export interface UserWorldDetailResponse { world: UserWorldPublic }

export const userWorldReportSchema = z.object({ reason: z.enum(CREATOR_REPORT_REASONS), details: z.string().trim().max(500).optional() }).strict();

/** 대표 그림 올리기: 사내 AI 가 사진을 검사한 뒤 저장한다 (실제 사람 사진·미성년으로 보이는 그림은 막힘) */
export const userWorldCoverUploadSchema = z.object({
  image: z.string().max(CREATOR_IMAGE_MAX_CHARS).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
  locale: z.enum(['ko', 'en', 'ja', 'zh', 'ar']).optional(),
}).strict();
/** AI 로 대표 그림 그리기 (이미지 업체, 크레딧 사용). description = 그릴 장면 (앱이 세계관 내용으로 채운다) */
export const userWorldCoverGenerateSchema = z.object({
  description: z.string().trim().min(3).max(600),
  style: z.enum(['ILLUSTRATED', 'REALISTIC']).default('ILLUSTRATED'),
  requestId: z.string().min(12).max(96).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
export type UserWorldCoverResponse = { coverUrl: string; balance?: number } | { blocked: 'minor' | 'real_person' | 'failed' };

// ── 어드민 ──
export interface AdminUserWorld {
  id: string; data: UserWorld; status: UserWorldStatus; version: number; reviewNote: string | null; reviewedBy: string | null; reviewedAt: string | null;
  ownerEmail: string; openReports: number; updatedAt: string;
}
export const adminUserWorldReviewSchema = z.object({ status: z.enum(['PUBLISHED', 'REJECTED']), note: z.string().trim().max(300).optional(), version: z.number().int().min(1) }).strict()
  .refine((v) => v.status !== 'REJECTED' || (v.note ?? '').length >= 2, { message: 'Write a short reason when rejecting.' });
export interface AdminUserWorldReport {
  id: string; worldId: string; name: string; worldStatus: UserWorldStatus; reason: (typeof CREATOR_REPORT_REASONS)[number]; details: string | null;
  reporter: 'user' | 'guest'; createdAt: string;
}
export const adminUserWorldReportResolveSchema = z.object({ action: z.enum(['takedown', 'dismiss']), note: z.string().trim().min(2).max(300) }).strict();
