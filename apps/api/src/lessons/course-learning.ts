import type { Prisma } from '../generated/prisma/client.js';

export const resumeSelect = {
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
} satisfies Prisma.EnrollmentSelect;

type ResumeEnrollment = Prisma.EnrollmentGetPayload<{ select: typeof resumeSelect; }>;

export function resumeInfo(enrollment: ResumeEnrollment) {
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
}

export function progressPercent(lessons: readonly { is_required: boolean; completed: boolean }[]) {
  const required = lessons.filter((l) => l.is_required);
  const counted = required.length ? required : lessons;
  const finished = counted.filter((l) => l.completed).length;
  return counted.length ? Math.floor((finished * 100) / counted.length) : 0;
}
