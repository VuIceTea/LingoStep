import { overviewSchema } from './course-overview.dto.js';
import z from "zod";

export const createCourseSchema = z.strictObject({
    examTypeId: z.uuid(),
    title: z.string().trim().min(5).max(200),
    slug: z.string().trim().toLowerCase().min(3).max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug không hợp lệ.',),
    overview: overviewSchema.optional(),
    price: z.number().int().min(0).max(2147483647).nullable().optional(),
    level: z.number().int().min(1).max(3).nullable().optional(),
    skills: z.array(z.enum(['listening','reading','writing','speaking','vocabulary','grammar'])).max(6).optional(),
    cover: z.enum(['office','listening','foundation','essay','writing','campus','flashcard','login']).or(z.templateLiteral(['cover-', z.uuid()])).nullable().optional(),
    description: z.string().trim().min(10).max(5000),
}).meta({
    example: {
        examTypeId: '401511bf-9ab1-4149-9a4a-cacaa9325a0e',
        title: 'Khóa học TOEIC 650+',
        slug: 'khoa-hoc-toeic-650-plus',
        description: 'Khóa học luyện thi TOEIC từ cơ bản đến nâng cao.',
    }
})

export type CreateCourseDto = z.infer<typeof createCourseSchema>