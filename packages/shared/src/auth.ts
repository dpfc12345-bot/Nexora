import { z } from 'zod';

export const authUserSchema = z.object({
  id: z.string().min(1),
  email: z.email(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authUserResponseSchema = z.object({ user: authUserSchema });
