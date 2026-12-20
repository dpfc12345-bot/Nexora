import { z } from 'zod';
import type { Gender } from './preferences';

export const audienceModeSchema = z.enum(['FOR_HIM', 'FOR_HER']);
export type AudienceMode = z.infer<typeof audienceModeSchema>;
export const audiencePreferencesSchema = z.object({ mode: audienceModeSchema.nullable() }).strict();

/**
 * Her(FOR_HIM) → 여자 캐릭터만, Him(FOR_HER) → 남자 캐릭터만, 선택 없음 → 전체.
 * 보고 싶은 캐릭터 선택일 뿐, 보는 사람의 정체성과는 무관하다.
 */
export function charactersForAudience<T extends { gender: Gender }>(
  characters: readonly T[], mode: AudienceMode | null,
): T[] {
  if (!mode) return [...characters];
  const wanted: Gender = mode === 'FOR_HIM' ? 'FEMALE' : 'MALE';
  return characters.filter(character => character.gender === wanted);
}

/** Content preference ordering (keeps every character). Kept for callers that need the full list. */
export function rankCharactersForAudience<T extends { gender: Gender }>(
  characters: readonly T[], mode: AudienceMode | null,
): T[] {
  if (!mode) return [...characters];
  const preferred: Gender = mode === 'FOR_HIM' ? 'FEMALE' : 'MALE';
  return [
    ...characters.filter(character => character.gender === preferred),
    ...characters.filter(character => character.gender !== preferred),
  ];
}
