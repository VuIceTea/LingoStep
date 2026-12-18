import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreateCourseDto } from "./dto/create-course.dto.js";
import { ExamTypeStatus } from "../common/enums/exam-type-status.enum.js";
import { CourseStatus } from "../common/enums/course-status.enum.js";
import { Prisma } from "../generated/prisma/client.js";

@Injectable()
export class CoursesService {
    constructor(private readonly prisma: PrismaService) { }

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
            return error;
        }
    }
}