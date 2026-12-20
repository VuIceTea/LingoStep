import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class LessonProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) { }

  private async load(
    tx: Prisma.TransactionClient,
    userId: string,
    courseId: string,
  ) {
    const enrollment = await tx.enrollment.findFirst({
      where: { ...this.enrollments.accessibleBy(userId), course_id: courseId },
      select: {
        id: true,
        course_id: true,
        status: true,
        completed_at: true,
        course: {
          select: {
            final_test_id: true,
            lessions: {
              orderBy: { position: 'asc' },
              select: { id: true, is_required: true },
            },
          },
        },
        lessonProgresses: {
          where: { status: 'completed' },
          select: { lesson_id: true, completed_at: true },
        },
      },
    });
    if (!enrollment)
      throw new ForbiddenException('Bạn không có quyền học khóa học này.');
    return enrollment;
  }

  private summarize(
    enrollment: Awaited<ReturnType<LessonProgressService['load']>>,
  ) {
    const done = new Map(
      enrollment.lessonProgresses.map((row) => [
        row.lesson_id,
        row.completed_at,
      ]),
    );
    const lessons = enrollment.course.lessions.map(({ id, is_required }) => ({
      lesson_id: id,
      is_required,
      completed: done.has(id),
      completed_at: done.get(id) ?? null,
    }));
    const required = lessons.filter((l) => l.is_required);
    const counted = required.length ? required : lessons;
    const finished = counted.filter((l) => l.completed).length;
    return {
      course_id: enrollment.course_id,
      status: enrollment.status,
      completed_at: enrollment.completed_at,
      has_final_test: enrollment.course.final_test_id !== null,
      total_lessons: lessons.length,
      completed_lessons: done.size,
      progress_percent: counted.length
        ? Math.floor((finished * 100) / counted.length)
        : 0,
      lessons,
    };
  }

  getProgress(userId: string, courseId: string) {
    return this.prisma.$transaction(
      async (tx) => this.summarize(await this.load(tx, userId, courseId)),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  resume(userId: string, courseId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const enrollment = await tx.enrollment.findFirst({
          where: {
            ...this.enrollments.accessibleBy(userId),
            course_id: courseId,
          },
          select: {
            course_id: true,
            course: {
              select: {
                lessions: {
                  orderBy: { position: 'asc' },
                  select: {
                    id: true,
                    title: true,
                    position: true,
                    is_required: true,
                  },
                },
              },
            },
            lessonProgresses: {
              orderBy: [{ last_viewed_at: 'desc' }, { lesson_id: 'asc' }],
              select: { lesson_id: true, last_viewed_at: true, status: true },
            },
          },
        });
        if (!enrollment)
          throw new ForbiddenException('Bạn không có quyền học khóa học này.');
        const {
          lessonProgresses: history,
          course: { lessions: lessons },
        } = enrollment;
        const latest = history[0];
        const unfinished = history.find((row) => row.status !== 'completed');
        const completed = new Set(
          history
            .filter((row) => row.status === 'completed')
            .map((row) => row.lesson_id),
        );
        const next = unfinished
          ? lessons.find((l) => l.id === unfinished.lesson_id)
          : lessons.find((l) => !completed.has(l.id));
        return {
          course_id: enrollment.course_id,
          last_viewed: latest
            ? {
              lesson_id: latest.lesson_id,
              last_viewed_at: latest.last_viewed_at,
            }
            : null,
          resume_lesson: next ?? null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  view(userId: string, courseId: string, lessonId: string) {
    return this.writeProgress(async (tx) => {
      const enrollment = await tx.enrollment.findFirst({
        where: {
          ...this.enrollments.accessibleBy(userId),
          course_id: courseId,
        },
        select: {
          id: true,
          course: {
            select: {
              lessions: { where: { id: lessonId }, select: { id: true } },
            },
          },
        },
      });
      if (!enrollment)
        throw new ForbiddenException('Bạn không có quyền học khóa học này.');
      if (!enrollment.course.lessions.length)
        throw new NotFoundException('Không tìm thấy bài học trong khóa học này.',);
      const key = { enrollment_id: enrollment.id, lesson_id: lessonId };
      const now = new Date();
      return tx.lessonProgress.upsert({
        where: { enrollment_id_lesson_id: key },
        create: {
          ...key,
          course_id: courseId,
          status: 'in_progress',
          completed_at: null,
          last_viewed_at: now,
        },
        update: { last_viewed_at: now },
        select: { lesson_id: true, last_viewed_at: true },
      });
    });
  }

  complete(userId: string, courseId: string, lessonId: string) {
    return this.writeProgress(async (tx) => {
      const enrollment = await this.load(tx, userId, courseId);
      if (!enrollment.course.lessions.some((l) => l.id === lessonId))
        throw new NotFoundException('Không tìm thấy bài học trong khóa học này.',);
      const now = new Date();
      if (
        !enrollment.lessonProgresses.some((row) => row.lesson_id === lessonId)
      ) {
        const key = { enrollment_id: enrollment.id, lesson_id: lessonId };
        const data = {
          status: 'completed',
          completed_at: now,
          last_viewed_at: now,
        };
        const row = await tx.lessonProgress.upsert({
          where: { enrollment_id_lesson_id: key },
          create: { ...key, course_id: enrollment.course_id, ...data },
          update: data,
          select: { lesson_id: true, completed_at: true },
        });
        enrollment.lessonProgresses.push(row);
      }
      const result = this.summarize(enrollment);
      if (
        result.status === 'active' &&
        result.progress_percent === 100 &&
        !result.has_final_test
      ) {
        await tx.enrollment.update({
          where: { id: enrollment.id, status: 'active' },
          data: { status: 'completed', completed_at: now, updated_at: now },
          select: { id: true },
        });
        result.status = 'completed';
        result.completed_at = now;
      }
      return result;
    });
  }

  private async writeProgress<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002', 'P2003', 'P2025'].includes(error.code)
      ) {
        throw new ConflictException('Tiến độ vừa thay đổi. Vui lòng thử lại.');
      }
      throw error;
    }
  }
}
