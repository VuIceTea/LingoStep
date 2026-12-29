import { z } from 'zod';
export const dashboardQuery = z.strictObject({
  days: z.enum(['7', '30', '90']).default('7'),
});
export type DashboardQuery = z.infer<typeof dashboardQuery>;
export type Day = {
  date: string;
  lessons: number;
  tests: number;
  students: number;
  courses: number;
  credentials: number;
};
export type CourseSummary = {
  title: string;
  slug: string;
  cover: string | null;
  exam: string;
  count: number;
  completed: number;
  lessons: number;
};
export type Activity = { kind: number; name: string; title: string; at: Date };
export type Distribution = { name: string; count: number };
