import { describe, expect, it } from 'vitest';
import { aiCharacterSchema, characterWorlds, findCharacterWorld } from '@nexora/shared';
import { characters, findCharacter } from './catalog.js';

describe('JUSTU regional character catalog', () => {
  it('offers 52 distinct characters (27 women, 25 men) alternating women and men', () => {
    expect(characters).toHaveLength(52);
    expect(characters.filter(c => c.gender === 'MALE')).toHaveLength(25);
    expect(characters.filter(c => c.gender === 'FEMALE')).toHaveLength(27);
    expect(new Set(characters.map(c => c.portrait)).size).toBe(52);
    expect(characters.filter(c => c.country === 'United States')).toHaveLength(25);
    // 남녀가 번갈아 나오고, 짝이 없는 캐릭터(새로 추가한 여자 캐릭터)는 맨 뒤에
    const pairs = 2 * Math.min(...(['FEMALE', 'MALE'] as const).map(g => characters.filter(c => c.gender === g).length));
    for (let n = 0; n < pairs; n++) {
      expect(characters[n]!.gender).toBe(n % 2 === 0 ? 'FEMALE' : 'MALE');
    }
  });
  it('keeps existing character identifiers so saved choices stay connected', () => {
    expect(characters.map((character) => character.id)).toEqual(
      expect.arrayContaining(['nora', 'elias', 'liam', 'noah']),
    );
    expect(new Set(characters.map((character) => character.id)).size).toBe(characters.length);
    for (const character of characters) {
      expect(aiCharacterSchema.safeParse(character).success).toBe(true);
      expect(character.isAi).toBe(true);
    }
  });

  it('sets the US character in New York with American English', () => {
    expect(findCharacter('nora')).toMatchObject({
      name: 'Nora',
      city: 'New York',
      country: 'United States',
      language: 'English',
      dialect: 'American English',
      portrait: 'nora',
    });
    expect(findCharacter('nora')?.bio).toContain('Brooklyn');
  });

  it('excludes Middle East launch samples without breaking old profile/chat identifiers', () => {
    expect(characters.map(c => c.id)).not.toEqual(expect.arrayContaining(['sana']));
    expect(characters.some(c => ['sana', 'layla', 'omar', 'aisha'].includes(c.id))).toBe(false);
    expect(characters.some(c => ['Jordan', 'United Arab Emirates', 'Saudi Arabia'].includes(c.country))).toBe(false);
    expect(findCharacter('sana')).toMatchObject({
      city: 'Amman',
      country: 'Jordan',
      language: 'Arabic, English',
      dialect: 'Jordanian Arabic',
      portrait: 'violet',
    });
    expect(findCharacter('layla')).toMatchObject({
      city: 'Dubai',
      country: 'United Arab Emirates',
      language: 'Arabic, English',
      dialect: 'Gulf Arabic',
      portrait: 'teal',
    });
  });

  it('connects illustrated characters to four complete original worlds', () => {
    const drawn = characters.filter(c => c.visualStyle === 'ILLUSTRATED');
    expect(drawn).toHaveLength(29);
    expect(drawn.filter(c => c.gender === 'MALE')).toHaveLength(14);
    expect(drawn.filter(c => c.gender === 'FEMALE')).toHaveLength(15);
    expect(characters.filter(c => (c.visualStyle ?? 'REALISTIC') === 'REALISTIC')).toHaveLength(23);
    expect(characterWorlds).toHaveLength(4);
    expect(findCharacterWorld('unknown-world')).toBeUndefined();
    for (const world of characterWorlds) {
      expect(drawn.filter(c => c.worldId === world.id).length).toBeGreaterThanOrEqual(2);
      expect(world.premise.length).toBeGreaterThan(100);
      expect(world.rules).toHaveLength(3);
      expect(world.ar.rules).toHaveLength(3);
    }
    for (const c of drawn) {
      if (c.worldId) expect(findCharacterWorld(c.worldId)?.name).toBe(c.city);
      expect(c.openingLine?.length).toBeGreaterThan(30);
      expect(c.language).toBe('English');
      expect(c.isAi).toBe(true);
    }
  });

  it('provides complete Korean copy for every character and world', () => {
    const textFields = ['name', 'city', 'country', 'occupation', 'bio', 'personality', 'relationshipStyle', 'conversationStyle', 'language'] as const;
    for (const c of characters) {
      const ko = c.ko;
      expect(ko, c.id).toBeDefined();
      for (const field of textFields) expect(ko![field].trim().length, `${c.id}.ko.${field}`).toBeGreaterThan(0);
      expect(ko!.interests, c.id).toHaveLength(c.interests.length);
      for (const interest of ko!.interests) expect(interest.trim().length).toBeGreaterThan(0);
      expect(Boolean(ko!.openingLine), c.id).toBe(Boolean(c.openingLine));
      if (c.worldId) expect(findCharacterWorld(c.worldId)?.ko?.name).toBe(ko!.city);
    }
    for (const world of characterWorlds) {
      expect(world.ko, world.id).toBeDefined();
      for (const field of ['name', 'genre', 'tagline', 'setting', 'premise'] as const) {
        expect(world.ko![field].trim().length, `${world.id}.ko.${field}`).toBeGreaterThan(0);
      }
      expect(world.ko!.rules).toHaveLength(world.rules.length);
    }
  });

  it('does not retain the old Korean setting in the current profiles', () => {
    for (const character of characters) {
      expect(JSON.stringify(character)).not.toMatch(/Seoul|South Korea|Korean/);
    }
    expect(findCharacter('unknown')).toBeUndefined();
  });
});
