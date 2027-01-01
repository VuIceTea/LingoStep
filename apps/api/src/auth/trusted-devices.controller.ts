import {
  Body,
  Controller,
  Get,
  Post,
  Header,
  HttpCode,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import type { Request } from 'express';
import type { CurrentAccount } from './jwt-auth.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginContext, type loginInfo } from './login-context.js';

const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const valid = (token?: string) =>
  token && /^[A-Za-z0-9_-]{43}$/.test(token) ? digest(token) : null;
const duration = 30 * 86400000;
export async function rememberDevice(
  db: PrismaService,
  user_id: string,
  info: ReturnType<typeof loginInfo>,
  previous?: string,
) {
  const token = randomBytes(32).toString('base64url'),
    prior = valid(previous),
    now = new Date();
  await db.$transaction([
    db.trustedDevice.deleteMany({
      where: {
        user_id,
        OR: [
          { expires_at: { lte: now } },
          ...(prior ? [{ digest: prior }] : []),
        ],
      },
    }),
    db.trustedDevice.create({
      data: {
        user_id,
        digest: digest(token),
        device: info.device,
        kind: info.device_type,
        ip: info.login_ip,
        expires_at: new Date(now.getTime() + duration),
      },
    }),
  ]);
  return token;
}
export async function recognized(
  db: PrismaService,
  user_id: string,
  token?: string,
) {
  const hash = valid(token),
    info = loginContext.getStore();
  if (!hash || !info) return false;
  const now = new Date();
  const result = await db.trustedDevice.updateMany({
    where: {
      user_id,
      digest: hash,
      device: info.device,
      kind: info.device_type,
      expires_at: { gt: now },
    },
    data: { used_at: now, ip: info.login_ip },
  });
  return result.count === 1;
}
const revoke = z.strictObject({ id: z.union([z.uuid(), z.literal('all')]) });
@Controller('auth/trusted-devices')
export class TrustedDevicesController {
  constructor(private db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@CurrentUser() me: CurrentAccount, @Req() req: Request) {
    const current = valid(req.get('x-lingostep-device'));
    const devices = await this.db.trustedDevice.findMany({
      where: { user_id: me.id, expires_at: { gt: new Date() } },
      orderBy: { used_at: 'desc' },
    });
    return devices.map(({ digest, user_id, ...row }) => ({
      ...row,
      current: digest === current,
    }));
  }
  @Post()
  @HttpCode(200)
  async forget(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: revoke }) input: z.infer<typeof revoke>,
  ) {
    return this.db.trustedDevice.deleteMany({
      where: {
        user_id: me.id,
        ...(input.id === 'all' ? {} : { id: input.id }),
      },
    });
  }
}
