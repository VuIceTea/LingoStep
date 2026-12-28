import { z } from 'zod';
export const privacySchema = z.strictObject({
  profile_public: z.boolean(),
  share_courses: z.boolean().optional(),
  share_avatar: z.boolean(),
  share_title: z.boolean(),
  share_stats: z.boolean(),
  share_badges: z.boolean(),
  share_milestones: z.boolean(),
});
export type PrivacyDto = z.infer<typeof privacySchema>;
