import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import type { EnrollmentAction } from './dto/admin-enrollments.dto.js';
const person = { id: true, display_name: true, email: true, status: true };
const eligible = { status: 'active', roles: { some: { role: 'student' } } };
@Injectable()
export class AdminEnrollmentsService {
  constructor(private db: PrismaService) {}
  async list() {
    const [courses, students, rows, history] = await this.db.$transaction(
      [
        this.db.course.findMany({
          orderBy: { title: 'asc' },
          select: {
            id: true,
            title: true,
            status: true,
            exam_type: { select: { status: true } },
            _count: { select: { lessions: true } },
            lessions: { where: { is_required: true }, select: { id: true } },
          },
        }),
        this.db.user.findMany({
          where: eligible,
          orderBy: { display_name: 'asc' },
          select: person,
        }),
        this.db.enrollment.findMany({
          orderBy: { enrolled_at: 'desc' },
          select: {
            id: true,
            course_id: true,
            user: { select: person },
            status: true,
            updated_at: true,
            enrolled_at: true,
            lessonProgresses: {
              where: { status: 'completed' },
              select: { lesson_id: true },
            },
          },
        }),
        this.db.enrollmentEvent.findMany({
          orderBy: { id: 'desc' },
          take: 100,
          select: {
            id: true,
            actor: true,
            course: true,
            student: true,
            created_at: true,
            action: true,
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const required = new Map(
      courses.map((c) => [c.id, new Set(c.lessions.map((l) => l.id))]),
    );
    return {
      students,
      history,
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        total: c._count.lessions,
        required: c.lessions.length,
        open: c.status === 'published' && c.exam_type.status === 'active',
      })),
      rows: rows.map(({ lessonProgresses, ...r }) => {
        const ids = required.get(r.course_id)!;
        return {
          ...r,
          done: ids.size
            ? lessonProgresses.filter((l) => ids.has(l.lesson_id)).length
            : lessonProgresses.length,
        };
      }),
    };
  }
  async detail(id: string) {
    const row = await this.db.enrollment.findUnique({
      where: { id },
      select: {
        course: {
          select: {
            lessions: {
              orderBy: { position: 'asc' },
              select: { id: true, title: true, is_required: true },
            },
          },
        },
        lessonProgresses: {
          select: {
            lesson_id: true,
            status: true,
            last_viewed_at: true,
            completed_at: true,
          },
          orderBy: { last_viewed_at: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException();
    const progress = new Map(row.lessonProgresses.map((p) => [p.lesson_id, p]));
    return {
      last: row.lessonProgresses[0]?.last_viewed_at ?? null,
      lessons: row.course.lessions.map((l) => ({
        ...l,
        progress: progress.get(l.id) ?? null,
      })),
    };
  }
  async save(me: CurrentAccount, d: EnrollmentAction) {
    try {
      await this.db.$transaction(
        async (tx) => {
          const audit = { actor_id: me.id, actor: me.displayName };
          const now = new Date();
          if (d.action === 'cancel') {
            const row = await tx.enrollment.findUnique({
              where: { id: d.id },
              select: {
                course: { select: { title: true } },
                user: { select: { display_name: true } },
              },
            });
            if (!row) throw new NotFoundException();
            const result = await tx.enrollment.updateMany({
              where: {
                id: d.id,
                status: { in: ['active', 'completed'] },
                updated_at: new Date(d.updated),
              },
              data: { status: 'cancelled', updated_at: now },
            });
            if (!result.count) throw new ConflictException();
            await tx.enrollmentEvent.create({
              data: {
                ...audit,
                enrollment_id: d.id,
                action: 'cancel',
                course: row.course.title,
                student: row.user.display_name,
              },
            });
            return;
          }
          const c = await tx.course.findFirst({
            where: {
              id: d.course,
              status: 'published',
              exam_type: { status: 'active' },
            },
            select: { title: true },
          });
          if (!c) throw new BadRequestException();
          const users = await tx.user.findMany({
            where: { ...eligible, id: { in: d.students } },
            select: { id: true, display_name: true },
            orderBy: { id: 'asc' },
          });
          if (users.length !== d.students.length)
            throw new BadRequestException();
          const previous = await tx.enrollment.findMany({
            where: { course_id: d.course, user_id: { in: d.students } },
            select: {
              id: true,
              user_id: true,
              status: true,
              completed_at: true,
            },
          });
          if (previous.some((r) => r.status !== 'cancelled'))
            throw new ConflictException();
          const events = [];
          for (const u of users) {
            const old = previous.find((r) => r.user_id === u.id);
            const row = old
              ? await tx.enrollment.update({
                  where: { id: old.id, status: 'cancelled' },
                  data: {
                    status: old.completed_at ? 'completed' : 'active',
                    updated_at: now,
                  },
                  select: { id: true },
                })
              : await tx.enrollment.create({
                  data: {
                    user_id: u.id,
                    course_id: d.course,
                    status: 'active',
                    enrolled_at: now,
                    updated_at: now,
                    completed_at: null,
                  },
                  select: { id: true },
                });
            events.push({
              ...audit,
              student: u.display_name,
              course: c.title,
              enrollment_id: row.id,
              action: old ? 'restore' : 'enroll',
            });
          }
          await tx.enrollmentEvent.createMany({ data: events });
        },
        { isolationLevel: 'Serializable', timeout: 12000 },
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2025', 'P2034'].includes(e.code)
      )
        throw new ConflictException();
      throw e;
    }
    return { ok: true };
  }
}
