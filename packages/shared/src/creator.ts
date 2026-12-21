import { z } from 'zod';
import { CUSTOM_CHARACTER_PREFIX, creatorStateSchema, customCharacterSchema, qaChatMessageSchema, type CreatorBranch, type CreatorState, type CustomCharacter } from './qa-chat';

/**
 * Creator Studio: 사용자가 만든 캐릭터의 서버 저장 계약 (앱 ↔ API ↔ 어드민).
 * 주인은 회원 또는 게스트 체험 세션. 데이터는 `customCharacterSchema` 하나 (세 모드 공통).
 *
 *   GET    /v1/creator/characters               내 캐릭터 목록
 *   PUT    /v1/creator/characters/:id           저장 (없으면 만든다 — 앱이 만든 my-… ID 유지)
 *   DELETE /v1/creator/characters/:id
 *   GET    /v1/creator/characters/:id/versions  저장 이력
 *   POST   /v1/creator/characters/:id/restore   { version } 이전 버전으로 되돌리기
 */
export const CREATOR_STATUSES = ['PRIVATE', 'PENDING', 'PUBLISHED', 'REJECTED'] as const;
export type CreatorStatus = (typeof CREATOR_STATUSES)[number];
export const CREATOR_VISIBILITIES = ['PRIVATE', 'LINK', 'PUBLIC'] as const;
export type CreatorVisibility = (typeof CREATOR_VISIBILITIES)[number];
/** 콘텐츠 등급 (성인 전용 플랫폼: 모든 캐릭터는 19세 이상) */
export const CREATOR_RATINGS = ['GENERAL', 'MATURE'] as const;
export type CreatorRating = (typeof CREATOR_RATINGS)[number];

/** 저장할 때 남기는 이력 수 (오래된 것부터 지운다) */
export const CREATOR_VERSION_KEEP = 20;
/** 한 사람이 만들 수 있는 캐릭터 수 */
export const CREATOR_MAX_CHARACTERS = 50;

export const creatorCharacterIdSchema = z.string().regex(new RegExp(`^${CUSTOM_CHARACTER_PREFIX}[a-z0-9]{4,40}$`));

/** 공개·권리 설정 (Advanced E. 창작자 운영 설정) */
export const creatorPublishingSchema = z.object({
  visibility: z.enum(CREATOR_VISIBILITIES).optional(),
  rating: z.enum(CREATOR_RATINGS).optional(),
  allowRemix: z.boolean().optional(),
  allowVideo: z.boolean().optional(),
  showPrompt: z.boolean().optional(),
}).strict();
export type CreatorPublishing = z.infer<typeof creatorPublishingSchema>;

export const saveCreatorCharacterSchema = z.object({
  data: customCharacterSchema,
  publishing: creatorPublishingSchema.optional(),
  /** 이력 메모 (예: "AI 수정: 조금 더 다정하게") */
  note: z.string().max(80).optional(),
}).strict();
export type SaveCreatorCharacterRequest = z.infer<typeof saveCreatorCharacterSchema>;

export interface CreatorCharacter {
  id: string;
  data: CustomCharacter;
  status: CreatorStatus;
  visibility: CreatorVisibility;
  rating: CreatorRating;
  allowRemix: boolean;
  allowVideo: boolean;
  showPrompt: boolean;
  /** 심사 반려 사유 등 */
  reviewNote: string | null;
  version: number;
  /** 리믹스한 원작 (이름은 원작이 지워져도 남는다) */
  remixOf?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorCharacterVersion {
  version: number;
  note: string | null;
  createdAt: string;
  data: CustomCharacter;
}

export const restoreCreatorVersionSchema = z.object({ version: z.number().int().min(1) }).strict();

// ── AI 제작 도우미 (사내 LLM) ──
//   POST /v1/creator/generate   한 문장(또는 인터뷰 대화) → 캐릭터 시트 전체
//   POST /v1/creator/edit       자연어 수정 → 바뀐 항목만 반영한 시트
//   POST /v1/creator/interview  AI 작가와 대화하며 만들기 (질문 하나씩)
const creatorLocale = z.enum(['ko', 'en', 'ja', 'zh', 'ar']).optional();
export const CREATOR_IDEA_MAX = 400;
export const CREATOR_INTERVIEW_MAX_MESSAGES = 14;

export const creatorGenerateRequestSchema = z.object({
  idea: z.string().trim().min(2).max(CREATOR_IDEA_MAX),
  locale: creatorLocale,
  gender: z.enum(['FEMALE', 'MALE']).optional(),
  genre: z.string().trim().max(40).optional(),
  relationship: z.string().trim().max(60).optional(),
  /** 상세 모드(사용자 50%): 사용자가 직접 쓴 항목. AI 는 이 값을 그대로 두고 나머지만 채운다 */
  keep: customCharacterSchema.pick({ name: true, age: true, occupation: true, personality: true, relationship: true, speechStyle: true, backstory: true, likes: true, dislikes: true, secret: true }).partial().strict().optional(),
  /** 인터뷰로 만들 때: 지금까지의 대화 */
  interview: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(600) }).strict()).max(CREATOR_INTERVIEW_MAX_MESSAGES).optional(),
}).strict();
export type CreatorGenerateRequest = z.infer<typeof creatorGenerateRequestSchema>;

