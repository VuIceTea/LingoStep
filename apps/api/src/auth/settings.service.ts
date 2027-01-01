import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { SocialService } from './social.service.js';
import type { Provider, ExchangeDto } from './dto/social-login.dto.js';
import type { ChangeDto, ProfileDto } from './dto/settings.dto.js';
import type { CurrentAccount } from './jwt-auth.provider.js';
@Injectable()
export class SettingsService {
  constructor(
    private db: PrismaService,
    private hasher: PasswordHasher,
    private social: SocialService,
  ) {}
  async read(u: CurrentAccount) {
    const a = await this.db.user.findUniqueOrThrow({
      where: { id: u.id },
      select: {
        birthday: true,
        gender: true,
        avatar: true,
        has_password: true,
        socialIdentities: { select: { provider: true } },
        sessions: {
          where: {
            revoked_at: null,
            expires_at: { gt: new Date() },
            refresh_tokens: {
              some: { used_at: null, expires_at: { gt: new Date() } },
            },
          },
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            device: true,
            session_key: true,
            created_at: true,
          },
        },
      },
    });
    return {
      ...u,
      birthday: a.birthday?.toISOString().slice(0, 10) ?? null,
      gender: a.gender,
      avatar: a.avatar,
      hasPassword: a.has_password,
      providers: a.socialIdentities.map((s) => s.provider),
      sessions: a.sessions.map(({ session_key, ...s }) => ({
        ...s,
        current: session_key === u.sessionKey,
      })),
    };
  }
  async save(u: CurrentAccount, d: ProfileDto) {
    await this.db.user.update({
      where: { id: u.id },
      data: {
        display_name: d.displayName,
        birthday: d.birthday ? new Date(d.birthday) : null,
        gender: d.gender,
        avatar: d.avatar,
        updated_at: new Date(),
      },
    });
  }
  async password(u: CurrentAccount, d: ChangeDto) {
    const a = await this.db.user.findUniqueOrThrow({
      where: { id: u.id },
      select: { password_hash: true, has_password: true },
    });
    if (
      !a.has_password ||
      !(await this.hasher.verify(d.current, a.password_hash))
    )
      throw new ForbiddenException();
    if (d.current === d.password) throw new BadRequestException();
    const hash = await this.hasher.hash(d.password);
    await this.db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: u.id, password_hash: a.password_hash },
        data: { password_hash: hash, updated_at: new Date() },
      });
      await tx.passwordReset.deleteMany({ where: { user_id: u.id } });
      await tx.trustedDevice.deleteMany({where:{user_id:u.id}});
      await tx.session.updateMany({
        where: {
          user_id: u.id,
          revoked_at: null,
          NOT: { session_key: u.sessionKey },
        },
        data: { revoked_at: new Date() },
      });
    });
  }
  async revoke(u: CurrentAccount, id: string) {
    if (!u.sessionKey) throw new ForbiddenException();
    return this.db.session.updateMany({
      where: {
        user_id: u.id,
        ...(id === 'others' ? {} : { id }),
        revoked_at: null,
        NOT: { session_key: u.sessionKey },
      },
      data: { revoked_at: new Date() },
    });
  }
  async link(u: CurrentAccount, d: ExchangeDto) {
    const p = await this.social.profile(d);
    try {
      await this.db.socialIdentity.create({
        data: { user_id: u.id, provider: d.provider, subject: p.subject },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException();
      throw e;
    }
  }
  async unlink(u: CurrentAccount, provider: Provider) {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${u.id}::uuid FOR UPDATE`;
      const a = await tx.user.findUniqueOrThrow({
        where: { id: u.id },
        select: {
          has_password: true,
          socialIdentities: { select: { provider: true } },
        },
      });
      if (
        !a.has_password &&
        !a.socialIdentities.some((s) => s.provider !== provider)
      )
        throw new ConflictException();
      await tx.socialIdentity.deleteMany({
        where: { user_id: u.id, provider },
      });
    });
  }
}
