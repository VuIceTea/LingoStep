import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';

const message = z.string().trim().min(1).max(1500);
export const submission = z.strictObject({
  courseId: z.uuid(),
  stars: z.int().min(1).max(5),
  body: message,
});
const target = { id: z.int().positive(), revision: z.int().nonnegative() };
export const moderation = z.discriminatedUnion('action', [
  z.strictObject({ ...target, action: z.literal('reply'), reply: message }),
  z.strictObject({
    ...target,
    action: z.literal('status'),
    status: z.enum(['visible', 'hidden']),
  }),
  z.strictObject({ ...target, action: z.literal('delete') }),
]);
const published = { status: 'published', exam_type: { status: 'active' } };
const fields = {
  id: true,
  stars: true,
  body: true,
  reply: true,
  created: true,
  enrollment: {
    select: { course_id: true, user: { select: { display_name: true } } },
  },
};
function format<
  T extends {
    enrollment: { course_id: string; user: { display_name: string } };
  },
>({ enrollment, ...rest }: T) {
  return {
    ...rest,
    courseId: enrollment.course_id,
    name: enrollment.user.display_name,
  };
}
type Item = { status: string; stars: number; reply: string | null };
export function stats(rows: Item[]) {
  const stars = [0, 0, 0, 0, 0];
  let sum = 0,
    count = 0,
    pending = 0,
    unanswered = 0;
  for (const row of rows) {
    if (row.status === 'visible') {
      sum += row.stars;
      count++;
      stars[5 - row.stars]++;
    }
    if (row.status === 'pending') pending++;
    if (row.status !== 'hidden' && !row.reply) unanswered++;
  }
  return {
    total: rows.length,
    pending,
    unanswered,
    stars,
    count,
    average: count ? Math.round((sum * 10) / count) / 10 : null,
  };
}
@Injectable()
export class CourseReviewsService {
  constructor(private db: PrismaService) {}
  async publicList(courseId: string) {
    const rows = await this.db.courseReview.findMany({
      where: {
        status: 'visible',
        enrollment: { course_id: courseId, course: published },
      },
      select: fields,
      orderBy: { id: 'desc' },
    });
    return rows.map(format);
  }
  async submit(user_id: string, input: z.infer<typeof submission>) {
    const { courseId, stars, body } = input;
    return this.db.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.findFirst({
        where: {
          user_id,
          course_id: courseId,
          status: { in: ['active', 'completed'] },
          course: published,
        },
        select: { id: true },
      });
      if (!enrollment) throw new ForbiddenException();
      const result = await tx.courseReview.createMany({
        data: [{ enrollment_id: enrollment.id, stars, body }],
        skipDuplicates: true,
      });
      if (!result.count) throw new ConflictException();
      return { status: 'pending' };
    });
  }
  async list() {
    const [courses, reviews] = await this.db.$transaction([
      this.db.course.findMany({
        select: { id: true, title: true },
        orderBy: { title: 'asc' },
      }),
      this.db.courseReview.findMany({
        select: { ...fields, status: true, revision: true },
        orderBy: { id: 'desc' },
      }),
    ]);
    const rows = reviews.map(format);
    const groups = new Map<string, Item[]>();
    for (const row of rows) {
      const group = groups.get(row.courseId) ?? [];
      group.push(row);
      groups.set(row.courseId, group);
    }
    return {
      rows,
      stats: stats(rows),
      courses: courses.map((c) => ({
        ...c,
        stats: stats(groups.get(c.id) ?? []),
      })),
    };
  }
  async moderate(input: z.infer<typeof moderation>) {
    const where = { id: input.id, revision: input.revision };
    const result =
      input.action === 'delete'
        ? await this.db.courseReview.deleteMany({ where })
        : await this.db.courseReview.updateMany({
            where,
            data: {
              revision: { increment: 1 },
              ...(input.action === 'reply'
                ? { reply: input.reply }
                : { status: input.status }),
            },
          });
    if (!result.count) throw new ConflictException();
    return { id: input.id };
  }
}
