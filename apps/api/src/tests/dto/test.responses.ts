import { z } from 'zod';

export const adminTest = z.object({
  id: z.uuid(),
  exam_type_id: z.uuid(),
  owner_id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  archived_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});
