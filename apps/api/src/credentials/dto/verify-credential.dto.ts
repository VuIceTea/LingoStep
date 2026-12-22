import { z } from 'zod';

export const credentialCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
