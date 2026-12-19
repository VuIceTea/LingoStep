import z from "zod";
import { CourseStatus } from "../../common/enums/course-status.enum.js";

export const queryCourseSchema = z.strictObject({
    search: z.string().trim().max(150).optional().meta({
        description: 'Tìm kiếm theo tên hoặc slug khóa học',
        example: 'TOEIC',
    }),
    examTypeId: z.uuid().optional().meta({
        description: 'Lọc theo loại kỳ thi',
        example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e',
    }),
    page: z.coerce.number().int().min(1).default(1).meta({
        description: 'Số trang hiện tại',
        example: 1,
    }),
    limit: z.coerce.number().int().min(1).max(100).default(20).meta({
        description: 'Số khóa học mỗi trang',
        example: 20,
    })
})

export type QueryCourseDto = z.infer<typeof queryCourseSchema>

export const queryAdminCourseSchema = queryCourseSchema.extend({
    status: z.enum(CourseStatus).optional().meta({
        description: 'Lọc theo trạng thái khóa học',
        example: CourseStatus.DRAFT,
    }),

    ownerId: z.uuid().optional().meta({
        description: 'Lọc theo người tạo khóa học',
        example: 'b34fe9f2-efaa-4acb-8a48-b1f5be2d4edd',
    }),
});

export type QueryAdminCourseDto = z.infer<typeof queryAdminCourseSchema>;