import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  groups,
  rules,
  roles,
  grants,
  type PermissionInput,
} from './dto/permissions.dto.js';
@Injectable()
export class PermissionsService {
  constructor(private db: PrismaService) {}
  async workspace(me: CurrentAccount) {
    const latest = await this.db.permissionRevision.findFirst({
      orderBy: { id: 'desc' },
      select: { grants: true },
    });
    const allowed = grants(latest?.grants).teacher;
    const sections = Object.entries({
      2: 'course.read',
      3: 'test.read',
      4: 'test.read',
      5: 'bank.edit',
      6: 'cards.manage',
    })
      .filter(([, key]) => allowed.includes(key))
      .map(([i]) => Number(i));
    const assigned = allowed.includes('course.read')
      ? await this.db.courseAssignment.findMany({
          where: { teacher_id: me.id, rights: { has: 'course.read' } },
          select: {
            course_id: true,
            rights: true,
            course: {
              select: { title: true, _count: { select: { lessions: true } } },
            },
          },
        })
      : [];
    return {
      name: me.displayName,
      sections,
      assigned: assigned.map((x) => ({
        id: x.course_id,
        title: x.course.title,
        count: x.course._count.lessions,
        rights: x.rights.filter((k) => allowed.includes(k)),
      })),
    };
  }
  async list() {
    const latest = await this.db.permissionRevision.findFirst({
      orderBy: { id: 'desc' },
    });
    const members = await this.db.userRole.findMany({
      where: { role: { in: [...roles] } },
      select: {
        role: true,
        user: { select: { display_name: true, id: true } },
      },
      orderBy: { user: { display_name: 'asc' } },
    });
    const history = grants(latest?.grants).admin.includes('audit')
      ? await this.db.permissionRevision.findMany({
          take: 50,
          orderBy: { id: 'desc' },
          select: { id: true, name: true, changes: true, created_at: true },
        })
      : [];
    return {
      groups,
      members,
      history,
      revision: latest?.id ?? 0,
      grants: grants(latest?.grants),
    };
  }
  async save(me: CurrentAccount, d: PermissionInput) {
    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE permission_revisions IN SHARE ROW EXCLUSIVE MODE`;
      const latest = await tx.permissionRevision.findFirst({
        orderBy: { id: 'desc' },
      });
      if ((latest?.id ?? 0) !== d.revision) throw new ConflictException();
      const next = grants(latest?.grants);
      const seen = new Set<string>();
      for (const { role, key, enabled } of d.changes) {
        const rule = rules.find((x) => x.key === key),
          k = role + ':' + key;
        if (
          !rule ||
          rule.fixed ||
          !rule.roles.includes(role) ||
          seen.has(k) ||
          next[role].includes(key) === enabled
        )
          throw new BadRequestException();
        seen.add(k);
        next[role] = enabled
          ? [...next[role], key]
          : next[role].filter((x) => x !== key);
      }
      await tx.permissionRevision.create({
        data: {
          actor: me.id,
          name: me.displayName,
          grants: next,
          changes: d.changes,
        },
      });
    });
    return this.list();
  }
}
