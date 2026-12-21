import { CUSTOM_CHARACTER_PREFIX, localizeCharacter, worldCopy, type CreatorState, type CustomCharacter } from '@nexora/shared';
import { findCharacter, findWorld as findCharacterWorld } from '../../content/state';
import { isUserWorldId, userWorldFor, type WorldAccess } from '../../worlds/cache';
import { advanceCreatorState, castLines, pickLore, pickWorldTerms, profileLines, scenarioLines, stateLines, styleDirectives, traitDirectives } from '@nexora/prompt-rules';
import type { CharacterPersona } from '../types';

/** 이번 턴 정보: 키워드북은 최근 대화에 키워드가 나올 때만, 서사는 채팅방에서 고른 것 */
export interface PersonaContext {
  /** 사용자 마지막 말 + 직전 답장 */
  recentText?: string;
  scenarioId?: string;
  /** 상태창·이번 답장의 이벤트 (creatorTurn 이 만든 줄) */
  state?: string[];
  /**
   * 사용자가 만든 세계관을 어디까지 쓰나. 'own' = 앱이 설정을 직접 보낸 내 캐릭터 (심사 전인 내 세계관도 씀),
   * 'public'(기본) = 다른 사람도 대화하는 공개 캐릭터 (승인된 세계관만).
   */
  worldAccess?: WorldAccess;
  /** 레고식 조립: 이 채팅방에서 고른 세계관 (라우트가 playableWorldId 로 확인한 값). 있으면 캐릭터의 원래 세계관 대신 쓴다 */
  worldId?: string;
}

type PersonaWorld = NonNullable<CharacterPersona['world']>;
/** 캐릭터의 세계관: 운영팀 기본 세계관 또는 사용자가 만든 세계관(uw-…) */
function worldOf(worldId: string | undefined, locale: string | undefined, access: WorldAccess, recentText?: string): PersonaWorld | undefined {
  if (isUserWorldId(worldId)) {
    const u = userWorldFor(worldId, access);
    if (!u) return undefined;
    return {
      name: u.name, genre: u.genre,
      setting: [u.era, u.place].filter(Boolean).join(' — '),
      premise: u.premise ?? '', rules: u.rules ?? [],
      ...(u.groups?.length ? { groups: u.groups.map((g) => `${g.name}: ${g.about}`) } : {}),
      ...(u.narration ? { narration: u.narration } : {}),
      ...(u.tone ? { tone: u.tone } : {}),
      ...(u.places?.length ? { places: u.places.map((p) => `${p.name}: ${p.about}`) } : {}),
      ...(u.history ? { history: u.history } : {}),
      ...(u.powers ? { powers: u.powers } : {}),
      ...(u.society ? { society: u.society } : {}),
      ...(() => { const terms = pickWorldTerms(u.terms, recentText); return terms.length ? { terms } : {}; })(),
      ...(u.hooks?.length ? { hooks: u.hooks } : {}),
      ...(u.avoid?.length ? { avoid: u.avoid } : {}),
      userMade: true,
    };
  }
  const w = worldId ? findCharacterWorld(worldId) : undefined;
  if (!w) return undefined;
  const t = worldCopy(w, locale === 'ko' || locale === 'ja' || locale === 'zh' || locale === 'ar' ? locale : 'en');
  return { name: t.name, genre: t.genre, setting: t.setting, premise: t.premise, rules: t.rules };
}

/**
 * Professional 상태창: 이번 사용자 메시지로 값을 계산하고 프롬프트 줄을 만든다 (변수·이벤트가 없으면 undefined).
 * 새 값은 답장과 함께 앱으로 돌려준다.
 */
export function creatorTurn(
  custom: CustomCharacter | undefined,
  prev: CreatorState | undefined,
  messages: { role: string; content: string }[],
  scenarioId?: string,
): { state: CreatorState; lines: string[]; ended: boolean; due: string[] } | undefined {
  if (!custom) return undefined;
  const scenario = custom.scenarios?.find((s) => s.id === scenarioId) ?? custom.scenarios?.[0];
  const episode = scenario?.endWhen ? { id: scenario.id, endWhen: scenario.endWhen, ...(scenario.ending ? { ending: scenario.ending } : {}) } : undefined;
  if (!custom.variables?.length && !custom.events?.length && !episode) return undefined;
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const { state, due, ended } = advanceCreatorState(custom.variables, custom.events, prev, lastUser, episode);
  return { state, lines: stateLines(custom.variables, state, due, custom.name, ended ? { ...(scenario?.ending ? { ending: scenario.ending } : {}) } : undefined), ended, due: due.map((e) => e.id) };
}

