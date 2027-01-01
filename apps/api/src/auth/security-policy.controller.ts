import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Logger,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CurrentUser, PasswordHasher } from '@nestjs/authentication';
import { EventEmitter } from 'node:events';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from './jwt-auth.provider.js';
import type { loginInfo } from './login-context.js';
export const securityEvents = new EventEmitter();
export const policyInput = z.strictObject({
  roles: z.array(z.enum(Role)).max(3),
  device: z.boolean(),
  ip: z.boolean(),
  failures: z.boolean(),
  lockThreshold:z.number().int().min(3).max(20).optional(),lockMinutes:z.number().int().min(1).max(1440).optional(),
  threshold: z.number().int().min(3).max(20),
  password: z.string().min(1).max(128),
});
export const policy = (db: PrismaService) =>
  db.securityPolicy.findUniqueOrThrow({ where: { id: 1 } });
export async function mandatory(db: PrismaService, roles: { role: string }[]) {
  const rule = await policy(db);
  return roles.some((r) => rule.roles.includes(r.role));
}
type Info = ReturnType<typeof loginInfo>;
export function differences(
  rule: { device: boolean; ip: boolean },
  info: Info,
  history: { device: string | null; login_ip: string | null }[],
) {
  const reasons = [];
  if (
    rule.device &&
    info.device !== 'Không xác định' &&
    history.some((r) => r.device) &&
    !history.some((r) => r.device === info.device)
  )
    reasons.push('Trình duyệt hoặc hệ điều hành mới');
  if (
    rule.ip &&
    info.login_ip &&
    history.some((r) => r.login_ip) &&
    !history.some((r) => r.login_ip === info.login_ip)
  )
    reasons.push('IP mới');
  return reasons;
}
export async function inspectLogin(
  db: PrismaService,
  user_id: string,
  info: Info,
  failed = false,
) {
  try {
    const user = await db.user.findUnique({
      where: { id: user_id },
      select: { email: true, roles: { select: { role: true } } },
    });
    if (!user) return;
    const rule = await policy(db);
    if (
      !user.roles.some((r) => r.role === 'admin' || rule.roles.includes(r.role))
    )
      return;
    let reason = '';
    if (failed) {
      await db.adminLoginFailure.create({ data: { user_id, ...info } });
      if (!rule.failures) return;
      const recent = await db.adminLoginFailure.count({
        where: { user_id, created_at: { gte: new Date(Date.now() - 600000) } },
      });
      if (recent !== rule.threshold) return;
      reason = recent + ' lần đăng nhập sai trong 10 phút';
    } else {
      if (!rule.ip && !rule.device) return;
      const history = await db.session.findMany({
        where: {
          user_id,
          created_at: { gte: new Date(Date.now() - 30 * 86400000) },
        },
        select: { device: true, login_ip: true },
      });
      reason = differences(rule, info, history).join(', ');
    }
    if (reason)
      securityEvents.emit(
        'notice',
        reason,
        user.email +
          ' · ' +
          info.device +
          ' · ' +
          (info.login_ip || 'Chưa ghi nhận IP'),
      );
  } catch {
    Logger.warn('Không ghi được cảnh báo đăng nhập', 'Security');
  }
}
@Roles(Role.ADMIN)
@Controller('admin/security-policy')
export class SecurityPolicyController {
  constructor(
    private db: PrismaService,
    private passwords: PasswordHasher,
  ) {}
  @Get() @Header('Cache-Control', 'no-store') get() {
    return policy(this.db);
  }
  @Post()
  @HttpCode(200)
  async save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: policyInput }) input: z.infer<typeof policyInput>,
  ) {
    const { password, roles, ...options } = input;
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: {
        password_hash: true,
        mfa: { select: { user_id: true } },
        roles: { select: { role: true } },
      },
    });
    if (!(await this.passwords.verify(password, user.password_hash)))
      throw new BadRequestException();
    if (roles.length && !/^[0-9a-f]{64}$/i.test(process.env.MFA_KEY || ''))
      throw new ServiceUnavailableException();
    if (!user.mfa && user.roles.some((r) => roles.includes(r.role as Role)))
      throw new BadRequestException();
    return this.db.$transaction(async (tx) => {
      const saved = await tx.securityPolicy.update({
        where: { id: 1 },
        data: { ...options, roles: [...new Set(roles)] },
      });
      if (roles.length)
        await tx.session.updateMany({
          where: {
            revoked_at: null,
            user: { mfa: null, roles: { some: { role: { in: roles } } } },
          },
          data: { revoked_at: new Date() },
        });
      return saved;
    });
  }
}
