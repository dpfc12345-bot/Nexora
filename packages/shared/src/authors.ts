import { z } from 'zod';
import type { CreatorPublicCard } from './creator';
import type { ShortItem } from './shorts';
import type { UserWorldCard } from './user-worlds';

/** 작가 페이지: 회원이 작가 이름을 정하면 생긴다. 공개 캐릭터(앞으로 영상·세계관)가 여기에 모인다. */
export const AUTHOR_LIMITS = { name: 30, bio: 160 } as const;

const oneLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n\u0000-\u001f]*$/);
export const authorProfileInputSchema = z.object({
  name: oneLine(AUTHOR_LIMITS.name).min(2),
  bio: z.string().trim().max(AUTHOR_LIMITS.bio).optional(),
}).strict();
export type AuthorProfileInput = z.infer<typeof authorProfileInputSchema>;

/** 카드·채팅 화면에 붙는 작가 표시 */
export interface AuthorRef { id: string; name: string }

export interface AuthorPublic extends AuthorRef {
  bio?: string;
  followers: number;
  /** 보는 사람이 팔로우 중인지 (회원만) */
  following: boolean;
  /** 내 페이지인지 */
  mine: boolean;
  /** 운영팀이 숨긴 상태 (본인에게만 온다) */
  hidden?: boolean;
  characters: CreatorPublicCard[];
  /** 공개한 영상 (최근 순) */
  shorts: ShortItem[];
  /** 공개한 세계관 */
  worlds: UserWorldCard[];
}
export interface AuthorPageResponse { author: AuthorPublic }
export interface MyAuthorResponse { author: (AuthorRef & { bio?: string; followers: number; hidden: boolean; hiddenNote?: string }) | null }
export interface AuthorFollowResponse { following: boolean; followers: number }
export interface FollowingResponse { authors: (AuthorRef & { bio?: string; followers: number })[] }

export interface AdminAuthor extends AuthorRef {
  bio: string | null; email: string; followers: number; characters: number; hidden: boolean; hiddenNote: string | null; createdAt: string;
}
export const adminAuthorHideSchema = z.object({ hidden: z.boolean(), note: z.string().trim().max(300).optional() }).strict();
