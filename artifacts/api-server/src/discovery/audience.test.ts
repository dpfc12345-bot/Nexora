import { describe, expect, it } from 'vitest';
import { audiencePreferencesSchema, charactersForAudience, rankCharactersForAudience } from '@nexora/shared';
import { characters } from './catalog';

describe('content audience recommendations', () => {
  it('keeps the original mixed order when no content mode has been chosen', () => {
    const result = rankCharactersForAudience(characters, null);
    expect(result).toEqual(characters);
    expect(result).not.toBe(characters);
    expect(result[0]?.gender).toBe('FEMALE');
    expect(result[1]?.gender).toBe('MALE');
  });
  it.each([['FOR_HIM', 'FEMALE'], ['FOR_HER', 'MALE']] as const)('%s prioritizes %s without hiding any character', (mode, gender) => {
    const original = characters.map(c => c.id);
    const ranked = rankCharactersForAudience(characters, mode);
    expect(ranked).toHaveLength(characters.length);
    expect(ranked.slice(0, characters.filter(c => c.gender === gender).length).every(c => c.gender === gender)).toBe(true);
    expect(ranked.filter(c => c.gender === gender)).toEqual(characters.filter(c => c.gender === gender));
    expect(new Set(ranked.map(c => c.id))).toEqual(new Set(original));
    expect(characters.map(c => c.id)).toEqual(original);
    expect(rankCharactersForAudience(characters.filter(c => c.worldId === 'neon-harbor'), mode)).toHaveLength(characters.filter(c => c.worldId === 'neon-harbor').length);
  });
  it.each([['FOR_HIM', 'FEMALE'], ['FOR_HER', 'MALE']] as const)('%s (Her/Him) shows only %s characters', (mode, gender) => {
    const shown = charactersForAudience(characters, mode);
    expect(shown).toHaveLength(characters.filter(c => c.gender === gender).length);
    expect(shown.every(c => c.gender === gender)).toBe(true);
    expect(charactersForAudience(characters, null)).toEqual(characters);
  });
  it('accepts content preferences independently of identity', () => {
    expect(audiencePreferencesSchema.safeParse({ mode: 'FOR_HIM' }).success).toBe(true);
    expect(audiencePreferencesSchema.safeParse({ mode: null }).success).toBe(true);
    expect(audiencePreferencesSchema.safeParse({ mode: 'MALE' }).success).toBe(false);
    expect(audiencePreferencesSchema.safeParse({ mode: 'FOR_HER', gender: 'FEMALE' }).success).toBe(false);
  });
});
