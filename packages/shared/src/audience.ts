import { z } from 'zod';
import type { Gender } from './preferences';

export const audienceModeSchema = z.enum(['FOR_HIM', 'FOR_HER']);
export type AudienceMode = z.infer<typeof audienceModeSchema>;
export const audiencePreferencesSchema = z.object({ mode: audienceModeSchema.nullable() }).strict();

/** Content preference, never the viewer's identity or a filter that hides characters. */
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
