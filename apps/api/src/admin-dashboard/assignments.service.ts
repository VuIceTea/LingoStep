import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { grants } from './dto/permissions.dto.js';
import { scopeKeys, type AssignmentInput } from './dto/assignments.dto.js';
@Injectable()
export class AssignmentsService {
  constructor(private db: PrismaService) {}
  async list() {
    const latest = await this.db.permissionRevision.findFirst({
      orderBy: { id: 'desc' },
      select: { grants: true },
    });
    const courses = await this.db.course.findMany({
      select: {
        id: true,
        title: true,
        _count: {
          select: {
            lessions: true,
            enrollments: { where: { status: { in: ['active', 'completed'] } } },
          },
        },
      },
      orderBy: { title: 'asc' },
    });
    const teachers = await this.db.user.findMany({
      where: { roles: { some: { role: 'teacher' } } },
      select: { id: true, display_name: true, status: true },
      orderBy: { display_name: 'asc' },
    });
    const rows = await this.db.courseAssignment.findMany({
      orderBy: { teacher_id: 'asc' },
    });
    const history = await this.db.assignmentEvent.findMany({
      orderBy: { id: 'desc' },
      take: 100,
    });
    return {
      courses,
      teachers,
      rows,
      history,
      allowed: scopeKeys.filter((k) =>
        grants(latest?.grants).teacher.includes(k),
      ),
    };
  }
  async save(me: CurrentAccount, d: AssignmentInput) {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM courses WHERE id=${d.course}::uuid FOR UPDATE`;
      const c = await tx.course.findUnique({
        where: { id: d.course },
        select: { title: true },
      });
      const t = await tx.user.findFirst({
        where: { id: d.teacher, roles: { some: { role: 'teacher' } } },
        select: { display_name: true, status: true },
      });
      if (!c || !t) throw new NotFoundException();
      const pair = { course_id: d.course, teacher_id: d.teacher };
      const prev = await tx.courseAssignment.findUnique({
        where: { course_id_teacher_id: pair },
      });
      if (prev?.revision !== d.revision) throw new ConflictException();
      if (d.action === 'remove')
        await tx.courseAssignment.delete({
          where: { course_id_teacher_id: pair },
        });
      else {
        const policy = await tx.permissionRevision.findFirst({
          orderBy: { id: 'desc' },
          select: { grants: true },
        });
        if (
          t.status !== 'active' ||
          d.rights.some((k) => !grants(policy?.grants).teacher.includes(k))
        )
          throw new BadRequestException();
        if (
          d.duty === 'lead' &&
          (await tx.courseAssignment.findFirst({
            where: {
              course_id: d.course,
              duty: 'lead',
              teacher_id: { not: d.teacher },
            },
          }))
        )
          throw new ConflictException();
        const data = { duty: d.duty, rights: d.rights, revision: randomUUID() };
        await tx.courseAssignment.upsert({
          where: { course_id_teacher_id: pair },
          create: { ...pair, ...data },
          update: data,
        });
      }
      await tx.assignmentEvent.create({
        data: {
          ...pair,
          actor_id: me.id,
          actor: me.displayName,
          course: c.title,
          teacher: t.display_name,
          action: d.action === 'remove' ? 'remove' : prev ? 'edit' : 'create',
          detail: {
            before: prev ? { duty: prev.duty, rights: prev.rights } : null,
            after:
              d.action === 'save' ? { duty: d.duty, rights: d.rights } : null,
          },
        },
      });
    });
    return this.list();
  }
  progress(course_id: string, teacher_id: string) {
    return this.db.enrollment.findMany({
      where: {
        course_id,
        status: { in: ['active', 'completed'] },
        course: {
          assignments: {
            some: {
              teacher_id,
              rights: { hasEvery: ['course.read', 'course.progress'] },
            },
          },
        },
      },
      select: {
        id: true,
        user: { select: { display_name: true } },
        _count: {
          select: { lessonProgresses: { where: { status: 'completed' } } },
        },
      },
    });
  }
}
