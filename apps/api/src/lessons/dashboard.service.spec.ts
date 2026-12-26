import { expect, it, vi } from 'vitest';
import { DashboardService } from './dashboard.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { EnrollmentsService } from '../enrollments/enrollments.service.js';

function setup(rows: unknown[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const accessibleBy = vi.fn((user_id: string) => ({ user_id }));
  const service = new DashboardService(
    { enrollment: { findMany } } as unknown as PrismaService,
    { accessibleBy } as unknown as EnrollmentsService,
  );
  return { service, findMany };
}
it('only queries accessible enrollments for the student', async () => {
  const { service, findMany } = setup([]);
  expect(await service.myCourses('student')).toEqual([]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { user_id: 'student' } }),
  );
});
it('returns all courses by recency, counting required lessons separately from final assessment', async () => {
  const lesson = {
    id: 'first',
    position: 1,
    is_required: true,
    title: 'First',
  };
  const base = {
    status: 'active',
    enrolled_at: new Date(0),
    course: {
      lessions: [
        lesson,
        { ...lesson, id: 'second', position: 2, is_required: false },
      ],
      final_test_id: 'test',
    },
    lessonProgresses: [],
  };
  const { service } = setup([
    ...Array.from({ length: 6 }, (_, i) => ({ ...base, course_id: String(i) })),
    {
      ...base,
      course_id: 'last',
      lessonProgresses: [
        {
          lesson_id: 'first',
          status: 'completed',
          last_viewed_at: new Date(100),
        },
      ],
    },
  ]);
  const cards = await service.myCourses('student');
  expect(cards).toHaveLength(7);
  expect(cards[0]).toMatchObject({
    id: 'last',
    progress_percent: 100,
    completed: 1,
    status: 'active',
    has_final_test: true,
    resume_lesson: { id: 'second' },
    started: true,
  });
  expect(cards[1]).toMatchObject({
    started: false,
    progress_percent: 0,
    resume_lesson: { id: 'first' },
  });
});
