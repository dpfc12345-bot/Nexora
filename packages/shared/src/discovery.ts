import { z } from 'zod';
import { genderSchema } from './preferences';
import { characterWorldIdSchema } from './worlds';

export const swipeActionSchema = z.enum(['LIKE', 'PASS', 'SUPER_LIKE']);
export type SwipeAction = z.infer<typeof swipeActionSchema>;

/** 앱에 포함된 캐릭터 이미지 키 (스튜디오 '내가 만들기'도 이 중에서 고른다). */
export const characterPortraitSchema = z.enum([
  'nora', 'violet', 'teal', 'elias', 'omar',
  'liam', 'noah', 'mateo', 'james', 'theo', 'luca', 'kai', 'arjun', 'daniel', 'ben',
  'ava', 'chloe', 'zoe', 'isabella', 'sophie', 'maya', 'emma', 'aisha', 'lucia',
  'grace', 'ruby', 'nova', 'jax', 'willow', 'rowan', 'skye', 'orion', 'echo', 'atlas',
  // 웹툰풍 로맨스 캐릭터
  'lucien', 'kaien', 'dante', 'ezra', 'rian', 'yuna', 'seren', 'mira', 'vega', 'rhea',
  // 만화풍 Her/Him 2차
  'coco', 'noel', 'nyla', 'cassian', 'odette', 'ren', 'nina', 'auden', 'elara', 'silas',
  // 실사풍 서바이벌
  'arin',
  'sohyang',
  'yurim',
]);

/**
 * AI에게만 주는 캐릭터 상세 설정 (앱 화면에는 보내지 않는다).
 * - backstory: 카드 소개보다 자세한 배경·현재 상황
 * - sampleLines: 말투 예시 (그대로 반복하지 않고 목소리만 따라 한다)
 * - neverDo: 이 캐릭터가 절대 하지 않는 것 (이탈 방지)
 */
const personaDetailFields = {
  backstory: z.string().trim().max(2000).optional(),
  sampleLines: z.array(z.string().trim().min(1).max(200)).max(6).optional(),
  neverDo: z.array(z.string().trim().min(1).max(200)).max(8).optional(),
};

export const aiCharacterSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1),
  gender: genderSchema,
  age: z.number().int().min(18),
  city: z.string().min(1),
  country: z.string().min(1),
  occupation: z.string().min(1),
  bio: z.string().min(1),
  interests: z.array(z.string()),
  personality: z.string().min(1),
  relationshipStyle: z.string().min(1),
  conversationStyle: z.string().min(1),
  language: z.string().min(1),
  dialect: z.string().min(1),
  visualStyle: z.enum(['REALISTIC', 'ILLUSTRATED']).optional(),
  worldId: characterWorldIdSchema.optional(),
  openingLine: z.string().min(1).optional(),
  /** 앱에 포함된 기본 이미지 키 (어드민에서 만든 캐릭터는 imageUrl을 쓰고 이 값은 대체용) */
  portrait: z.string().min(1).max(40),
  /** 어드민에서 올린 대표 이미지 (있으면 기본 이미지 대신 사용) */
  imageUrl: z.string().max(500).optional(),
  /** 프로필 영상 (10초 내외, 끝나면 바로 대화로 이어진다) */
  videoUrl: z.string().max(500).optional(),
  isAi: z.literal(true),
  ...personaDetailFields,
  /** 한국어 표시용 설명 (앱 언어가 한국어일 때 화면에 사용). 없으면 영어를 그대로 보여 준다. */
  ko: z
    .object({
      name: z.string().min(1),
      city: z.string().min(1),
      country: z.string().min(1),
      occupation: z.string().min(1),
      bio: z.string().min(1),
      interests: z.array(z.string()),
      personality: z.string().min(1),
      relationshipStyle: z.string().min(1),
      conversationStyle: z.string().min(1),
      language: z.string().min(1),
      openingLine: z.string().min(1).optional(),
      ...personaDetailFields,
    })
    .optional(),
  /** 일본어 표시용 설명 (앱 언어가 일본어일 때 사용). 형식은 ko와 같다. */
  ja: z
    .object({
      name: z.string().min(1),
      city: z.string().min(1),
      country: z.string().min(1),
      occupation: z.string().min(1),
      bio: z.string().min(1),
      interests: z.array(z.string()),
      personality: z.string().min(1),
      relationshipStyle: z.string().min(1),
      conversationStyle: z.string().min(1),
      language: z.string().min(1),
      openingLine: z.string().min(1).optional(),
      ...personaDetailFields,
    })
    .optional(),
  /** 중국어(간체) 표시용 설명 (앱 언어가 중국어일 때 사용). 형식은 ko와 같다. */
  zh: z
    .object({
      name: z.string().min(1),
      city: z.string().min(1),
      country: z.string().min(1),
      occupation: z.string().min(1),
      bio: z.string().min(1),
      interests: z.array(z.string()),
      personality: z.string().min(1),
      relationshipStyle: z.string().min(1),
      conversationStyle: z.string().min(1),
      language: z.string().min(1),
      openingLine: z.string().min(1).optional(),
      ...personaDetailFields,
    })
    .optional(),
  /** 아랍어 표시용 설명 (앱 언어가 아랍어일 때 사용). 형식은 ko와 같다. 대사는 구어(화이트 방언). */
  ar: z
    .object({
      name: z.string().min(1),
      city: z.string().min(1),
      country: z.string().min(1),
      occupation: z.string().min(1),
      bio: z.string().min(1),
      interests: z.array(z.string()),
      personality: z.string().min(1),
      relationshipStyle: z.string().min(1),
      conversationStyle: z.string().min(1),
      language: z.string().min(1),
      openingLine: z.string().min(1).optional(),
      ...personaDetailFields,
    })
    .optional(),
});

