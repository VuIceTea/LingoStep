import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CourseStatus } from '../common/enums/course-status.enum.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { EnrollmentQueryDto } from './dto/enrollment.dto.js';

const availableCourse = {
  status: CourseStatus.PUBLISHED,
  exam_type: { status: ExamTypeStatus.ACTIVE },
} satisfies Prisma.CourseWhereInput;

const details = {
  id: true,
  course_id: true,
  status: true,
  enrolled_at: true,
  completed_at: true,
  course: { select: { id: true, title: true, slug: true } },
} satisfies Prisma.EnrollmentSelect;

const duplicate = 'Bạn đã đăng ký khóa học này.';

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) { }

  async enroll(userId: string, courseId: string) {
    const key = { user_id: userId, course_id: courseId };
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const course = await tx.course.findUnique({
            where: { id: courseId, ...availableCourse },
            select: { id: true, price:true },
          });
          if (!course) {
            throw new NotFoundException('Khóa học không tồn tại hoặc chưa mở đăng ký.',);
          }
          if ((course.price ?? 0)>0) throw new ConflictException("Vui lòng thanh toán khóa học trước khi ghi danh.");
          const previous = await tx.enrollment.findUnique({
            where: { user_id_course_id: key },
            select: { id: true, status: true },
          });
          if (previous && previous.status !== 'cancelled')
            throw new ConflictException(duplicate);

          // Override the database default for completed_at until the student finishes.
          const now = new Date();
          const data = {
            status: 'active',
            enrolled_at: now,
            updated_at: now,
            completed_at: null,
          };
          if (previous) {
            // Keep the enrollment ID referenced by lesson progress and attempts.
            return tx.enrollment.update({
              where: { id: previous.id, ...key, status: 'cancelled' },
              data,
              select: details,
            });
          }
          return tx.enrollment.create({
            data: { ...key, ...data },
            select: details,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException(duplicate);
        if (error.code === 'P2034' || error.code === 'P2025') {
          throw new ConflictException('Đăng ký vừa thay đổi. Vui lòng thử lại.',);
        }
      }
      throw error;
    }
  }

  accessibleBy(userId: string): Prisma.EnrollmentWhereInput {
    return {
      user_id: userId,
      status: { in: ['active', 'completed'] },
      course: availableCourse,
    };
  }

  async listMine(userId: string, { page, limit }: EnrollmentQueryDto) {
    const where = this.accessibleBy(userId);
    const [data, total] = await this.prisma.$transaction(
      [
        this.prisma.enrollment.findMany({
          where,
          select: details,
          orderBy: [{ enrolled_at: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.enrollment.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const totalPages = Math.ceil(total / limit);
    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async hasAccess(
    userId: string,
    courseId: string,
    db: Pick<Prisma.TransactionClient, 'enrollment'> = this.prisma,
  ): Promise<boolean> {
    const enrollment = await db.enrollment.findFirst({
      where: { ...this.accessibleBy(userId), course_id: courseId },
      select: { id: true },
    });
    return enrollment !== null;
  }

  async cancel(userId: string, courseId: string) {
    const { count } = await this.prisma.enrollment.updateMany({
      where: { user_id: userId, course_id: courseId, status: 'active' },
      data: { status: 'cancelled', updated_at: new Date() },
    });
    if (!count)
      throw new NotFoundException('Không tìm thấy đăng ký đang hoạt động.');
  }
}
