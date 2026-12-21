import { useMutation, useQuery } from '@tanstack/react-query';
import {
  swipeRequestSchema,
  userSwipeResponseSchema,
  type AiCharacter,
  type AuthorPageResponse,
  type MyAuthorResponse,
  type MyUserWorldsResponse,
  type ShortFeedResponse,
  type UserWorldDetailResponse,
  type UserWorldListResponse,
  type CreatorPublicCard,
  type CreatorStatsResponse,
  type SwipeAction,
} from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, queryClient } from '@/lib/query-client';

export const discoveryQueryKey = ['/v1/discovery'] as const;

export function useDiscoveryQuery(enabled: boolean) {
  const { user } = useAuth();
  return useQuery<AiCharacter[]>({
    queryKey: user ? discoveryQueryKey : ['/v1/guest/characters'],
    enabled,
  });
}

export const swipedQueryKey = ['/v1/me/swipes'] as const;

/** 회원이 이미 좋아요·넘기기한 캐릭터 ID (스와이프 덱에서만 뺀다. 홈 목록은 전부 보여 준다) */
export function useSwipedIdsQuery(enabled: boolean) {
  return useQuery<{ characterIds: string[] }>({ queryKey: swipedQueryKey, enabled });
}

export function useCharacterQuery(characterId: string | undefined) {
  const { user } = useAuth();
  return useQuery<AiCharacter>({
    queryKey: [user ? '/v1/discovery' : '/v1/guest/characters', characterId ?? ''],
    enabled: Boolean(characterId),
  });
}

/** 크리에이터가 공개한 캐릭터 (스튜디오) */
export function usePublicCreatorsQuery() {
  return useQuery<{ characters: CreatorPublicCard[] }>({ queryKey: ['/v1/creator/public'], staleTime: 60_000 });
}
export function usePublicCreatorQuery(id: string | undefined) {
  return useQuery<{ character: CreatorPublicCard }>({ queryKey: ['/v1/creator/public', id ?? ''], enabled: Boolean(id) });
}

/** 작가 페이지 (누구나 볼 수 있다) */
export function useAuthorQuery(id: string | undefined) {
  return useQuery<AuthorPageResponse>({ queryKey: ['/v1/authors', id ?? ''], enabled: Boolean(id), retry: false });
}
/** 내 작가 프로필 (회원만. 없으면 author: null) */
export function useMyAuthorQuery(enabled: boolean) {
  return useQuery<MyAuthorResponse>({ queryKey: ['/v1/authors/me'], enabled, staleTime: 30_000, retry: false });
}

/** 내 세계관 (회원만) */
export function useMyWorldsQuery(enabled: boolean) {
  return useQuery<MyUserWorldsResponse>({ queryKey: ['/v1/worlds/mine'], enabled, staleTime: 30_000, retry: false });
}
/** 숏츠 피드 첫 페이지 (홈의 숏츠 줄) */
export function useShortsQuery() {
  return useQuery<ShortFeedResponse>({ queryKey: ['/v1/shorts'], staleTime: 60_000 });
}
/** 공개된 사용자 세계관 목록 / 상세 */
export function usePublicWorldsQuery() {
  return useQuery<UserWorldListResponse>({ queryKey: ['/v1/worlds/public'], staleTime: 60_000 });
}
export function usePublicWorldQuery(id: string | undefined) {
  return useQuery<UserWorldDetailResponse>({ queryKey: ['/v1/worlds/public', id ?? ''], enabled: Boolean(id), retry: false });
}

/** 내 캐릭터 성과 (대화 수·대화한 사람·리믹스·처리 전 신고) */
export function useCreatorStatsQuery(enabled: boolean) {
  return useQuery<CreatorStatsResponse>({ queryKey: ['/v1/creator/stats'], enabled, staleTime: 30_000, retry: false });
}

export function useSwipeAction() {
  return useMutation({
    mutationFn: async ({
      characterId,
      action,
    }: {
      characterId: string;
      action: SwipeAction;
    }) => {
      const request = swipeRequestSchema.parse({ action });
      const response = await apiRequest(
        `v1/me/swipes/${encodeURIComponent(characterId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(request),
        },
      );
      return userSwipeResponseSchema.parse(response);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: swipedQueryKey });
    },
  });
}