export type AiCharacter = z.infer<typeof aiCharacterSchema>;
export type AiCharacterKo = NonNullable<AiCharacter['ko']>;

/** 앱 언어에 맞는 캐릭터 표시 정보 (한국어/일본어/중국어/아랍어 설명이 있으면 바꿔 끼운다). */
export function localizeCharacter(c: AiCharacter, locale: string): AiCharacter {
  const ko = locale === 'ko' ? c.ko : locale === 'ja' ? c.ja : locale === 'zh' ? c.zh : locale === 'ar' ? c.ar : undefined;
  if (!ko) return c;
  return {
    ...c,
    name: ko.name,
    city: ko.city,
    country: ko.country,
    occupation: ko.occupation,
    bio: ko.bio,
    interests: ko.interests,
    personality: ko.personality,
    relationshipStyle: ko.relationshipStyle,
    conversationStyle: ko.conversationStyle,
    language: ko.language,
    ...(ko.openingLine ? { openingLine: ko.openingLine } : {}),
    // AI 상세 설정: 이 언어로 쓴 게 있으면 그걸, 없으면 영어 원문을 쓴다.
    ...(ko.backstory ? { backstory: ko.backstory } : {}),
    ...(ko.sampleLines?.length ? { sampleLines: ko.sampleLines } : {}),
    ...(ko.neverDo?.length ? { neverDo: ko.neverDo } : {}),
  };
}

/** 앱으로 보낼 때: AI 전용 설정(배경 상세·말투 예시·금지 사항)을 뺀다. */
export function publicCharacter(c: AiCharacter): AiCharacter {
  const { backstory: _b, sampleLines: _s, neverDo: _n, ko, ja, zh, ar, ...rest } = c;
  const strip = <T extends { backstory?: string; sampleLines?: string[]; neverDo?: string[] }>(block: T | undefined) => {
    if (!block) return undefined;
    const { backstory: _bb, sampleLines: _ss, neverDo: _nn, ...shown } = block;
    return shown;
  };
  return {
    ...rest,
    ...(ko ? { ko: strip(ko) } : {}),
    ...(ja ? { ja: strip(ja) } : {}),
    ...(zh ? { zh: strip(zh) } : {}),
    ...(ar ? { ar: strip(ar) } : {}),
  } as AiCharacter;
}

export const discoveryResponseSchema = z.object({
  characters: z.array(aiCharacterSchema),
});

export const swipeRequestSchema = z.object({
  action: swipeActionSchema,
});

export const userSwipeResponseSchema = z.object({
  characterId: z.string(),
  action: swipeActionSchema,
  updatedAt: z.string().datetime(),
});
