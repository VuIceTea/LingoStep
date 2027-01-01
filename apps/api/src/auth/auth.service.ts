import {recognized} from './trusted-devices.controller.js';
import {checkLock,failedLogin} from './login-protection.js';
import {mandatory,inspectLogin} from './security-policy.controller.js';
import {challenge,enrollment} from './mfa.controller.js';
import {loginContext} from './login-context.js';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { RegisterDto } from './dto/register.dto.js';
import { Prisma } from '../generated/prisma/client.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { Role } from '../common/enums/role.enum.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly passwordHasher: PasswordHasher,
        private readonly tokenService: TokenService,
    ) { }

    async register(dto: RegisterDto) {
        const passwordHash = await this.passwordHasher.hash(dto.password);

        try {
            return await this.prisma.user.create({
                data: {
                    email: dto.email,
                    display_name: dto.displayName,
                    password_hash: passwordHash,
                    status: 'active',
                    roles: {
                        create: {
                            role: Role.STUDENT
                        }
                    }
                },
                select: {
                    id: true,
                    email: true,
                    display_name: true,
                    email_verified_at: true,
                    roles: { select: { role: true } }
                }
            })
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ConflictException('Email đã được đăng ký.')
            }
            throw error;
        }
    }

    async login(dto: LoginDto,deviceToken?:string) {
        const user = await this.prisma.user.findUnique({
            where: { email: dto.email },
            select: { id: true, mfa:{select:{secret:true,step:true}}, password_hash: true, status: true,roles:{select:{role:true}} }
        });

        const passwordIsValid = await this.passwordHasher.verify(dto.password, user?.password_hash)

        if (!user || !passwordIsValid || user.status !== 'active') {
            const info=loginContext.getStore();
            if(user?.status==='active'&&info)await failedLogin(this.prisma,user.id,info.login_ip);
            if(info&&user)await inspectLogin(this.prisma,user.id,info,true);
            throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
        }

        await checkLock(this.prisma,user.id);
        if(user.mfa&&!await recognized(this.prisma,user.id,deviceToken))return challenge(user.id,user.mfa,'password');
        if(!user.mfa&&await mandatory(this.prisma,user.roles))return enrollment(user.id,'password');
        return this.tokenService.issue(user.id, {
            method: 'password',
            claims: { sessionKey: randomUUID() },
        });
    }

    async refresh(dto: RefreshTokenDto) {
        return this.tokenService.refresh(dto.refreshToken, {
            claims: async (claims, userId) => {
                if (!z.uuid().safeParse(claims?.sessionKey).success)
                    throw new UnauthorizedException('Phiên đăng nhập cần được tạo lại.');
                const user = await this.prisma.user.findFirst({
                    where: {
                        id: userId,
                        status: 'active',
                    },
                    select: {
                        id: true,roles:{select:{role:true}},mfa:{select:{user_id:true}}
                    },
                });
                if (!user||(!user.mfa&&await mandatory(this.prisma,user.roles))) {
                    throw new UnauthorizedException('Tài khoản không còn hoạt động');
                }
                return claims;
            },
        });
    }

    async logout(dto: RefreshTokenDto) {
        await this.tokenService.revoke(dto.refreshToken);
    }

    async logoutAll(userId: string) {
        await this.prisma.trustedDevice.deleteMany({where:{user_id:userId}});
        await this.tokenService.revokeAll(userId);
    }

    async getSessions(userId: string) {
        return this.prisma.session.findMany({
            where: {
                user_id: userId,
                revoked_at: null,
                expires_at: {
                    gt: new Date(),
                },
                refresh_tokens: {
                    some: {
                        used_at: null,
                        expires_at: {
                            gt: new Date()
                        }
                    }
                }
            },
            select: {
                id: true,
                created_at: true,
                expires_at: true
            },
            orderBy: {
                created_at: 'desc'
            }
        })
    }
}
