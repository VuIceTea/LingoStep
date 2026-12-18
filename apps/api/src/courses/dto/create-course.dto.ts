import z from "zod";

export const createCourseSchema = z.strictObject({
    examTypeId: z.uuid(),
    title: z.string().trim().min(5).max(200),
    slug: z.string().trim().toLowerCase().min(3).max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug không hợp lệ.',),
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