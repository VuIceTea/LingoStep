import { z } from 'zod';
import { cursor } from './messages.dto.js';
export const policySchema = z.strictObject({
  policy: z.enum(['everyone', 'following', 'nobody']),
});
export const preferenceSchema = z.strictObject({
  kind: z.enum(['blocked', 'muted']),
  active: z.boolean(),
});
export const reportSchema = z.strictObject({
  message: cursor.optional(),
  reason: z.enum(['spam', 'harassment', 'fraud', 'inappropriate', 'other']),
  details: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .regex(/^[^\x00]+$/),
});
export const reviewSchema = z.strictObject({
  status: z.enum(['resolved', 'dismissed']),
});
export const queueSchema = z.strictObject({
  status: z.enum(['pending', 'resolved', 'dismissed']).default('pending'),
  page: z.coerce.number().int().min(1).max(99999).default(1),
});
export type Policy = z.infer<typeof policySchema>;
export type Preference = z.infer<typeof preferenceSchema>;
export type Report = z.infer<typeof reportSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type Queue = z.infer<typeof queueSchema>;
