import { z } from 'zod';
export const credentialFilters = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  course: z.uuid().optional(),
  search: z.string().trim().max(180).optional(),
  status: z.enum(['issued', 'revoked']).optional(),
  chain: z
    .enum([
      'anchored',
      'pending',
      'failed',
      'revoked',
      'revoking',
      'unrecorded',
    ])
    .optional(),
});
export type CredentialFilters = z.infer<typeof credentialFilters>;
export type Eligible = {
  id: string;
  name: string;
  email: string;
  course: string;
  final: boolean;
};