export const creatorEditRequestSchema = z.object({
  data: customCharacterSchema,
  request: z.string().trim().min(2).max(200),
  locale: creatorLocale,
}).strict();
export type CreatorEditRequest = z.infer<typeof creatorEditRequestSchema>;

/** AI로 에피소드 플롯 짜기: 캐릭터는 그대로, 1화~N화 흐름·끝나는 조건·갈래·상태 값만 새로 쓴다 */
export const creatorPlotRequestSchema = z.object({
  data: customCharacterSchema,
  request: z.string().trim().min(2).max(300),
  episodes: z.number().int().min(2).max(5),
  locale: creatorLocale,
}).strict();
export type CreatorPlotRequest = z.infer<typeof creatorPlotRequestSchema>;
export type CreatorPlotResponse = { data: CustomCharacter; summary: string } | { blocked: CreatorBlockedReason };

export const creatorInterviewRequestSchema = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(600) }).strict()).max(CREATOR_INTERVIEW_MAX_MESSAGES),
  locale: creatorLocale,
}).strict();
export type CreatorInterviewRequest = z.infer<typeof creatorInterviewRequestSchema>;

export type CreatorBlockedReason = 'minor' | 'real_person' | 'failed';
export type CreatorGenerateResponse = { data: CustomCharacter } | { blocked: CreatorBlockedReason };
export type CreatorEditResponse =
  | { data: CustomCharacter; changed: string[]; summary: string; /** 외모가 바뀌어 대표 이미지를 다시 만들어야 함 */ lookChanged: boolean }
  | { blocked: CreatorBlockedReason };
/** AI 작가 대화에 올리는 참고 이미지 (앱이 줄여서 보낸다, 서버에 저장하지 않음) */
export const CREATOR_IMAGE_MAX_CHARS = 1_500_000;
export const creatorImageReadRequestSchema = z.object({
  image: z.string().max(CREATOR_IMAGE_MAX_CHARS).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
  locale: creatorLocale,
  /** 검사를 통과한 캐릭터 그림을 대표 이미지로 저장 (서버가 다시 검사한 뒤 저장하고 imageUrl 을 돌려준다) */
  keep: z.boolean().optional(),
}).strict();
export type CreatorImageReadRequest = z.infer<typeof creatorImageReadRequestSchema>;
export type CreatorImageReadResponse =
  | { kind: 'character' | 'scene' | 'object'; summary: string; look: string; mood: string; imageUrl?: string }
  | { blocked: CreatorBlockedReason };

export type CreatorInterviewResponse = { reply: string; ready: boolean } | { blocked: CreatorBlockedReason };

// ── 공개 신청·심사·공개 목록 ──
//   POST /v1/creator/characters/:id/submit     { publishing } 공개 신청 (회원만) → PENDING
//   POST /v1/creator/characters/:id/unpublish  공개 취소 → PRIVATE
//   GET  /v1/creator/public                    공개 캐릭터 카드 (탐색)
//   GET  /v1/admin/creator?status=PENDING      어드민 심사 목록
//   GET  /v1/admin/creator/:id                 어드민 상세 (설정 전체)
//   POST /v1/admin/creator/:id/review          { status, note, rating } 승인·반려·비공개
export const creatorSubmitSchema = z.object({
  publishing: creatorPublishingSchema.extend({ visibility: z.enum(['LINK', 'PUBLIC']) }).strict(),
}).strict();
export type CreatorSubmitRequest = z.infer<typeof creatorSubmitSchema>;

