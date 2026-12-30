import { overviewSchema } from './course-overview.dto.js';
import { z } from 'zod';
import { CourseStatus } from '../../common/enums/course-status.enum.js';
import { paginationMetaSchema } from '../../common/dto/pagination.responses.js';
import { publicExamType } from '../../exam-types/dto/exam-type.responses.js';

export const publicCourse = z.object({
    id: z.uuid().meta({
        example: 'b34fe9f2-efaa-4acb-8a48-b1f5be2d4edd',
    }),

    title: z.string().meta({
        example: 'Khóa học TOEIC 650+',
    }),

    slug: z.string().meta({
        example: 'khoa-hoc-toeic-650-plus',
    }),

    description: z.string().meta({
        example: 'Khóa học luyện thi TOEIC từ cơ bản đến nâng cao.',
    }),

    exam_type: publicExamType,
});

export const adminCourse = publicCourse.extend({
    status: z.enum(CourseStatus).meta({
        example: CourseStatus.DRAFT,
    }),

    created_at: z.iso.datetime().meta({
        example: '2026-12-19T08:00:00.000Z',
    }),

    updated_at: z.iso.datetime().meta({
        example: '2026-12-19T09:00:00.000Z',
    }),

    owner: z.object({
        id: z.uuid().meta({
            example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e',
        }),

        display_name: z.string().meta({
            example: 'Mai Pham',
        }),
    }),
});

export const publicCoursePage = z.object({
    data: z.array(publicCourse),
    meta: paginationMetaSchema,
});

export const adminCoursePage = z.object({
    data: z.array(adminCourse.extend({price:z.number().nullable(),level:z.number().nullable(),cover:z.string().nullable(),_count:z.object({lessions:z.number(),enrollments:z.number()})})),
    meta: paginationMetaSchema,
});
export const catalogPage = publicCoursePage.extend({
    data: z.array(publicCourse.extend({
        price: z.number().nullable(),
        level: z.number().nullable(),
        skills: z.array(z.string()),
        cover: z.string().nullable(),
        _count: z.object({ lessions: z.number() }),
    })),
});

export const courseDetails = publicCourse.extend({
    overview: overviewSchema,
    price: z.number().nullable(), level: z.number().nullable(),
    cover: z.string().nullable(), skills: z.array(z.string()),
    lessions: z.array(z.object({ id: z.uuid(), title: z.string(), position: z.number() })),
    created_at: z.iso.datetime(), updated_at: z.iso.datetime(),
});
