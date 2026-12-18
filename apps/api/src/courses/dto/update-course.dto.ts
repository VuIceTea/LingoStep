import z from "zod";
import { createCourseSchema } from "./create-course.dto.js";

export const updateCourseSchema = createCourseSchema
    .omit({
        examTypeId: true
    })
    .partial()
    .refine((dto) => Object.keys(dto).length > 0,
        {
            message: 'Cần cung cấp ít nhất một trường để cập nhật.'
        })
    .meta({
        example: {
            title: 'Khóa học TOEIC 750+',
            slug: 'khoa-hoc-toeic-750-plus'
        }
    })
export type UpdateCourseDto = z.infer<typeof updateCourseSchema>