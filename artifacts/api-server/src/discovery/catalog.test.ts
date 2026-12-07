import { describe, expect, it } from 'vitest';
import { aiCharacterSchema, characterWorlds, findCharacterWorld } from '@nexora/shared';
import { characters, findCharacter } from './catalog.js';

describe('JUSTU regional character catalog', () => {
  it('offers thirty distinct characters with fifteen women and fifteen men for US launch', () => {
    expect(characters).toHaveLength(30);
    expect(characters.filter(c => c.gender === 'MALE')).toHaveLength(15);
    expect(characters.filter(c => c.gender === 'FEMALE')).toHaveLength(15);
    expect(new Set(characters.map(c => c.portrait)).size).toBe(30);
    expect(characters.filter(c => c.country === 'United States')).toHaveLength(13);
    for (let n = 0; n < characters.length; n++) {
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

  it('connects eight original illustrated characters to four complete original worlds', () => {
    const drawn = characters.filter(c => c.visualStyle === 'ILLUSTRATED');
    expect(drawn).toHaveLength(8);
    expect(drawn.filter(c => c.gender === 'MALE')).toHaveLength(4);
    expect(drawn.filter(c => c.gender === 'FEMALE')).toHaveLength(4);
    expect(characters.filter(c => (c.visualStyle ?? 'REALISTIC') === 'REALISTIC')).toHaveLength(22);
    expect(characterWorlds).toHaveLength(4);
    expect(findCharacterWorld('unknown-world')).toBeUndefined();
    for (const world of characterWorlds) {
      expect(drawn.filter(c => c.worldId === world.id)).toHaveLength(2);
      expect(world.premise.length).toBeGreaterThan(100);
      expect(world.rules).toHaveLength(3);
      expect(world.ar.rules).toHaveLength(3);
    }
    for (const c of drawn) {
      expect(findCharacterWorld(c.worldId)?.name).toBe(c.city);
      expect(c.openingLine?.length).toBeGreaterThan(30);
      expect(c.language).toBe('English');
      expect(c.isAi).toBe(true);
    }
  });

  it('does not retain the old Korean setting in the current profiles', () => {
    for (const character of characters) {
      expect(JSON.stringify(character)).not.toMatch(/Seoul|South Korea|Korean/);
    }
    expect(findCharacter('unknown')).toBeUndefined();
  });
});
