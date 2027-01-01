import {completeLogin} from './login-protection.js';
import {inspectLogin} from './security-policy.controller.js';
import {loginContext} from './login-context.js';
import { Injectable } from '@nestjs/common';
import {
    AuthenticationStorage,
    type RefreshTokenRecord,
    type RefreshTokenStore,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { z } from 'zod';

@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
    constructor(
        private readonly prisma: PrismaService,
        storage: AuthenticationStorage,
    ) {
        storage.registerSource({
            refreshTokens: this,
        });
    }
    async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
        const token = await this.prisma.refreshToken.findUnique({
            where: { id },
            include: {
                session: true,
            }
        })
        if (!token) {
            return undefined;
        }
        return {
            id: token.id,
            familyId: token.session.family_id,
            userId: token.session.user_id,
            createdAt: token.created_at,
            expiresAt: token.expires_at,
            familyExpiresAt: token.session.expires_at,
            ...(token.used_at && {
                usedAt: token.used_at,
            }),
            ...(token.claims && {
                claims: token.claims as Record<string, unknown>,
            })
        }
    }
    async saveRefreshToken(record: RefreshTokenRecord,): Promise<void> {
        const info=loginContext.getStore();if(info)await inspectLogin(this.prisma,record.userId,info);
        await this.prisma.$transaction(async (tx) => {
            if(info)await completeLogin(tx,record.userId);
            const session = await tx.session.upsert({
                where: {
                    family_id: record.familyId,
                },
                create: {
                    ...loginContext.getStore(),
                    family_id: record.familyId,
                    user_id: record.userId,
                    session_key: z.uuid().safeParse(record.claims?.sessionKey).success ? record.claims!.sessionKey as string : null,
                    expires_at: record.familyExpiresAt,
                    created_at: record.createdAt,
                },
                update: {},
                select: {
                    id: true,
                },
            });

            await tx.refreshToken.create({
                data: {
                    id: record.id,
                    session_id: session.id,
                    expires_at: record.expiresAt,
                    created_at: record.createdAt,
                    used_at: record.usedAt,
                    claims: record.claims
                        ? (record.claims as Prisma.InputJsonObject)
                        : Prisma.DbNull,
                },
            });
        });
    }
    async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
        const result = await this.prisma.refreshToken.updateMany({
            where: { id, used_at: null },
            data: {
                used_at: at,
            },
        });
        return result.count === 1;
    }
    async revokeRefreshTokenFamily(familyId: string): Promise<void> {
        await this.prisma.session.updateMany({
            where: { family_id: familyId, revoked_at: null, },
            data: {
                revoked_at: new Date(),
            },
        });
    }
    async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
        const session = await this.prisma.session.findFirst({
            where: { family_id: familyId, },
            select: {
                revoked_at: true
            }
        });
        return !session || session.revoked_at !== null
    }
    async revokeUserRefreshTokens(userId: string): Promise<void> {
        await this.prisma.session.updateMany({
            where: {
                user_id: userId,
                revoked_at: null,
            },
            data: {
                revoked_at: new Date(),
            },
        });
    }
}