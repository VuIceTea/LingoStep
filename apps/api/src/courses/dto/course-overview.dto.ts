import { z } from 'zod';

const label = z.string().trim().min(1).max(200);
const paragraph = z.string().trim().min(1).max(1500);
export const overviewSchema = z.strictObject({
    durationMinutes: z.number().int().positive().max(100000).optional(),
    goals: z.array(label).max(16).optional(),
    includes: z.array(label).max(12).optional(),
    faq: z.array(z.strictObject({ question: label, answer: paragraph })).max(20).optional(),
    chapters: z.array(z.strictObject({
        title: label,
        lessonCount: z.number().int().positive().max(1000),
    })).max(100).optional(),
    trial: z.strictObject({
        title: label, question: paragraph, answers: z.array(label).min(2).max(6),
        correctIndex: z.number().int().nonnegative(), explanation: paragraph,
    }).refine(t => t.correctIndex < t.answers.length, 'Chỉ số đáp án vượt số lựa chọn').optional(),
});
