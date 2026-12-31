import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { List, Add, Update } from './dto/users.dto.js';
function conflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  )
    throw new ConflictException('Email đã được đăng ký.');
  throw error;
}
export function checkSelf(me: string, id: string, d: Update) {
  if (
    me === id &&
    (d.action === 'lock' ||
      (d.action === 'roles' && !d.roles.includes('admin')))
  )
    throw new ForbiddenException();
}
@Injectable()
export class AdminUsersService {
  constructor(
    private db: PrismaService,
    private hasher: PasswordHasher,
  ) {}
  async list(me: string, q: List) {
    const where: Prisma.Sql[] = [Prisma.sql`TRUE`];
    if (q.q) {
      const term = q.q
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replaceAll('đ', 'd');
      where.push(
        Prisma.sql`strpos(lower(translate(regexp_replace(normalize(u.display_name,NFD),'[\u0300-\u036f]','','g'),'Đđ','Dd')),${term})>0 OR strpos(lower(u.email),${term})>0 OR strpos('ls'||replace(u.id::text,'-',''),${term.replaceAll('-', '') || term})>0 OR u.id::text=${term}`,
      );
    }
    if (q.role)
      where.push(
        Prisma.sql`EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=u.id AND r.role=${q.role})`,
      );
    if (q.status)
      where.push(
        Prisma.sql`(CASE WHEN u.status<>'active' THEN 'locked' WHEN u.email_verified_at IS NULL THEN 'pending' ELSE 'active' END)=${q.status}`,
      );
    if (q.email)
      where.push(
        Prisma.sql`(u.email_verified_at IS NOT NULL)=${q.email === 'verified'}`,
      );
    const filter = Prisma.join(
      where.map((w) => Prisma.sql`(${w})`),
      ' AND ',
    );
    const field =
      q.sort === 'name'
        ? Prisma.sql`lower(u.display_name)`
        : Prisma.sql`u.created_at`;
    const dir = q.order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return this.db.$transaction(
      async (tx) => {
        const [counts] = await tx.$queryRaw<
          {
            all: number;
            active: number;
            pending: number;
            locked: number;
            total: number;
          }[]
        >`SELECT count(*)::int AS "all", (count(*) FILTER(WHERE status='active' AND email_verified_at IS NOT NULL))::int active,(count(*) FILTER(WHERE status='active' AND email_verified_at IS NULL))::int pending,(count(*) FILTER(WHERE status<>'active'))::int locked,(count(*) FILTER(WHERE ${filter}))::int total FROM users u`;
        const ids = await tx.$queryRaw<
          { id: string }[]
        >`SELECT u.id FROM users u WHERE ${filter} ORDER BY ${field} ${dir},u.id LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`;
        const rows = await tx.user.findMany({
          where: { id: { in: ids.map((x) => x.id) } },
          select: {
            id: true,
            display_name: true,
            email: true,
            email_verified_at: true,
            created_at: true,
            status: true,
            lock_reason: true,
            roles: { select: { role: true } },
            sessions: {
              orderBy: { created_at: 'desc' },
              take: 1,
              select: { created_at: true },
            },
            _count: {
              select: {
                enrollments: true,
                attempts: true,
                socialIdentities: true,
              },
            },
          },
        });
        const index = new Map(rows.map((u) => [u.id, u]));
        return {
          me,
          counts,
          items: ids.map(({ id }) => {
            const u = index.get(id)!;
            return {
              id,
              code: 'LS' + id.slice(0, 8).toUpperCase(),
              name: u.display_name,
              email: u.email,
              verified: !!u.email_verified_at,
              locked: u.status !== 'active',
              reason: u.lock_reason,
              roles: u.roles.map((r) => r.role).sort(),
              created: u.created_at,
              last: u.sessions[0]?.created_at ?? null,
              courses: u._count.enrollments,
              tests: u._count.attempts,
              social: u._count.socialIdentities > 0,
            };
          }),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async add(d: Add) {
    const password_hash = await this.hasher.hash(d.password);
    return this.db.user
      .create({
        data: {
          display_name: d.displayName,
          email: d.email,
          status: 'active',
          password_hash,
          roles: { create: d.roles.map((role) => ({ role })) },
        },
        select: { id: true },
      })
      .catch(conflict);
  }
  async update(me: string, id: string, d: Update) {
    checkSelf(me, id, d);
    return this.db
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id IN (${id}::uuid,${me}::uuid) ORDER BY id FOR UPDATE`;
        if (
          !(await tx.user.findFirst({
            where: {
              id: me,
              status: 'active',
              roles: { some: { role: 'admin' } },
            },
            select: { id: true },
          }))
        )
          throw new ForbiddenException();
        const user = await tx.user.findUnique({
          where: { id },
          select: {
            email: true,
            status: true,
            _count: { select: { socialIdentities: true } },
          },
        });
        if (!user) throw new NotFoundException();
        const emailChanged = d.action === 'edit' && d.email !== user.email;
        if (emailChanged && user._count.socialIdentities)
          throw new ConflictException('Email liên kết mạng xã hội.');
        if (d.action === 'edit') {
          await tx.user.update({
            where: { id },
            data: {
              display_name: d.displayName,
              email: d.email,
              ...(emailChanged ? { email_verified_at: null } : {}),
            },
          });
        } else if (d.action === 'roles') {
          await tx.userRole.deleteMany({
            where: { user_id: id, role: { notIn: d.roles } },
          });
          await tx.userRole.createMany({
            data: d.roles.map((role) => ({ role, user_id: id })),
            skipDuplicates: true,
          });
        } else {
          if (
            (d.action === 'unlock' && user.status !== 'locked') ||
            (d.action === 'lock' && user.status !== 'active')
          )
            throw new ConflictException();
          await tx.user.update({
            where: { id },
            data:
              d.action === 'lock'
                ? {
                    status: 'locked',
                    lock_reason: d.reason,
                    locked_until: null,
                  }
                : { status: 'active', lock_reason: null, locked_until: null },
          });
        }
        if (emailChanged || d.action === 'lock') {
          await tx.passwordReset.deleteMany({ where: { user_id: id } });
          await tx.emailVerificationToken.deleteMany({
            where: { user_id: id },
          });
        }
        if (emailChanged || d.action === 'lock' || d.action === 'roles')
          await tx.session.updateMany({
            where: { user_id: id, revoked_at: null },
            data: { revoked_at: new Date() },
          });
        return { id };
      })
      .catch(conflict);
  }
}
