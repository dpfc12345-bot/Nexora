import { z } from 'zod';
import { CUSTOM_CHARACTER_PREFIX, customCharacterSchema, type CustomCharacter } from './qa-chat';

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
