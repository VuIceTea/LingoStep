import { ConflictException, ForbiddenException, Injectable, NotFoundException, } from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLessonDto } from './dto/create-lesson.dto.js';

const summary = {
  id: true,
  course_id: true,
  position: true,
  title: true,
  is_required: true,
} satisfies Prisma.LessonSelect;

const adminSummary = {
  ...summary,
  created_at: true,
  updated_at: true,
} satisfies Prisma.LessonSelect;

const detail = {
  ...summary,
  content_md: true,
  media_id: true,
  practice_test_id: true,
} satisfies Prisma.LessonSelect;

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) { }

  private withCourseAccess<T>(
    userId: string,
    courseId: string,
    read: (lessons: Prisma.TransactionClient['lesson']) => Promise<T>,
  ) {
    // Check access and read content from the same database snapshot.
    return this.prisma.$transaction(
      async (tx) => {
        if (!(await this.enrollments.hasAccess(userId, courseId, tx))) {
          throw new ForbiddenException('Bạn không có quyền học khóa học này.');
        }
        return read(tx.lesson);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  findAll(userId: string, courseId: string) {
    return this.withCourseAccess(userId, courseId, (lessons) =>
      lessons.findMany({
        where: { course_id: courseId },
        select: summary,
        orderBy: { position: 'asc' },
      }),
    );
  }

  async findAllForAdmin(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        lessions: { select: adminSummary, orderBy: { position: 'asc' } },
      },
    });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
    return course.lessions;
  }

  findOne(userId: string, courseId: string, lessonId: string) {
    return this.withCourseAccess(userId, courseId, (lessons) =>
      this.getLesson(courseId, lessonId, detail, lessons),
    );
  }

  findOneForAdmin(courseId: string, lessonId: string) {
    return this.getLesson(courseId, lessonId, { ...detail, ...adminSummary });
  }

  private async getLesson<T extends Prisma.LessonSelect>(
    courseId: string,
    lessonId: string,
    select: T,
    lessons: Prisma.TransactionClient['lesson'] = this.prisma.lesson,
  ) {
    const lesson = await lessons.findUnique({
      where: { id_course_id: { id: lessonId, course_id: courseId } },
      select,
    });
    if (!lesson)
      throw new NotFoundException('Không tìm thấy bài học trong khóa học này.');
    return lesson;
  }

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
