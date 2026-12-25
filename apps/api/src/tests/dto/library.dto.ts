import { z } from 'zod';
import { publicTestPage } from './public-test.dto.js';
export const bookmarkSchema = z.strictObject({ saved: z.boolean() });
export type BookmarkDto = z.infer<typeof bookmarkSchema>;
export const libraryPage = publicTestPage.extend({
  data: z.array(
    publicTestPage.shape.data.element.extend({
      skills: z.array(z.string()),
      attempts: z.number().int().nonnegative(),
      sections: z.array(
        z.object({ id: z.uuid(), title: z.string(), skill: z.string() }),
      ),
    }),
  ),
});
export const libraryState = z.object({
  saved: z.array(z.uuid()),
  attempts: z.array(
    z.object({
      id: z.uuid(),
      status: z.string(),
      mode: z.string(),
      started_at: z.iso.datetime(),
      deadline_at: z.iso.datetime().nullable(),
      testVersion: z.object({ test_id: z.uuid(), title_snapshot: z.string() }),
    }),
  ),
});
