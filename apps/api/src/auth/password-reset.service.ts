import {
  Injectable,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { emailVerificationConfig } from './email-verification.config.js';
import type { ResetDto } from './dto/password-reset.dto.js';
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const invalid = () =>
  new BadRequestException('Liên kết không hợp lệ hoặc đã hết hạn.');
@Injectable()
export class PasswordResetService {
  constructor(
    private readonly db: PrismaService,
    private readonly mail: Mailer,
    private readonly hasher: PasswordHasher,
  ) {}
  async request(email: string) {
    if (emailVerificationConfig().mode === 'disabled')
      throw new ServiceUnavailableException();
    const user = await this.db.user.findFirst({
      where: { email, status: 'active', has_password:true },
      select: { id: true },
    });
    // Respond before delivery and use the same response for unknown email addresses.
    if (user)
      void this.deliver(user.id, email).catch(() =>
        Logger.warn(
          'Không gửi được thư đặt lại mật khẩu.',
          PasswordResetService.name,
        ),
      );
    return { accepted: true };
  }
  private async deliver(user_id: string, email: string) {
    const token = randomBytes(32).toString('base64url'),
      token_hash = digest(token);
    const expires_at = new Date(Date.now() + 15 * 60000);
    const created = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user_id}::uuid FOR UPDATE`;
      const current = await tx.passwordReset.findUnique({ where: { user_id } });
      if (current && current.expires_at.getTime() > Date.now() + 14 * 60000)
        return false;
      await tx.passwordReset.upsert({
        where: { user_id },
        create: { user_id, email, token_hash, expires_at },
        update: { email, token_hash, expires_at },
      });
      return true;
    });
    if (!created) return;
    const url = new URL(
      '/reset-password',
      process.env.WEB_AUTH_ORIGIN || 'http://localhost:3001',
    );
    url.hash = new URLSearchParams({ token }).toString();
    try {
      await this.mail.send({
        to: email,
        subject: 'Đặt lại mật khẩu LingoStep',
        text:
          'Mở liên kết sau trong 15 phút để đặt lại mật khẩu. Nếu bạn không yêu cầu, hãy bỏ qua thư này.\n\n' +
          url.href,
        retry: false,
        signal: AbortSignal.timeout(10000),
      });
    } catch (e) {
      await this.db.passwordReset.deleteMany({ where: { token_hash } });
      throw e;
    }
  }
  async reset({ token, password }: ResetDto) {
    const token_hash = digest(token);
    const row = await this.db.passwordReset.findUnique({
      where: { token_hash },
    });
    if (!row || row.expires_at <= new Date()) throw invalid();
    const password_hash = await this.hasher.hash(password);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${row.user_id}::uuid FOR UPDATE`;
      const consumed = await tx.passwordReset.deleteMany({
        where: { token_hash, expires_at: { gt: new Date() } },
      });
      if (!consumed.count) throw invalid();
      const changed = await tx.user.updateMany({
        where: { id: row.user_id, email: row.email, status: 'active' },
        data: { password_hash, updated_at: new Date() },
      });
      if (!changed.count) throw invalid();
      await tx.trustedDevice.deleteMany({where:{user_id:row.user_id}});
      await tx.session.updateMany({
        where: { user_id: row.user_id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    });
  }
}
