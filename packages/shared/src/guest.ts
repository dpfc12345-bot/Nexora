import { z } from 'zod';
import { chatContextFields, creatorStateSchema, customCharacterSchema, qaChatRequestSchema } from './qa-chat';

/** Preview allocation, shared across characters, not a paid entitlement. */
export const GUEST_TRIAL_LIMIT = 30;
export const GUEST_TRIAL_TTL_MS = 24 * 60 * 60 * 1000;
export const guestTrialSchema = z.object({
  limit: z.number().int().nonnegative(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  expiresAt: z.iso.datetime(),
});
export type GuestTrial = z.infer<typeof guestTrialSchema>;

export const guestChatRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  requestId: z.string().min(12).max(96).regex(/^[A-Za-z0-9_-]+$/),
  messages: qaChatRequestSchema.shape.messages,
  locale: z.enum(['en', 'ar', 'ko', 'ja', 'zh']).default('en'),
  customCharacter: customCharacterSchema.optional(),
  ...chatContextFields,
}).strict();
export const guestChatResponseSchema = z.object({
  reply: z.string().min(1),
  trial: guestTrialSchema,
  creatorState: creatorStateSchema.optional(),
});
export type GuestChatResponse = z.infer<typeof guestChatResponseSchema>;
