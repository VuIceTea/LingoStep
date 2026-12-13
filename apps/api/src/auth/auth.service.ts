import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordHasher } from '@nestjs/authentication';
import { RegisterDto } from './dto/register.dto.js';
import { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class AuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly passwordHasher: PasswordHasher,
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
                            role: 'student'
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
}
