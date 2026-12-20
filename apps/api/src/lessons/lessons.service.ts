import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLessonDto } from './dto/create-lesson.dto.js';

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) { }

  async create(courseId: string, dto: CreateLessonDto) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const course = await tx.course.findUnique({
            where: { id: courseId },
            select: { exam_type_id: true },
          });
          if (!course) {
            throw new NotFoundException('Không tìm thấy khóa học.');
          }

          if (dto.mediaId) {
            const media = await tx.mediaAsset.findUnique({
              where: { id: dto.mediaId },
              select: { id: true },
            });
            if (!media) {
              throw new NotFoundException('Không tìm thấy tệp media.');
            }
          }

          if (dto.practiceTestId) {
            const test = await tx.test.findUnique({
              where: { id: dto.practiceTestId, archived_at: null },
              select: { exam_type_id: true },
            });
            if (!test) {
              throw new NotFoundException('Không tìm thấy đề luyện tập đang hoạt động.',);
            }
            if (test.exam_type_id !== course.exam_type_id) {
              throw new ConflictException('Đề luyện tập và khóa học phải cùng loại kỳ thi.',);
            }
          }

          return tx.lesson.create({
            data: {
              course_id: courseId,
              position: dto.position,
              title: dto.title,
              content_md: dto.contentMd,
              media_id: dto.mediaId,
              practice_test_id: dto.practiceTestId,
              is_required: dto.isRequired,
            },
            select: {
              id: true,
              course_id: true,
              position: true,
              title: true,
              content_md: true,
              media_id: true,
              practice_test_id: true,
              is_required: true,
              created_at: true,
              updated_at: true,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Vị trí bài học đã tồn tại trong khóa học này.',);
        }
        if (error.code === 'P2003' || error.code === 'P2034') {
          throw new ConflictException('Dữ liệu liên quan vừa thay đổi. Vui lòng thử lại.',);
        }
      }
      throw error;
    }
  }
}
