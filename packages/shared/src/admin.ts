import { z } from 'zod';
import { aiCharacterSchema, type AiCharacter } from './discovery';
import { characterWorldSchema, type CharacterWorld } from './worlds';

/** 어드민 API 계약 (/v1/admin/*). 서버와 어드민 웹이 함께 쓴다. */

export const USER_ROLES = ['USER', 'ADMIN'] as const;
export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];

export type AdminCharacter = {
  character: AiCharacter;
  published: boolean;
  sortOrder: number;
  updatedAt: string;
};
export type AdminWorld = {
  world: CharacterWorld;
  published: boolean;
  sortOrder: number;
  updatedAt: string;
  characterCount: number;
};

/** 캐릭터 저장 (새로 만들기·수정 공통) */
export const adminCharacterInputSchema = z.object({
  character: aiCharacterSchema,
  published: z.boolean(),
});
export const adminWorldInputSchema = z.object({
  world: characterWorldSchema,
  published: z.boolean(),
});
export const adminReorderSchema = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(1000) });

export type AdminUserSummary = {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  googleLinked: boolean;
  hasPassword: boolean;
  credits: number;
  swipes: number;
};
export type AdminUserDetail = AdminUserSummary & {
  gender: 'MALE' | 'FEMALE' | null;
  audienceMode: 'FOR_HIM' | 'FOR_HER' | null;
  activeSessions: number;
  likes: number;
  passes: number;
  superLikes: number;
  mediaGenerations: number;
  creditHistory: { id: string; amount: number; reason: string; createdAt: string }[];
};
export const adminUserPatchSchema = z
  .object({ role: z.enum(USER_ROLES).optional(), status: z.enum(USER_STATUSES).optional() })
  .refine((v) => v.role !== undefined || v.status !== undefined, 'Nothing to change.');
export const adminCreditGrantSchema = z.object({
  amount: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0, 'Amount must not be 0.'),
  reason: z.string().trim().min(1).max(200),
});

export type AdminDashboard = {
  users: { total: number; last7Days: number; admins: number; suspended: number };
  activity: { swipes7Days: number; likes7Days: number; activeSessions: number };
  guest: { trials24h: number; messages24h: number };
  credits: { balanceTotal: number; generations: number; generationsSucceeded: number };
  content: { characters: number; published: number; worlds: number; withVideo: number };
  topLiked: { characterId: string; name: string; likes: number }[];
  signupsByDay: { date: string; count: number }[];
};

export type AdminAuditEntry = {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: unknown;
  createdAt: string;
};

/** 번역 도우미: 영어(또는 한국어) 원문을 다른 언어로 (사내 LLM 사용) */
export const adminTranslateSchema = z.object({
  target: z.enum(['ko', 'ja', 'zh', 'ar', 'en']),
  /** 필드 이름 → 원문 */
  fields: z.record(z.string().max(40), z.union([z.string().max(3000), z.array(z.string().max(200)).max(20)])),
  /** 말투 참고 (예: 캐릭터 첫 대사는 존댓말) */
  note: z.string().max(500).optional(),
});
export type AdminTranslateInput = z.infer<typeof adminTranslateSchema>;

/** 업로드 가능한 파일 */
export const ADMIN_UPLOAD_TYPES: Record<string, { ext: string; maxBytes: number }> = {
  'image/png': { ext: 'png', maxBytes: 8 * 1024 * 1024 },
  'image/jpeg': { ext: 'jpg', maxBytes: 8 * 1024 * 1024 },
  'image/webp': { ext: 'webp', maxBytes: 8 * 1024 * 1024 },
  'video/mp4': { ext: 'mp4', maxBytes: 60 * 1024 * 1024 },
};
