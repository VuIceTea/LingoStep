import {rememberDevice} from './trusted-devices.controller.js';
import {UseGuards} from '@nestjs/common';
import {LoginIpGuard,checkLock,failedLogin} from './login-protection.js';
import { mandatory, inspectLogin } from './security-policy.controller.js';
import { BadRequestException } from '@nestjs/common';
import {
  Body,
  Controller,
  Post,
  UnauthorizedException,
  ConflictException,
  HttpCode,
  Req,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CurrentUser,
  Public,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import {
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
  createHash,
} from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from './jwt-auth.provider.js';
import { loginContext, loginInfo } from './login-context.js';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
function key() {
  const value = process.env.MFA_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new ServiceUnavailableException();
  return Buffer.from(value, 'hex');
}
function seal(value: object) {
  const iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', key(), iv);
  return Buffer.concat([
    iv,
    c.update(JSON.stringify(value)),
    c.final(),
    c.getAuthTag(),
  ]).toString('base64url');
}
function read(token: string) {
  const b = Buffer.from(token, 'base64url'),
    k = key();
  try {
    const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
    d.setAuthTag(b.subarray(-16));
    const v = JSON.parse(
      Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(),
    );
    if (v.exp && v.exp < Date.now()) throw Error();
    return v;
  } catch {
    throw new UnauthorizedException();
  }
}
export function enrollment(id: string, method: string) {
  return {
    challenge: seal({
      id,
      method,
      setup: new Secret({ size: 20 }).base32,
      exp: Date.now() + 300000,
    }),
  };
}
export function challenge(
  id: string,
  mfa: { secret: string; step: number },
  method: string,
) {
  return {
    challenge: seal({
      id,
      method,
      binding: hash(mfa.secret),
      step: mfa.step,
      exp: Date.now() + 300000,
    }),
  };
}
const otp = (secret: string, label = 'Admin') =>
  new TOTP({
    issuer: 'LingoStep',
    label,
    secret: Secret.fromBase32(secret),
    period: 30,
    digits: 6,
    algorithm: 'SHA1',
  });
function counter(secret: string, token: string) {
  const timestamp = Date.now(),
    delta = otp(secret).validate({ token, window: 1, timestamp });
  return delta === null ? -1 : Math.floor(timestamp / 30000) + delta;
}
const code = z
  .string()
  .trim()
  .max(32)
  .transform((s) => s.replace(/[ -]/g, '').toUpperCase())
  .pipe(z.string().regex(/^(\d{6}|[0-9A-F]{20})$/));
const check = z.strictObject({ challenge: z.string().max(1500), code,trust:z.boolean().optional() });
const settings = z.strictObject({
  action: z.enum(['status', 'setup', 'enable', 'renew', 'disable']),
  password: z.string().min(1).max(128).optional(),
  code: code.optional(),
  ticket: z.string().max(1500).optional(),
});
function recovery() {
  return Array.from({ length: 10 }, () =>
    randomBytes(10).toString('hex').toUpperCase(),
  );
}
@Controller('auth/mfa')
export class MfaController {
  constructor(
    private db: PrismaService,
    private passwords: PasswordHasher,
    private tokens: TokenService,
  ) {}
  @Public()
  @UseGuards(LoginIpGuard)
  @Post('pending')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async pending(
    @Body({ schema: check.pick({ challenge: true }) })
    input: {
      challenge: string;
    },
  ) {
    const v = read(input.challenge);
    if (!v.setup) return { setup: false };
    const user = await this.db.user.findFirstOrThrow({
      where: { id: v.id, status: 'active', mfa: null },
      select: { email: true },
    });
    return {
      setup: true,
      secret: v.setup,
      qr: await QRCode.toDataURL(otp(v.setup, user.email).toString(), {
        width: 240,
      }),
    };
  }
  @Public()
  @UseGuards(LoginIpGuard)
  @Post('verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async verify(
    @Body({ schema: check }) input: z.infer<typeof check>,
    @Req() req: Request,
  ) {
    const v = read(input.challenge);
    if(!v.id||!v.method)throw new UnauthorizedException();
    await checkLock(this.db,v.id);
    let codes: string[] | undefined;
    if (v.setup && v.method) {
      const step = counter(v.setup, input.code);
      if (step < 0) {
        await failedLogin(this.db,v.id,loginInfo(req,v.method).login_ip);
        await inspectLogin(this.db,v.id,loginInfo(req,v.method),true);
        throw new UnauthorizedException();
      }
      codes = recovery();
      await this.db.$transaction(async (tx) => {
        const u = await tx.user.findFirst({
          where: { id: v.id, status: 'active', mfa: null },
          select: { id: true },
        });
        if (!u) throw new UnauthorizedException();
        await tx.adminMfa.create({
          data: {
            user_id: v.id,
            secret: seal({ seed: v.setup }),
            codes: codes!.map(hash),
            step,
          },
        });
        await tx.session.updateMany({
          where: { user_id: v.id, revoked_at: null },
          data: { revoked_at: new Date() },
        });
      });
    } else if (!v.binding || !v.method) throw new UnauthorizedException();
    const info = loginInfo(req, v.method);
    try {
      if (!codes) await this.consume(v.id, input.code, 'login', v);
    } catch (e) {
      if (e instanceof UnauthorizedException){await failedLogin(this.db,v.id,info.login_ip);await inspectLogin(this.db, v.id, info, true);}
      throw e;
    }
    const tokens = await loginContext.run(info, () =>
      this.tokens.issue(v.id, {
        method: v.method,
        claims: { sessionKey: randomUUID() },
      }),
    );
    if(input.trust&&input.code.length===6){
const deviceToken=await rememberDevice(this.db,v.id,info,req.get('x-lingostep-device'));
return {...tokens,codes,deviceToken}
}
return codes ? { ...tokens, codes } : tokens;
  }
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT)
  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async configure(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: settings }) input: z.infer<typeof settings>,
  ) {
    const { action, password, code, ticket } = input;
    if (!me.sessionKey) throw new BadRequestException();
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { password_hash: true, mfa: true },
    });
    if (action === 'status')
      return {
        required: await mandatory(
          this.db,
          me.roles.map((role) => ({ role })),
        ),
        enabled: !!user.mfa,
        remaining: user.mfa?.codes.length ?? 0,
      };
    if (action === 'setup' || action === 'enable') {
      if (user.mfa) throw new ConflictException();
      if (action === 'setup') {
        if (
          !password ||
          !(await this.passwords.verify(password, user.password_hash))
        )
          throw new BadRequestException();
        const secret = new Secret({ size: 20 }).base32;
        return {
          secret,
          qr: await QRCode.toDataURL(otp(secret, me.email).toString(), {
            width: 240,
          }),
          ticket: seal({
            secret,
            session: me.sessionKey,
            exp: Date.now() + 300000,
          }),
        };
      }
      const v = (() => {
        try {
          return read(ticket || '');
        } catch {
          throw new BadRequestException();
        }
      })();
      if (!code || v.session !== me.sessionKey) throw new BadRequestException();
      const step = counter(v.secret, code);
      if (step < 0) throw new BadRequestException();
      const codes = recovery();
      await this.db.$transaction([
        this.db.adminMfa.create({
          data: {
            user_id: me.id,
            secret: seal({ seed: v.secret }),
            codes: codes.map(hash),
            step,
          },
        }),
        this.db.session.updateMany({
          where: {
            user_id: me.id,
            revoked_at: null,
            session_key: { not: me.sessionKey },
          },
          data: { revoked_at: new Date() },
        }),
      ]);
      return { codes };
    }
    if (
      !code ||
      !password ||
      !(await this.passwords.verify(password, user.password_hash))
    )
      throw new BadRequestException();
    if (
      action === 'disable' &&
      (await mandatory(
        this.db,
        me.roles.map((role) => ({ role })),
      ))
    )
      throw new BadRequestException();
    return this.consume(me.id, code, action).catch((e) => {
      if (e instanceof UnauthorizedException) throw new BadRequestException();
      throw e;
    });
  }
  private async consume(
    user_id: string,
    token: string,
    action: 'login' | 'disable' | 'renew',
    challenge?: { binding: string; step: number },
  ) {
    const m = await this.db.adminMfa.findFirst({
      where: { user_id, user: { status: 'active' } },
    });
    if (
      !m ||
      (challenge &&
        (challenge.binding !== hash(m.secret) || challenge.step !== m.step))
    )
      throw new UnauthorizedException();
    const now = new Date(),
      reset = m.until <= now;
    if (!reset && m.attempts >= 5) throw new UnauthorizedException();
    const where = {
      user_id,
      secret: m.secret,
      step: m.step,
      attempts: m.attempts,
      codes: { equals: m.codes },
    };
    const isBackup = token.length === 20,
      digest = hash(token),
      step = isBackup ? m.step : counter(read(m.secret).seed, token);
    if (isBackup ? !m.codes.includes(digest) : step <= m.step) {
      await this.db.adminMfa.updateMany({
        where,
        data: reset
          ? { attempts: 1, until: new Date(Date.now() + 300000) }
          : { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException();
    }
    const codes = action === 'renew' ? recovery() : undefined;
    const result =
      action === 'disable'
        ? await this.db.adminMfa.deleteMany({ where })
        : await this.db.adminMfa.updateMany({
            where,
            data: {
              step,
              attempts: 0,
              codes: codes
                ? codes.map(hash)
                : m.codes.filter((s) => s !== digest),
              ...(isBackup || codes
                ? { secret: seal({ seed: read(m.secret).seed }) }
                : {}),
            },
          });
    if (!result.count) throw new UnauthorizedException();
    if(isBackup||codes)await this.db.trustedDevice.deleteMany({where:{user_id}});
    return { codes, enabled: action !== 'disable' };
  }
}
