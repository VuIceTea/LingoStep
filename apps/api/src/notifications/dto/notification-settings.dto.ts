import { z } from 'zod';
export const DEFAULT_NOTIFICATION_SETTINGS = {
  enabled: true,
  timeZone: 'UTC',
  reminderTime: '09:00',
  streakWarning: true,
  streakTime: '21:00',
} as const;
const timeZone = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => {
    if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(value)) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Múi giờ không hợp lệ.');
const reminderTime = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Giờ phải có dạng HH:mm.');
const channel = z.strictObject({ inApp: z.boolean(), browser: z.boolean() });
export const channelsSchema = z.strictObject({
  flashcards: channel,
  enrollment: channel,
  lessons: channel,
  tests: channel,
  credentials: channel,
});
export type Channels = z.infer<typeof channelsSchema>;
export const updateNotificationSettingsSchema = z
  .strictObject({
    channels: channelsSchema.optional(),
    enabled: z.boolean().optional(),
    timeZone: timeZone.optional(),
    reminderTime: reminderTime.optional(),
    streakWarning: z.boolean().optional(),
    streakTime: z.string().regex(/^(1[89]|2[0-3]):[0-5][0-9]$/, 'Chọn giờ từ 18:00 đến 23:59.').optional(),
  })
  .refine(
    (v) => Object.values(v).some((x) => x !== undefined),
    'Cần ít nhất một cài đặt.',
  );
export type UpdateNotificationSettingsDto = z.infer<
  typeof updateNotificationSettingsSchema
>;
