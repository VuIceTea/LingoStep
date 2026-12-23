import { z } from 'zod';

export const emailVerificationRequestResponse = z.object({
  status: z.enum(['verification_sent', 'already_verified']),
  retry_after_seconds: z.number().int().nonnegative(),
});
export const emailVerificationResponse = z.object({
  emailVerified: z.literal(true),
  emailVerifiedAt: z.iso.datetime(),
});
