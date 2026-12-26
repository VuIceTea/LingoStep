import { Injectable } from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  progressPercent,
  resumeInfo,
  resumeSelect,
} from './course-learning.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) {}

  async myCourses(userId: string) {
    const rows = await this.prisma.enrollment.findMany({
      where: this.enrollments.accessibleBy(userId),
      select: {
        ...resumeSelect,
        status: true,
        enrolled_at: true,
        course: {
          select: {
            ...resumeSelect.course.select,
            title: true,
            slug: true,
            level: true,
            skills: true,
            cover: true,
            final_test_id: true,
            exam_type: { select: { name: true, code: true } },
          },
        },
      },
    });
    return rows
      .map((row) => {
        const resume = resumeInfo(row);
        const done = new Set(
          row.lessonProgresses
            .filter((p) => p.status === 'completed')
            .map((p) => p.lesson_id),
        );
        const { lessions, final_test_id, ...card } = row.course;
        const lessons = lessions.map((l) => ({
          is_required: l.is_required,
          completed: done.has(l.id),
        }));
        return {
          ...card,
          id: row.course_id,
          status: row.status,
          recent_at: resume.last_viewed?.last_viewed_at ?? row.enrolled_at,
          started: !!resume.last_viewed,
          resume_lesson: resume.resume_lesson,
          has_final_test: final_test_id !== null,
          progress_percent: progressPercent(lessons),
          completed: lessons.filter((l) => l.completed).length,
          _count: { lessions: lessons.length },
        };
      })
      .sort(
        (x, y) =>
          y.recent_at.getTime() - x.recent_at.getTime() ||
          x.id.localeCompare(y.id),
      );
  }

  getDashboard(userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const where = this.enrollments.accessibleBy(userId);
        const rows = await tx.enrollment.findMany({
          where,
          select: {
            id: true,
            status: true,
            enrolled_at: true,
            _count: {
              select: { lessonProgresses: { where: { status: 'completed' } } },
            },
            lessonProgresses: {
              orderBy: { last_viewed_at: 'desc' },
              take: 1,
              select: { last_viewed_at: true },
            },
          },
        });
        const completed = rows.filter(
          (row) => row.status === 'completed',
        ).length;
        const totals = {
          total_courses: rows.length,
          active_courses: rows.length - completed,
          completed_courses: completed,
          completed_lessons: rows.reduce(
            (sum, row) => sum + row._count.lessonProgresses,
            0,
          ),
        };
        if (!rows.length) return { ...totals, recent_courses: [] };

        // Load lesson details only for the five most recent enrollments, in one batch.
        const recentIds = rows
          .map((row) => ({
            id: row.id,
            time: (
              row.lessonProgresses[0]?.last_viewed_at ?? row.enrolled_at
            ).getTime(),
          }))
          .sort((a, b) => b.time - a.time || a.id.localeCompare(b.id))
          .slice(0, 5)
          .map((row) => row.id);
        const recent = await tx.enrollment.findMany({
          where: { ...where, id: { in: recentIds } },
          select: {
            ...resumeSelect,
            id: true,
            status: true,
            course: {
              select: {
                ...resumeSelect.course.select,
                title: true,
                slug: true,
              },
            },
          },
        });
        const recent_courses = recent
          .sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id))
          .map((row) => {
            const done = new Set(
              row.lessonProgresses
                .filter((p) => p.status === 'completed')
                .map((p) => p.lesson_id),
            );
            return {
              ...resumeInfo(row),
              title: row.course.title,
              slug: row.course.slug,
              status: row.status,
              progress_percent: progressPercent(
                row.course.lessions.map((l) => ({
                  is_required: l.is_required,
                  completed: done.has(l.id),
                })),
              ),
            };
          });
        return { ...totals, recent_courses };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
