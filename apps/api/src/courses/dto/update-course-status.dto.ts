import z from "zod";
import { CourseStatus } from "../../common/enums/course-status.enum.js";

export const updateCourseStatusSchema = z.strictObject({
    status: z.enum(CourseStatus),
}).meta({
    example: {
        status: CourseStatus.PUBLISHED
    }
})

export type UpdateCourseStatusDto = z.infer<typeof updateCourseStatusSchema>;