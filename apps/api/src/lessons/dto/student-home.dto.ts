import { z } from 'zod';
import { learningDashboard } from './dashboard.response.js';
export const titleChoiceSchema = z.strictObject({
  tier: z.number().int().min(1).max(6).nullable(),
});
export type TitleChoiceDto = z.infer<typeof titleChoiceSchema>;
export const goalSchema = z.strictObject({
  minutes: z.union([
    z.literal(15),
    z.literal(30),
    z.literal(45),
    z.literal(60),
  ]),
});
export type GoalDto = z.infer<typeof goalSchema>;
export const minuteSchema = z.union([
  z.strictObject({ lessonId: z.uuid() }),
  z.strictObject({ cardId: z.uuid() }),
]);
export type MinuteDto = z.infer<typeof minuteSchema>;
export const studentHome = learningDashboard.extend({
  recent_courses: learningDashboard.shape.recent_courses.element
    .extend({
      exam: z.string(),
      cover: z.string().nullable(),
      total: z.number(),
      completed: z.number(),
      duration: z.number().nullable(),
    })
    .array(),
  due: z.number(),
  goal: z.number(),
  minutes: z.number(),
  streak: z.number(),
  today: z.iso.date(),
  days: z.array(z.iso.date()),
  history: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      date: z.iso.datetime(),
      seconds: z.number(),
      score: z.string().nullable(),
    }),
  ),
});

const count = z.number().int().nonnegative();
export const learningProfile = studentHome.extend({
  selectedTier: titleChoiceSchema.shape.tier,
  level: z.number().int().positive(),
  titles: z.array(z.object({
    name: z.string(), level: z.number().int().positive(),
    tier: z.number().int().positive(), unlocked: z.boolean(),
  })),
  title: z.object({
    name: z.string(),
    tier: z.number().int().positive(),
    next: z.object({ level: z.number().int().positive(), name: z.string() }).nullable(),
  }),
  joined: z.iso.date(),
  attempts: count,
  reviewed_cards: count,
  certificates: count,
  activity: z.array(z.object({ day: z.iso.date(), minutes: count })).length(30),
});
