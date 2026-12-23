import { HttpException, HttpStatus, Injectable, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { emailVerificationConfig } from './email-verification.config.js';

const lifetimeMs = 30 * 60 * 1000;
const cooldownMs = 60 * 1000;
const tokenHash = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');
const invalidToken = () => new BadRequestException('Liên kết xác minh không hợp lệ hoặc đã hết hạn.');

@Injectable()
export class EmailVerificationService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: Mailer) {}

  async request(userId: string) {
    const config = emailVerificationConfig();
    if (config.mode === 'disabled' || !config.verifyUrl)
      throw new ServiceUnavailableException('Chức năng gửi email chưa được cấu hình.');
    const token = randomBytes(32).toString('base64url');
    const hash = tokenHash(token);
    const now = new Date();
    const target = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findFirst({ where: { id: userId, status: 'active' },
        select: { email: true, email_verified_at: true } });
      if (!user) throw invalidToken();
      if (user.email_verified_at) return null;
      const previous = await tx.emailVerificationToken.findUnique({ where: { user_id: userId } });
      if (previous && now.getTime() - previous.created_at.getTime() < cooldownMs)
        throw new HttpException('Vui lòng chờ 60 giây trước khi gửi lại.', HttpStatus.TOO_MANY_REQUESTS);
      await tx.emailVerificationToken.upsert({ where: { user_id: userId },
        create: { user_id: userId, email: user.email, token_hash: hash, created_at: now,
          expires_at: new Date(now.getTime() + lifetimeMs) },
        update: { email: user.email, token_hash: hash, created_at: now, expires_at: new Date(now.getTime() + lifetimeMs) } });
      return user.email;
    });
    if (!target) return { status: 'already_verified' as const, retry_after_seconds: 0 };
    const link = new URL(config.verifyUrl);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      await this.mailer.send({
        to: target, subject: 'Xác minh email LingoStep',
        text: 'Mở liên kết sau để xác minh email LingoStep trong 30 phút. Nếu bạn không yêu cầu, hãy bỏ qua thư này.\n\n' + link.toString(),
        retry: false, signal: AbortSignal.timeout(10000),
      });
    } catch {
      await this.prisma.emailVerificationToken.deleteMany({ where: { user_id: userId, token_hash: hash } });
      throw new ServiceUnavailableException('Không gửi được email. Vui lòng thử lại.');
    }
    return { status: 'verification_sent' as const, retry_after_seconds: 60 };
  }

  async verify(token: string) {
    const hash = tokenHash(token);
    const candidate = await this.prisma.emailVerificationToken.findUnique({ where: { token_hash: hash }, select: { user_id: true } });
    if (!candidate) throw invalidToken();
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${candidate.user_id}::uuid FOR UPDATE`;
      const record = await tx.emailVerificationToken.findUnique({ where: { token_hash: hash } });
      const now = new Date();
      if (!record || record.expires_at <= now) throw invalidToken();
      const user = await tx.user.findFirst({ where: { id: record.user_id, status: 'active' },
        select: { email: true, email_verified_at: true } });
      if (!user || user.email !== record.email || user.email_verified_at) throw invalidToken();
      await tx.user.update({ where: { id: record.user_id }, data: { email_verified_at: now, updated_at: now } });
      await tx.emailVerificationToken.delete({ where: { user_id: record.user_id } });
      return { emailVerified: true as const, emailVerifiedAt: now.toISOString() };
    });
  }
}
