import { z } from 'zod';
import { registerSchema } from '../../auth/dto/register.dto.js';
const role = z.enum(['student', 'teacher', 'admin']);
const roles = z
  .array(role)
  .min(1)
  .max(3)
  .refine((r) => new Set(r).size === r.length);
export const listSchema = z.strictObject({
  q: z
    .string()
    .trim()
    .max(254)
    .regex(/^[^\x00]*$/)
    .default(''),
  role: role.optional(),
  status: z.enum(['active', 'pending', 'locked']).optional(),
  email: z.enum(['verified', 'unverified']).optional(),
  sort: z.enum(['name', 'date']).default('date'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  size: z.coerce.number().int().min(1).max(500).default(8),
});
export const addSchema = registerSchema.extend({ roles });
export const updateSchema = z.discriminatedUnion('action', [
  registerSchema.omit({ password: true }).extend({ action: z.literal('edit') }),
  z.strictObject({ action: z.literal('roles'), roles }),
  z.strictObject({
    action: z.literal('lock'),
    reason: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ action: z.literal('unlock') }),
]);
export type List = z.infer<typeof listSchema>;
export type Add = z.infer<typeof addSchema>;
export type Update = z.infer<typeof updateSchema>;
