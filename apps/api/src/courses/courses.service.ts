import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreateCourseDto } from "./dto/create-course.dto.js";
import { ExamTypeStatus } from "../common/enums/exam-type-status.enum.js";
import { CourseStatus } from "../common/enums/course-status.enum.js";
import { Prisma } from "../generated/prisma/client.js";
import type { UpdateCourseDto } from "./dto/update-course.dto.js";
import type { UpdateCourseStatusDto } from "./dto/update-course-status.dto.js";
import type { QueryAdminCourseDto, QueryCourseDto } from "./dto/query-course.dto.js";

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
                    overview: dto.overview,
                    price: dto.price, level: dto.level, skills: dto.skills, cover: dto.cover,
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

    async findAll(query: QueryCourseDto, catalog = false) {
        const { page, limit } = query;
        const skip = (page - 1) * limit;
        const where = this.buildPublicCourseWhere(query);
        const [data, total] = await this.prisma.$transaction([
            this.prisma.course.findMany({
                where,
                skip,
                take: limit,
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    description: true,
                    ...(catalog ? {
                        price: true, level: true, skills: true, cover: true,
                        _count: { select: { lessions: true } },
                    } : {}),
                    exam_type: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                        }
                    }
                },
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'asc' }
                ]
            }),
            this.prisma.course.count({ where })
        ],
            {
                isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
            }
        )
        return {
            data,
            meta: this.buildPaginationMeta(page, limit, total),
        }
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
                overview: true, cover: true, level: true, price: true, skills: true,
                lessions: {
                    orderBy: { position: 'asc' },
                    select: { id: true, title: true, position: true },
                },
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

    async findAllForAdmin(query: QueryAdminCourseDto, teacher_id?:string) {
        const { page, limit } = query;
        const skip = (page - 1) * limit;
        const where = this.buildAdminCourseWhere(query);
        if(teacher_id)where.assignments={some:{teacher_id,rights:{has:'course.read'}}};
        const [data, total] = await this.prisma.$transaction([
            this.prisma.course.findMany({
                where,
                skip,
                take: limit,
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    description: true,
                    cover: true, level: true, price: true,
                    _count: { select: { lessions: true, enrollments: true } },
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
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'asc' },
                ]
            }),
            this.prisma.course.count({ where })
        ],
            {
                isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead
            })
        return {
            data,
            meta: this.buildPaginationMeta(page, limit, total)
        }
    }

    async findOneForAdmin(id: string) {
        const course = await this.prisma.course.findUnique({
            where: { id },
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                overview: true, cover: true, level: true, price: true, skills: true,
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
                    overview: dto.overview,
                    price: dto.price, level: dto.level, skills: dto.skills, cover: dto.cover,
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

    private buildCourseWhere(query: QueryCourseDto): Prisma.CourseWhereInput {
        const where: Prisma.CourseWhereInput = {};
        if (query.examTypeId) {
            where.exam_type_id = query.examTypeId;
        }
        if (query.search) {
            const keyword = query.search.replace(/[\\%_]/g, '\\$&');
            where.OR = [
                {
                    title: {
                        contains: keyword,
                        mode: 'insensitive',
                    },
                },
                {
                    slug: {
                        contains: keyword,
                        mode: 'insensitive',
                    },
                },
            ];
        }
        return where;
    }

    private buildPublicCourseWhere(query: QueryCourseDto): Prisma.CourseWhereInput {
        const where = this.buildCourseWhere(query);
        where.status = CourseStatus.PUBLISHED;
        where.exam_type = { status: ExamTypeStatus.ACTIVE };
        return where;
    }

    private buildAdminCourseWhere(query: QueryAdminCourseDto): Prisma.CourseWhereInput {
        const where = this.buildCourseWhere(query);
        if (query.status) {
            where.status = query.status;
        }
        if (query.ownerId) {
            where.owner_id = query.ownerId;
        }
        return where;
    }

    private buildPaginationMeta(page: number, limit: number, total: number) {
        const totalPages = Math.ceil(total / limit);
        return {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
        }
    }
}