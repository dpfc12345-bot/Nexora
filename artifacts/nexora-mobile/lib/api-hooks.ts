import { useMutation, useQuery } from '@tanstack/react-query';
import {
  swipeRequestSchema,
  userSwipeResponseSchema,
  type AiCharacter,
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

export function useCharacterQuery(characterId: string | undefined) {
  const { user } = useAuth();
  return useQuery<AiCharacter>({
    queryKey: [user ? '/v1/discovery' : '/v1/guest/characters', characterId ?? ''],
    enabled: Boolean(characterId),
  });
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
      await queryClient.invalidateQueries({ queryKey: discoveryQueryKey });
    },
  });
}
