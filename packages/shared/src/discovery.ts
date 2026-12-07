import { z } from 'zod';
import { genderSchema } from './preferences';
import { characterWorldIdSchema } from './worlds';

export const swipeActionSchema = z.enum(['LIKE', 'PASS', 'SUPER_LIKE']);
export type SwipeAction = z.infer<typeof swipeActionSchema>;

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
  portrait: z.enum([
    'nora', 'violet', 'teal', 'elias', 'omar',
    'liam', 'noah', 'mateo', 'james', 'theo', 'luca', 'kai', 'arjun', 'daniel', 'ben',
    'ava', 'chloe', 'zoe', 'isabella', 'sophie', 'maya', 'emma', 'aisha', 'lucia',
    'grace', 'ruby', 'nova', 'jax', 'willow', 'rowan', 'skye', 'orion', 'echo', 'atlas',
  ]),
  isAi: z.literal(true),
});

export type AiCharacter = z.infer<typeof aiCharacterSchema>;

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
