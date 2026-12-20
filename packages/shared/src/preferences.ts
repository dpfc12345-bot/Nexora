import { z } from 'zod';

export const genderSchema = z.enum(['MALE', 'FEMALE']);
export type Gender = z.infer<typeof genderSchema>;
export const preferencesSchema = z.object({ gender: genderSchema.nullable() }).strict();
export type UserPreferences = z.infer<typeof preferencesSchema>;
