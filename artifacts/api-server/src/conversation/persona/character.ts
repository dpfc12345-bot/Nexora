import { CUSTOM_CHARACTER_PREFIX, localizeCharacter, worldCopy, type CustomCharacter } from '@nexora/shared';
import { findCharacter, findWorld as findCharacterWorld } from '../../content/state';
import type { CharacterPersona } from '../types';

/**
 * 캐릭터 카탈로그(discovery/catalog) → 대화 엔진용 페르소나.
 * 캐릭터·세계관을 추가할 때는 카탈로그에 설명만 넣으면 여기서 자동으로 반영된다.
 * 알 수 없는 ID면 undefined (기본 동반자로 대화).
 */
export function characterPersona(
  characterId: string | undefined,
  locale?: string,
  custom?: CustomCharacter,
): CharacterPersona | undefined {
  if (!characterId) return undefined;
  if (characterId.startsWith(CUSTOM_CHARACTER_PREFIX)) return custom ? customPersona(characterId, custom, locale) : undefined;
  const raw = findCharacter(characterId);
  if (!raw) return undefined;
  // 한국어 대화는 한국어 설명을 넘겨 이름·지명 표기를 화면과 맞춘다 (예: 잭스 카터, 네온 하버).
  const c = localizeCharacter(raw, locale ?? 'en');
  const w = findCharacterWorld(raw.worldId);
  const world = w ? worldCopy(w, locale === 'ko' || locale === 'ja' || locale === 'zh' || locale === 'ar' ? locale : 'en') : undefined;
  return {
    id: c.id,
    name: c.name,
    gender: c.gender === 'MALE' ? 'male' : 'female',
    age: c.age,
    occupation: c.occupation,
    home: world ? world.name : `${c.city}, ${c.country}`,
    origin: w
      ? { place: w.name, nativeLanguage: raw.language, fictionalWorld: true }
      : { place: `${raw.city}, ${raw.country}`, nativeLanguage: raw.language },
    bio: c.bio,
    personality: c.personality,
    relationshipStyle: c.relationshipStyle,
    conversationStyle: c.conversationStyle,
    interests: c.interests,
    ...(c.openingLine ? { openingLine: c.openingLine } : {}),
    ...(c.backstory ? { backstory: c.backstory } : {}),
    ...(c.sampleLines?.length ? { sampleLines: c.sampleLines } : {}),
    ...(c.neverDo?.length ? { neverDo: c.neverDo } : {}),
    ...(world
      ? {
          world: {
            name: world.name,
            genre: world.genre,
            setting: world.setting,
            premise: world.premise,
            rules: world.rules,
          },
        }
      : {}),
  };
}

/**
 * 사용자가 스튜디오에서 만든 캐릭터 → 페르소나. 입력은 스키마에서 한 줄·길이 제한을 거친 값이며,
 * 캐릭터 '설명'으로만 쓰인다. 정직성·안전 규칙은 composer 가 항상 서버 쪽 문구로 덧붙인다.
 */
function customPersona(id: string, c: CustomCharacter, locale?: string): CharacterPersona {
  const w = c.worldId ? findCharacterWorld(c.worldId) : undefined;
  const world = w ? worldCopy(w, locale === 'ko' || locale === 'ja' || locale === 'zh' || locale === 'ar' ? locale : 'en') : undefined;
  return {
    id,
    userMade: true,
    name: c.name,
    gender: c.gender === 'MALE' ? 'male' : 'female',
    age: c.age,
    occupation: c.occupation || '—',
    home: world ? world.name : '—',
    bio: [c.bio || c.personality, c.lookPrompt ? `Appearance: ${c.lookPrompt}` : ''].filter(Boolean).join(' '),
    personality: c.personality,
    relationshipStyle: '',
    conversationStyle: '',
    interests: [],
    ...(c.openingLine ? { openingLine: c.openingLine } : {}),
    ...(world ? { world: { name: world.name, genre: world.genre, setting: world.setting, premise: world.premise, rules: world.rules } } : {}),
  };
}
