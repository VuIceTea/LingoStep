import { z } from 'zod';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums/role.enum.js';
import { ROLES_KEY } from '../decorators/role.decorator.js';
import type { CurrentAccount } from '../../auth/jwt-auth.provider.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { grants, rules } from '../../admin-dashboard/dto/permissions.dto.js';

// Use Nest route templates, never request URLs, to classify protected operations.
export function permissionKeys(
  base: string,
  path: string,
  method: string,
  body: Record<string, unknown>,
): string[] {
  const read = method === 'GET' || method === 'HEAD';
  if (base === 'admin/orders' || base === 'admin/vouchers') return ['orders'];
  if (base === 'admin/enrollments') return ['enrollments'];
  if (base === 'admin/assignments')
    return path.endsWith('progress')
      ? ['course.progress', 'course.read']
      : ['assignments'];
  if (base === 'admin/media')
    return [
      read
        ? 'media.read'
        : method === 'DELETE'
          ? 'media.delete'
          : path === 'reuse'
            ? 'course.edit'
            : 'media.upload',
    ];
  if (base === 'admin/users')
    return [
      read
        ? 'users.read'
        : ['lock', 'unlock'].includes(String(body.action))
          ? 'users.lock'
          : 'users.edit',
    ];
  if (base === 'admin/courses') {
    if (path.endsWith('/status'))
      return [body.status === 'archived' ? 'course.archive' : 'course.publish'];
    return [
      read
        ? 'course.read'
        : method === 'POST'
          ? 'course.create'
          : 'course.edit',
    ];
  }
  if (base.startsWith('admin/courses/'))
    return [read ? 'course.read' : 'course.edit'];
  if (base === 'courses/:courseId/content')
    return [
      path.endsWith(':doc')
        ? 'course.study'
        : read
          ? 'course.read'
          : 'course.edit',
    ];
  if (base === 'courses/:courseId/lessons' && path.endsWith('/media-url'))
    return ['course.study', 'media.read'];
  if (base === 'payments/vnpay' || base === 'enrollments' || base.startsWith('courses/:courseId'))
    return ['course.study'];
  if (base.startsWith('admin/question-bank')) return ['bank.edit'];
  if (
    base.startsWith('admin/tests') ||
    base === 'admin/exam-types' ||
    base === 'admin/attempts'
  )
    return [
      read
        ? 'test.read'
        : /\/(publish|archive|restore|status)$/.test(path)
          ? 'test.publish'
          : 'test.edit',
    ];
  if (base.startsWith('teacher/')) return ['grade'];
  if (base === 'test-attempts' || base === 'tests') return ['test.take'];
  if (base === 'admin/flashcards')
    return [body.action === 'remove' ? 'cards.remove' : 'cards.manage'];
  if (base === 'flashcards' || base === 'flashcard-decks')
    return [read || path.endsWith('/review') ? 'cards.study' : 'cards.create'];
  if (base.startsWith('flashcards/')) return ['cards.study'];
  if (base === 'credentials') return ['cert.read'];
  if (base === 'admin/credentials')
    return [read || path.endsWith('/issue') ? 'cert.issue' : 'cert.revoke'];
  if (base === 'admin/notifications' || base === 'admin/push-deliveries')
    return !read && body.audience === 'all'
      ? ['notice.send', 'notice.all']
      : ['notice.send'];
  if (base === 'notifications' || base === 'notifications/devices')
    return ['notice.read'];
  if (base === 'me/dashboard' && path === 'profile') return ['profile.read'];
  if (base === 'me/chat-settings' && path.endsWith('/report'))
    return ['report.submit'];
  if (base === 'admin/audit') return ['audit'];
  if (base === 'admin/sessions') return ['permissions'];
  if (['admin/emails', 'admin/backups', 'admin/storage'].includes(base))
    return ['settings'];
  if (base === 'admin/monitor' && path !== 'security')
    return [path === 'preferences' || path === 'ack' || path === 'check' ? 'settings' : 'dashboard'];
  if (base === 'admin/reviews' || base === 'admin/contacts') return [read ? 'report.read' : 'report.resolve'];
  if (base === 'admin/support') return [read || ['live-ticket','read'].includes(path) ? 'report.read' : 'report.resolve'];
  if (base === 'admin/reports' || base === 'admin/chat-reports')
    return [read ? 'report.read' : 'report.resolve'];
  if (path === 'admin/faq' || path === 'admin/content-pages' || path === 'admin/homepage' || path === 'admin/settings') return ['settings'];
  if (base === 'admin/permissions' && path === 'workspace') return [];
  if(base==='admin/monitor'&&path==='security')return ['permissions'];
  if (base === 'admin/security-policy' || base === 'admin/login-protection') return ['permissions'];
  if (base === 'admin/permissions') return ['permissions'];
  if (base === 'admin/dashboard' || base === 'admin/analytics') return ['dashboard'];
  return [];
}
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private db: PrismaService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true;
    const { user, method, body, params, query } = ctx
      .switchToHttp()
      .getRequest<{
        user?: CurrentAccount;
        params: Record<string, string>;
        query: Record<string, unknown>;
        method: string;
        body?: Record<string, unknown>;
      }>();
    if (!user) throw new UnauthorizedException();
    const base = String(
      Reflect.getMetadata(PATH_METADATA, ctx.getClass()) ?? '',
    );
    const path = String(
      Reflect.getMetadata(PATH_METADATA, ctx.getHandler()) ?? '',
    ).replace(/^\//, '');
    const keys = permissionKeys(base, path, method, body ?? {});
    if (
      base === 'courses/:courseId/content' &&
      path.endsWith(':doc') &&
      user.roles.includes(Role.ADMIN)
    )
      keys.splice(0, 1, 'course.read');
    if (
      base === 'courses/:courseId/content' &&
      path.endsWith(':doc') &&
      !user.roles.includes(Role.ADMIN)
    )
      keys.push('media.read');
    if (base === 'flashcard-media')
      keys.push(
        user.roles.includes(Role.ADMIN) ? 'cards.manage' : 'cards.study',
      );
    if (base === 'admin/media' && path === 'reuse') keys.push('media.read');

    const teacher =
      user.roles.includes(Role.TEACHER) && !user.roles.includes(Role.ADMIN);
    const content = base === 'courses/:courseId/content';
    const doc = content && path.endsWith(':doc');
    const scope =
      teacher &&
      (base === 'admin/courses' ||
        base.startsWith('admin/courses/') ||
        content ||
        base === 'admin/media');
    if (scope && !doc) {
      if (
        base === 'admin/courses' &&
        (method === 'POST' ||
          (method === 'PATCH' &&
            (!path.endsWith('/status') || body?.status !== 'published')))
      )
        throw new ForbiddenException();
      if (
        base.startsWith('admin/courses/') &&
        method !== 'GET' &&
        path !== 'reorder'
      )
        throw new ForbiddenException();
      if (base === 'admin/media' && (path !== 'videos' || method !== 'POST'))
        throw new ForbiddenException();
      if (base === 'admin/media') keys.push('course.edit');
      if (content && method === 'DELETE') keys.push('media.upload');
      if (!keys.includes('course.read')) keys.push('course.read');
    }
    if (teacher && base === 'admin/attempts') throw new ForbiddenException();
    const matches = user.roles.filter((r) => required.includes(r as Role));
    if (!keys.length) {
      if (base.startsWith('admin/') && !(base === 'admin/permissions' && path === 'workspace'))
        throw new ForbiddenException();
      if (!matches.length) throw new ForbiddenException();
      return true;
    }
    const delegated =
      required.includes(Role.ADMIN) &&
      user.roles.includes(Role.TEACHER) &&
      keys.every((k) =>
        rules.some((x) => x.key === k && x.roles.includes('teacher')),
      );
    if (delegated && !user.roles.includes(Role.ADMIN))
      matches.push(Role.TEACHER);
    if (!matches.length) throw new ForbiddenException();
    const row = await this.db.permissionRevision.findFirst({
      orderBy: { id: 'desc' },
      select: { grants: true },
    });
    const allowed = grants(row?.grants);
    if (base === 'admin/dashboard')
      Object.defineProperty(user, 'dashboardGrants', {value: allowed.admin ?? []});
    if (teacher && base.startsWith('teacher/')) keys.push('course.read');
    if (scope && !doc && !keys.every((k) => allowed.teacher?.includes(k)))
      throw new ForbiddenException();
    if (
      scope &&
      base === 'admin/courses' &&
      !path &&
      method === 'GET' &&
      !(await this.db.courseAssignment.findFirst({
        where: { teacher_id: user.id, rights: { has: 'course.read' } },
        select: { teacher_id: true },
      }))
    )
      throw new ForbiddenException();

    if (scope && !(base === 'admin/courses' && !path && method === 'GET')) {
      const id =
        base === 'admin/media' ? query.course : (params.courseId ?? params.id);
      if (typeof id !== 'string' || !z.uuid().safeParse(id))
        throw new ForbiddenException();
      const assigned = await this.db.courseAssignment.findUnique({
        where: { course_id_teacher_id: { course_id: id, teacher_id: user.id } },
      });
      if (
        doc &&
        assigned?.rights.includes('course.read') &&
        allowed.teacher.includes('course.read')
      ) {
        Object.defineProperty(user, 'assignedDocument', { value: true });
        return true;
      }
      if (
        !doc &&
        (!assigned || !keys.every((k) => assigned.rights.includes(k)))
      )
        throw new ForbiddenException();
    }

    if (!matches.some((role) => keys.every((k) => allowed[role]?.includes(k))))
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện thao tác này.',
      );
    return true;
  }
}