/** 공개 신청이 막힌 이유 (minor·real_person 은 절대 공개하지 않는다) */
/** closed = 어드민이 공개 신청을 잠시 닫음 */
export const CREATOR_SUBMIT_BLOCKS = ['minor', 'real_person', 'failed', 'login_required', 'changed', 'closed'] as const;
export type CreatorSubmitBlock = (typeof CREATOR_SUBMIT_BLOCKS)[number];

export const adminCreatorReviewSchema = z.object({
  status: z.enum(['PUBLISHED', 'REJECTED', 'PRIVATE']),
  /** 반려 사유 (창작자에게 보인다) */
  note: z.string().trim().max(300).optional(),
  rating: z.enum(CREATOR_RATINGS).optional(),
  /** 어드민이 본 버전. 그 사이 창작자가 고쳤으면 심사하지 않는다 (본 적 없는 내용이 공개되지 않게) */
  version: z.number().int().min(1),
}).strict().refine((v) => v.status !== 'REJECTED' || !!v.note, { message: 'A rejection needs a reason.', path: ['note'] });
export type AdminCreatorReviewRequest = z.infer<typeof adminCreatorReviewSchema>;

/** 탐색 화면 카드. 설정 전문은 showPrompt 일 때만 (대화는 서버가 저장된 설정으로 연기한다) */
export interface CreatorPublicCard {
  id: string;
  name: string;
  gender: CustomCharacter['gender'];
  age: number;
  occupation: string;
  bio: string;
  tagline?: string;
  tags?: string[];
  imageUrl?: string;
  portrait?: string;
  /** 첫 장면 (첫 이야기의 오프닝 또는 오프닝 대사) */
  opening?: string;
  /** 이야기에 첫 장면이 없을 때 쓰는 기본 오프닝 대사 */
  openingLine?: string;
  stories?: { id: string; title: string; opening?: string; coverUrl?: string; branches?: CreatorBranch[]; final?: boolean }[];
  /** 에피소드 방식: 이야기가 1화부터 순서대로 열린다 */
  episodic?: boolean;
  rating: CreatorRating;
  allowVideo: boolean;
  allowRemix: boolean;
  /** 상태창에 보이는 변수 (이름·범위만. 숨긴 변수와 증감 규칙은 보내지 않는다) */
  status?: { key: string; label: string; initial: number; min: number; max: number }[];
  /** showPrompt 가 켜진 경우만 */
  sheet?: CustomCharacter;
  /** 리믹스 원작 이름 */
  remixOfName?: string;
  /** 대화한 사람 수 */
  chatters?: number;
  /** 만든 작가 (작가 페이지가 있고 숨겨지지 않은 경우) */
  author?: { id: string; name: string };
  publishedAt: string;
}

export interface AdminCreatorItem extends CreatorCharacter {
  name: string;
  owner: { kind: 'user' | 'guest'; id: string; email?: string | null };
  reviewedAt: string | null;
  reviewedBy: string | null;
}

// ── 편집기 미리보기 대화 ──
//   POST /v1/creator/preview  저장하지 않은 시트로 몇 마디 주고받기 (기록·기억 저장 안 함, AI 작가 하루 사용량에 포함)
export const CREATOR_PREVIEW_MAX_MESSAGES = 12;
export const creatorPreviewRequestSchema = z.object({
  data: customCharacterSchema,
  messages: z.array(qaChatMessageSchema).min(1).max(CREATOR_PREVIEW_MAX_MESSAGES),
  locale: z.enum(['ko', 'en', 'ja', 'zh', 'ar']).optional(),
  scenarioId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}$/).optional(),
  creatorState: creatorStateSchema.optional(),
}).strict();
export type CreatorPreviewRequest = z.infer<typeof creatorPreviewRequestSchema>;
/** 미리보기 디버그 (Professional): 이번 답장에 쓰인 창작자 설정만. 내부 시스템 프롬프트는 보내지 않는다 */
export interface CreatorPreviewDebug {
  /** 이번 답장에 들어간 키워드북 항목 (첫 키워드) */
  lore: string[];
  /** 이번 답장에서 일어난 이벤트 */
  events: string[];
  vars: Record<string, number>;
  /** 이번 화에서 보낸 내 메시지 수 */
  turns: number;
  scenarioId?: string;
  ended: boolean;
  creativity: 'low' | 'normal' | 'high';
}
export type CreatorPreviewResponse =
  | { reply: string; creatorState?: CreatorState; ended?: boolean; debug?: CreatorPreviewDebug }
  | { blocked: CreatorBlockedReason };

