import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpException,
  Injectable,
  Post,
  Req,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { CurrentUser, PasswordHasher } from '@nestjs/authentication';
import type { Request } from 'express';
import { isIP } from 'node:net';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from './jwt-auth.provider.js';
import { loginInfo } from './login-context.js';
import { securityEvents } from './security-policy.controller.js';
export function canonical(ip: string) {
  if (ip.includes('%') || !isIP(ip)) throw new BadRequestException();
  if (isIP(ip) === 4) return ip;
  const address = new URL('http://[' + ip + ']/').hostname.slice(1, -1);
  if (!address.startsWith('::ffff:')) return address;
  const parts = address.slice(7).split(':');
  return parts.length === 2
    ? parts
        .flatMap((p) => [parseInt(p, 16) >> 8, parseInt(p, 16) & 255])
        .join('.')
    : address;
}
@Injectable()
export class LoginIpGuard implements CanActivate {
  constructor(private db: PrismaService) {}
  async canActivate(ctx: ExecutionContext) {
    const ip = loginInfo(ctx.switchToHttp().getRequest<Request>(), '').login_ip;
    if (
      ip &&
      (await this.db.blockedIp.findUnique({ where: { ip: canonical(ip) } }))
    )
      throw new ForbiddenException('Địa chỉ IP đã bị chặn.');
    return true;
  }
}
type Tx = Prisma.TransactionClient;
async function serialize(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id=${id}::uuid FOR UPDATE`;
}
export async function checkLock(tx: Tx, user_id: string) {
  const lock = await tx.loginLock.findUnique({ where: { user_id } });
  if (lock?.until && lock.until > new Date())
    throw new HttpException('Tài khoản đang tạm khóa.', 423);
}
export async function completeLogin(tx: Tx, user_id: string) {
  await serialize(tx, user_id);
  await checkLock(tx, user_id);
  await tx.loginLock.deleteMany({ where: { user_id } });
}
export async function failedLogin(
  db: PrismaService,
  user_id: string,
  ip: string | null,
) {
  const notice = await db.$transaction(async (tx) => {
    await serialize(tx, user_id);
    const now = new Date(),
      old = await tx.loginLock.findUnique({ where: { user_id } });
    if (old?.until && old.until > now) return;
    const rule = await tx.securityPolicy.findUniqueOrThrow({
      where: { id: 1 },
    });
    const attempts = (old && !old.until ? old.attempts : []).filter(
      (t) => t.getTime() > now.getTime() - 600000,
    );
    attempts.push(now);
    const until =
      attempts.length >= rule.lockThreshold
        ? new Date(now.getTime() + rule.lockMinutes * 60000)
        : null;
    const data = { attempts, until, ip };
    await tx.loginLock.upsert({
      where: { user_id },
      create: { user_id, ...data },
      update: data,
    });
    if (until) {
      const user = await tx.user.findUniqueOrThrow({
        where: { id: user_id },
        select: { email: true },
      });
      return (
        user.email +
        ' · ' +
        attempts.length +
        ' lần sai · Khóa ' +
        rule.lockMinutes +
        ' phút · ' +
        (ip || 'Chưa ghi nhận IP')
      );
    }
  });
  if (notice) securityEvents.emit('notice', 'Tạm khóa đăng nhập', notice);
}
const password = z.string().min(1).max(128),
  ip = z
    .string()
    .trim()
    .max(45)
    .refine((v) => !v.includes('%') && !!isIP(v))
    .transform(canonical);
const input = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('block'),
    ip,
    reason: z.string().trim().min(1).max(200),
    password,
  }),
  z.strictObject({ action: z.literal('unblock'), ip, password }),
  z.strictObject({ action: z.literal('unlock'), id: z.uuid(), password }),
]);
@Roles(Role.ADMIN)
@Controller('admin/login-protection')
export class LoginProtectionController {
  constructor(
    private db: PrismaService,
    private passwords: PasswordHasher,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: Request) {
    const [locks, ips] = await this.db.$transaction([
      this.db.loginLock.findMany({
        where: { until: { gt: new Date() } },
        orderBy: { until: 'desc' },
        include: { user: { select: { display_name: true, email: true } } },
      }),
      this.db.blockedIp.findMany({ orderBy: { created_at: 'desc' } }),
    ]);
    return {
      currentIp: loginInfo(req, '').login_ip,
      locks: locks.map(({ attempts, ...r }) => ({
        ...r,
        count: attempts.length,
      })),
      ips,
    };
  }
  @Post()
  @HttpCode(200)
  async apply(
    @CurrentUser() me: CurrentAccount,
    @Req() req: Request,
    @Body({ schema: input }) body: z.infer<typeof input>,
  ) {
    const actor = await this.db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { password_hash: true },
    });
    if (!(await this.passwords.verify(body.password, actor.password_hash)))
      throw new BadRequestException();
    if (body.action === 'unlock') {
      return this.db.$transaction(async (tx) => {
        await serialize(tx, body.id);
        const lock = await tx.loginLock.deleteMany({
          where: { user_id: body.id, until: { gt: new Date() } },
        });
        if (!lock.count) throw new BadRequestException();
        await tx.adminMfa.updateMany({
          where: { user_id: body.id },
          data: { attempts: 0, until: new Date() },
        });
        return { id: body.id, title: 'Mở khóa đăng nhập · ' + body.id };
      });
    }
    const ip = body.ip;
    if (body.action === 'unblock') {
      await this.db.blockedIp.deleteMany({ where: { ip } });
      return { title: 'Bỏ chặn · ' + ip };
    }
    const current = loginInfo(req, '').login_ip;
    if (
      ip === '::1' ||
      ip === '::' ||
      ip === '0.0.0.0' ||
      ip.startsWith('127.') ||
      (current && ip === canonical(current))
    )
      throw new BadRequestException();
    await this.db.blockedIp.upsert({
      where: { ip },
      create: { ip, actor: me.email, reason: body.reason },
      update: { reason: body.reason, actor: me.email, created_at: new Date() },
    });
    return { title: 'Chặn · ' + ip, reason: body.reason };
  }
}
