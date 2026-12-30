import { z } from 'zod';
export const libraryQuery = z.strictObject({
  search: z
    .string()
    .trim()
    .max(150)
    .optional()
    .meta({ description: 'Tìm theo đường dẫn lưu trữ hoặc MIME type' }),
  kind: z.enum(['image', 'audio', 'video', 'document']).optional(),
  status: z.string().trim().min(1).max(40).optional(),
  uploaderId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type LibraryQuery = z.infer<typeof libraryQuery>;
export const assetSchema = z.object({
  id: z.uuid(),
  uploader_id: z.uuid(),
  object_key: z.string(),
  filename: z.string().nullable(),
  kind: z.string(),
  status: z.string(),
  mime_type: z.string(),
  size_bytes: z.number().int(),
  duration_ms: z.number().int().nullable(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});
export const assetDetail = assetSchema.extend({
  usage: z.object({
    lessons: z.number(),
    documents: z.number(),
    questionGroups: z.number(),
    questions: z.number(),
    attemptAnswers: z.number(),
  }),
});
export const assetPage = z.object({
  data: assetDetail.array(),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
    hasNextPage: z.boolean(),
    hasPreviousPage: z.boolean(),
  }),
});
export const previewSchema = z.object({ url: z.url(), expires_in: z.number() });

export const reuseSchema = z.strictObject({
  lessonId: z.uuid(),
  courseId: z.uuid(),
  previous: z.uuid().nullable(),
  ids: z.array(z.uuid()).min(1).max(21),
});
export type ReuseInput = z.infer<typeof reuseSchema>;
