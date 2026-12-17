import { z } from 'zod';
import { Role } from '../../common/enums/role.enum.js';

const id = z.uuid().meta({ example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e' });
const email = z.email().meta({ example: 'mai@example.com' });
const name = z.string().meta({ example: 'Mai Pham' });
const role = z.enum(Role).meta({ example: Role.STUDENT });

export const registeredAccount = z.object({
  id,
  email,
  display_name: name,
  email_verified_at: z.iso.datetime().nullable().meta({ example: null }),
  roles: z.array(z.object({ role })),
});

export const currentAccount = z.object({
  id,
  email,
  displayName: name,
  emailVerified: z.boolean().meta({ example: false }),
  roles: z.array(role),
});

export const tokens = z.object({
  accessToken: z.string().meta({ example: 'example-access-token' }),
  refreshToken: z.string().meta({ example: 'example-refresh-token' }),
  expiresIn: z
    .number()
    .int()
    .meta({
      description: 'Thời hạn của access token tính bằng giây.',
      example: 900,
    }),
});

export const sessions = z.array(
  z.object({
    id,
    created_at: z.iso.datetime().meta({ example: '2026-12-17T08:00:00.000Z' }),
    expires_at: z.iso.datetime().meta({ example: '2026-12-24T08:00:00.000Z' }),
  }),
);