/** 크리에이터 '창의성' → 이 대화의 temperature (보통이면 서버 설정 그대로) */
export function creativityOptions(custom: CustomCharacter | undefined): { temperature?: number } {
  const c = custom?.model?.creativity;
  return c === 'low' ? { temperature: 0.6 } : c === 'high' ? { temperature: 1.05 } : {};
}

/** 대화 목록 → 키워드북 검사용 최근 글 */
export const recentTextOf = (messages: { role: string; content: string }[]) =>
  messages.slice(-2).map((m) => m.content).join('\n');

/**
 * 캐릭터 카탈로그(discovery/catalog) → 대화 엔진용 페르소나.
 * 캐릭터·세계관을 추가할 때는 카탈로그에 설명만 넣으면 여기서 자동으로 반영된다.
 * 알 수 없는 ID면 undefined (기본 동반자로 대화).
 */
export function characterPersona(
  characterId: string | undefined,
  locale?: string,
  custom?: CustomCharacter,
  context?: PersonaContext,
): CharacterPersona | undefined {
  if (!characterId) return undefined;
  if (characterId.startsWith(CUSTOM_CHARACTER_PREFIX)) return custom ? customPersona(characterId, custom, locale, context) : undefined;
  const raw = findCharacter(characterId);
  if (!raw) return undefined;
  // 한국어 대화는 한국어 설명을 넘겨 이름·지명 표기를 화면과 맞춘다 (예: 잭스 카터, 네온 하버).
  const c = localizeCharacter(raw, locale ?? 'en');
  // 채팅방에서 고른 세계관이 있으면 그 세계관의 사람으로 (없으면 원래 세계관)
  const swapped = !!context?.worldId && context.worldId !== raw.worldId;
  const picked = worldOf(context?.worldId ?? raw.worldId, locale, 'own', context?.recentText);
  const world = picked && swapped ? { ...picked, swapped: true } : picked;
  const w = world;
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
    ...(world ? { world } : {}),
  };
}

/**
 * 사용자가 스튜디오에서 만든 캐릭터 → 페르소나. 입력은 스키마에서 한 줄·길이 제한을 거친 값이며,
 * 캐릭터 '설명'으로만 쓰인다. 정직성·안전 규칙은 composer 가 항상 서버 쪽 문구로 덧붙인다.
 */
function customPersona(id: string, c: CustomCharacter, locale?: string, context?: PersonaContext): CharacterPersona {
  const pickedWorld = context?.worldId ? worldOf(context.worldId, locale, 'own', context.recentText) : worldOf(c.worldId, locale, context?.worldAccess ?? 'public', context?.recentText);
  const world = pickedWorld && context?.worldId && context.worldId !== c.worldId ? { ...pickedWorld, swapped: true } : pickedWorld;
  // 서사: 채팅방에서 고른 것, 없으면 첫 번째. 서사의 첫 장면이 있으면 그것이 첫 대사를 대신한다.
  const scenario = c.scenarios?.find((s) => s.id === context?.scenarioId) ?? c.scenarios?.[0];
  const openingLine = scenario?.opening || c.openingLine;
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
    ...(openingLine ? { openingLine } : {}),
    ...(c.backstory ? { backstory: c.backstory } : {}),
    ...(c.sampleLines?.length ? { sampleLines: c.sampleLines } : {}),
    ...(c.neverDo?.length ? { neverDo: c.neverDo } : {}),
    creator: {
      profile: profileLines(c, c.name),
      directives: [...traitDirectives(c.traits), ...styleDirectives(c.style, c.name)],
      scenario: scenarioLines(scenario),
      lore: pickLore(c.keywordBook, context?.recentText ?? ''),
      ...(c.cast?.length ? { cast: castLines(c.cast, c.name) } : {}),
      ...(context?.state?.length ? { state: context.state } : {}),
      ...(c.style?.narration ? { narration: c.style.narration } : {}),
    },
    ...(world ? { world } : {}),
  };
}
