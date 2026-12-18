import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreateCourseDto } from "./dto/create-course.dto.js";
import { ExamTypeStatus } from "../common/enums/exam-type-status.enum.js";
import { CourseStatus } from "../common/enums/course-status.enum.js";
import { Prisma } from "../generated/prisma/client.js";
import type { UpdateCourseDto } from "./dto/update-course.dto.js";
import type { UpdateCourseStatusDto } from "./dto/update-course-status.dto.js";

@Injectable()
export class CoursesService {
    constructor(private readonly prisma: PrismaService) { }

    private readonly allowedTransitions: Record<string, CourseStatus[]> = {
        [CourseStatus.DRAFT]: [CourseStatus.PUBLISHED],
        [CourseStatus.PUBLISHED]: [CourseStatus.DRAFT, CourseStatus.ARCHIVED],
        [CourseStatus.ARCHIVED]: [CourseStatus.DRAFT]
    }

    async create(dto: CreateCourseDto, ownerId: string) {
        const examType = await this.prisma.examType.findUnique({
            where: {
                id: dto.examTypeId,
                status: ExamTypeStatus.ACTIVE
            },
            select: {
                id: true
            }
        })
        if (!examType) {
            throw new NotFoundException('Không tìm thấy loại kỳ thi đang hoạt động.')
        }
        try {
            return await this.prisma.course.create({
                data: {
                    exam_type_id: dto.examTypeId,
                    owner_id: ownerId,
                    title: dto.title,
                    slug: dto.slug,
                    description: dto.description,
                    status: CourseStatus.DRAFT,
                },
                select: {
                    id: true,
                    exam_type_id: true,
                    owner_id: true,
                    title: true,
                    slug: true,
                    description: true,
                    status: true,
                    created_at: true,
                    updated_at: true
                }
            })
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ConflictException('Slug khóa học đã tồn tại.')
            }
            throw error;
        }
    }

    async findAll() {
        return await this.prisma.course.findMany({
            where: {
                status: CourseStatus.PUBLISHED,
                exam_type: {
                    status: ExamTypeStatus.ACTIVE,
                }
            },
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                exam_type: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    }
                }
            },
            orderBy: {
                created_at: 'desc'
            }
        })
    }

    async findOne(slug: string) {
        const course = await this.prisma.course.findUnique({
            where: {
                slug,
                status: CourseStatus.PUBLISHED,
                exam_type: {
                    status: ExamTypeStatus.ACTIVE
                }
            },
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                created_at: true,
                updated_at: true,
                exam_type: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    }
                }
            }
        })
        if (!course) {
            throw new NotFoundException('Không tìm thấy khóa học.');
        }
        return course;
    }

    async findAllForAdmin() {
        return this.prisma.course.findMany({
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                status: true,
                created_at: true,
                updated_at: true,
                exam_type: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    }
                },
                owner: {
                    select: {
                        id: true,
                        display_name: true,
                    }
                }
            },
            orderBy: {
                created_at: 'desc'
            }
        })
    }

    async findOneForAdmin(id: string) {
        const course = await this.prisma.course.findUnique({
            where: { id },
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                status: true,
                final_test_id: true,
                min_final_score: true,
                created_at: true,
                updated_at: true,
                exam_type: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                    }
                },
                owner: {
                    select: {
                        id: true,
                        display_name: true,
                        email: true
                    }
                }
            }
        })
        if (!course) {
            throw new NotFoundException('Không tìm thấy khóa học.')
        }
        return course;
    }

    async update(id: string, dto: UpdateCourseDto) {
        try {
            return await this.prisma.course.update({
                where: { id },
                data: {
                    title: dto.title,
                    slug: dto.slug,
                    description: dto.description,
                    updated_at: new Date(),
                },
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    description: true,
                    status: true,
                    created_at: true,
                    updated_at: true,
                }
            })
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError) {
                if (error.code === 'P2002') {
                    throw new ConflictException('Slug khóa học đã tồn tại.')
                }
                if (error.code === 'P2025') {
                    throw new NotFoundException('Không tìm thấy khóa học.')
                }
            }
            throw error;
        }
    }

    async updateStatus(id: string, dto: UpdateCourseStatusDto) {
        const course = await this.prisma.course.findUnique({
            where: { id },
            select: {
                id: true,
                status: true,
                exam_type: {
                    select: {
                        status: true,
                    },
                },
                _count: {
                    select: {
                        lessions: true,
                    },
                },
            },
        });
        if (!course) {
            throw new NotFoundException('Không tìm thấy khóa học.');
        }
        const allowed = this.allowedTransitions[course.status] ?? [];
        if (!allowed.includes(dto.status)) {
            throw new ConflictException('Không thể chuyển sang trạng thái này.');
        }
        if (dto.status === CourseStatus.PUBLISHED) {
            if (course.exam_type.status !== ExamTypeStatus.ACTIVE) {
                throw new ConflictException('Loại kỳ thi đã ngừng hoạt động.',);
            }
            if (course._count.lessions === 0) {
                throw new ConflictException('Khóa học phải có ít nhất một bài học.',);
            }
        }
        try {
            return await this.prisma.course.update({
                where: {
                    id,
                    status: course.status,
                    ...(dto.status === CourseStatus.PUBLISHED && {
                        exam_type: { status: ExamTypeStatus.ACTIVE },
                        lessions: { some: {} },
                    }),
                },
                data: {
                    status: dto.status,
                    updated_at: new Date(),
                },
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    status: true,
                    updated_at: true,
                },
            });
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025'
            ) {
                throw new ConflictException('Dữ liệu khóa học đã thay đổi. Vui lòng thử lại.',);
            }
            throw error;
        }
    }
}