import { z } from 'zod';
export const analyticsQuery = z.strictObject({
  source:z.enum(['real','sandbox']).optional(),
  period: z.enum(['7', '30', '12m']).default('30'),
  q: z.string().max(200).default(''),
});
export type AnalyticsQuery = z.infer<typeof analyticsQuery>;
export type Daily = {
  day: string;
  lessons: number;
  tests: number;
  revenue: number;
  enrolled: number;
};
export type Summary = {
  title: string;
  enrolled: number;
  completed: number;
  revenue: number;
};
