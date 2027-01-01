import {recognized} from './trusted-devices.controller.js';
import {checkLock} from './login-protection.js';
import {mandatory} from './security-policy.controller.js';
import {challenge,enrollment} from './mfa.controller.js';
import {
  BadGatewayException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { Role } from '../common/enums/role.enum.js';
import type { ExchangeDto } from './dto/social-login.dto.js';

@Injectable()
export class SocialService {
  constructor(
    private readonly db: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}
  async profile({ provider, code, verifier }: ExchangeDto) {
    const google = provider === 'google';
    const prefix = provider.toUpperCase();
    const id = process.env[prefix + '_CLIENT_ID']?.trim(),
      secret = process.env[prefix + '_CLIENT_SECRET']?.trim();
    if (!id || !secret)
      throw new ServiceUnavailableException(
        'Chưa cấu hình đăng nhập mạng xã hội.',
      );
    const origin = process.env.WEB_AUTH_ORIGIN || 'http://localhost:3001';
    const params = new URLSearchParams({
      client_id: id,
      client_secret: secret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: origin + '/api/auth/' + provider + '/callback',
    });
    if (google) params.set('code_verifier', verifier);
    const signal = AbortSignal.timeout(10000);
    try {
      const token = await fetch(
        google
          ? 'https://oauth2.googleapis.com/token'
          : 'https://graph.facebook.com/v24.0/oauth/access_token',
        { method: 'POST', body: params, redirect: 'error', signal },
      );
      if (!token.ok) throw new UnauthorizedException();
      const { access_token } = z
        .object({ access_token: z.string().min(1) })
        .parse(await token.json());
      const response = await fetch(
        google
          ? 'https://openidconnect.googleapis.com/v1/userinfo'
          : 'https://graph.facebook.com/v24.0/me?fields=id,name,email',
        {
          headers: { Authorization: 'Bearer ' + access_token },
          signal,
          redirect: 'error',
        },
      );
      if (!response.ok) throw new UnauthorizedException();
      const profile = await response.json();
      const subject = z
        .string()
        .min(1)
        .max(255)
        .parse(google ? profile.sub : profile.id);
      const email = z.email().max(254).safeParse(profile.email);
      return {
        subject,
        email: email.success ? email.data.toLowerCase() : null,
        verified: google && profile.email_verified === true,
        name: z
          .string()
          .trim()
          .min(1)
          .safeParse(profile.name)
          .data?.slice(0, 80),
      };
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new BadGatewayException('Không lấy được hồ sơ đăng nhập.');
    }
  }
  async exchange(dto: ExchangeDto,deviceToken?:string) {
    const { provider } = dto;
    const { subject, email, name, verified } = await this.profile(dto);
    const identity = await this.db.socialIdentity.findUnique({
      where: { provider_subject: { provider, subject } },
      select: { user: { select: { id: true, status: true,roles:{select:{role:true}}, mfa:{select:{secret:true,step:true}} } } },
    });
    let user = identity?.user;
    // An email match alone must never grant access to an existing account.
    if (!user) {
      if (!email || (provider === 'google' && !verified))
        throw new UnauthorizedException(
          'Nhà cung cấp chưa cung cấp email hợp lệ.',
        );
      try {
        user = await this.db.user.create({
          data: {
            email,
            display_name: name || email.split('@')[0].slice(0, 80),
            has_password:false,password_hash: await this.hasher.hash(randomUUID()),
            status: 'active',
            email_verified_at: verified ? new Date() : null,
            roles: { create: { role: Role.STUDENT } },
            socialIdentities: { create: { provider, subject } },
          },
          select: { id: true, status: true,roles:{select:{role:true}}, mfa:{select:{secret:true,step:true}} },
        });
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        )
          throw new ConflictException('Email đã được đăng ký.');
        throw e;
      }
    }
    if (user.status !== 'active') throw new UnauthorizedException();
    await checkLock(this.db,user.id);
    const mfa=user.mfa;
    if(mfa&&!await recognized(this.db,user.id,deviceToken))return challenge(user.id,mfa,provider);
    if(!user.mfa&&await mandatory(this.db,user.roles))return enrollment(user.id,provider);
    return this.tokens.issue(user.id, {
      method: provider,
      claims: { sessionKey: randomUUID() },
    });
  }
}
