import { z } from 'zod';
import { registerSchema } from './register.dto.js';
export const profileSchema = registerSchema.pick({ displayName: true }).extend({
  birthday: z.iso
    .date()
    .refine(
      (v) =>
        v >= '1900-01-01' &&
        v <= new Date(Date.now() + 25200000).toISOString().slice(0, 10),
    )
    .nullable(),
  gender: z.enum(['female', 'male', 'other']).nullable(),
  avatar: z
    .string()
    .max(80000)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/)
    .nullable(),
});
export const changeSchema = z.strictObject({
  current: z.string().min(1).max(128),
  password: registerSchema.shape.password,
});
export const revokeSchema = z.strictObject({
  id: z.union([z.uuid(), z.literal('others')]),
});
export type ProfileDto = z.infer<typeof profileSchema>;
export type ChangeDto = z.infer<typeof changeSchema>;
export type RevokeDto = z.infer<typeof revokeSchema>;