// ── 신고 · 리믹스 · 성과 ──
//   POST /v1/creator/public/:id/report  { reason, details? }  공개 캐릭터 신고 (한 사람 한 번)
//   POST /v1/creator/public/:id/remix                          리믹스 허용 캐릭터를 내 캐릭터로 복사 (원작 표시)
//   GET  /v1/creator/stats                                     내 캐릭터 성과
//   GET  /admin/creator-reports?status=OPEN · POST /admin/creator-reports/:id/resolve { action, note }
export const CREATOR_REPORT_REASONS = ['minor', 'real_person', 'sexual_violence', 'hate', 'copyright', 'spam', 'other'] as const;
export type CreatorReportReason = (typeof CREATOR_REPORT_REASONS)[number];
export const creatorReportSchema = z.object({
  reason: z.enum(CREATOR_REPORT_REASONS),
  details: z.string().trim().max(500).optional(),
}).strict();
export type CreatorReportRequest = z.infer<typeof creatorReportSchema>;
export type CreatorReportResponse = { ok: true; already?: boolean };

export type CreatorRemixResponse = { character: CreatorCharacter } | { blocked: 'not_allowed' | 'limit' | 'login_required' };

export interface CreatorStatsItem {
  id: string;
  name: string;
  status: CreatorStatus;
  /** 다른 사람이 보낸 메시지 수 */
  chats: number;
  /** 대화한 사람 수 */
  chatters: number;
  remixes: number;
  /** 처리되지 않은 신고 수 */
  openReports: number;
  remixOf?: { id: string; name: string } | null;
}
/** 사용 기록 장부 요약: 내 창작물이 다른 사람에게 쓰인 횟수 (금액 없음) */
export interface CreatorUsageItem {
  assetType: 'CHARACTER';
  id: string;
  name: string;
  /** 직접 쓰임: 다른 사람이 보낸 대화 수 · 대화한 사람 수 · 만든 영상 수 */
  chats: number;
  chatters: number;
  videos: number;
  /** 2차 창작물(리믹스)을 통해 쓰임 */
  viaRemix: { chats: number; videos: number };
}
export interface CreatorUsageResponse {
  /** 집계 기간 (일). 0 이면 전체 */
  days: number;
  items: CreatorUsageItem[];
  totals: { chats: number; videos: number; viaRemixChats: number; viaRemixVideos: number };
}
export interface CreatorStatsResponse { items: CreatorStatsItem[]; totals: { chats: number; chatters: number; remixes: number } }

export const CREATOR_REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type CreatorReportStatus = (typeof CREATOR_REPORT_STATUSES)[number];
export interface AdminCreatorReport {
  id: string;
  characterId: string;
  characterName: string;
  characterStatus: CreatorStatus;
  reason: CreatorReportReason;
  details: string | null;
  status: CreatorReportStatus;
  note: string | null;
  /** 같은 캐릭터에 들어온 처리 전 신고 수 */
  openCount: number;
  reporter: 'user' | 'guest';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}
/** takedown: 캐릭터를 내리고(REJECTED, 사유 = note) 같은 캐릭터의 열린 신고를 모두 처리 · dismiss: 이 신고만 문제 없음 */
export const adminCreatorReportResolveSchema = z.object({
  action: z.enum(['takedown', 'dismiss']),
  note: z.string().trim().min(2).max(300),
}).strict();
export type AdminCreatorReportResolveRequest = z.infer<typeof adminCreatorReportResolveSchema>;
