import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Decision } from './dto/report.dto.js';
@Injectable()
export class ReportsService {
  constructor(private db: PrismaService) {}
  private timer?: NodeJS.Timeout;
  expire() {
    return this.db.user.updateMany({
      where: { status: 'locked', locked_until: { lte: new Date() } },
      data: { locked_until: null, lock_reason: null, status: 'active' },
    });
  }
  onApplicationBootstrap() {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') return;
    const tick = () =>
      this.expire().catch(() =>
        Logger.warn('Không thể mở khóa tài khoản hết hạn', 'ReportsService'),
      );
    void tick();
    this.timer = setInterval(tick, 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async list() {
    const rows = await this.db.chatReport.findMany({
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        created_at: true,
        status: true,
        reason: true,
        evidence: true,
        details: true,
        message_id: true,
        decision: true,
        decision_note: true,
        reviewed_at: true,
        subject: { select: { display_name: true, status: true } },
        reporter: { select: { display_name: true } },
        reviewer: { select: { display_name: true } },
      },
    });
    return rows.map(({ message_id, ...r }) => ({
      ...r,
      source: message_id || r.evidence !== null ? 'chat' : 'profile',
    }));
  }
  save(me: string, { id, action, note }: Decision) {
    return this.db.$transaction(async (tx) => {
      const r = await tx.chatReport.findUnique({ where: { id } });
      if (!r) throw new NotFoundException();
      if ([r.subject_id, r.reporter_id].includes(me))
        throw new ForbiddenException();
      const claim = action === 'claim',
        dismiss = action === 'dismiss',
        now = new Date();
      const changed = await tx.chatReport.updateMany({
        where: {
          id,
          status: claim ? 'pending' : { in: ['pending', 'reviewing'] },
        },
        data: {
          reviewer_id: me,
          status: claim ? 'reviewing' : dismiss ? 'dismissed' : 'resolved',
          ...(!claim && {
            decision: action,
            decision_note: note,
            reviewed_at: now,
          }),
        },
      });
      if (!changed.count) throw new ConflictException();
      if (claim || dismiss) return { id };
      const uid = r.subject_id;
      await tx.$queryRaw`SELECT id FROM users WHERE id=${uid}::uuid FOR UPDATE`;
      if (
        !(await tx.user.findFirst({
          where: {
            id: uid,
            roles: { some: { role: 'student' }, none: { role: 'admin' } },
          },
          select: { id: true },
        }))
      )
        throw new ForbiddenException();
      if (action === 'warn') {
        await tx.notification.create({
          data: {
            user_id: uid,
            type: 'account_warning',
            title: 'Cảnh cáo vi phạm',
            body: note,
            day_key: id,
            data: {},
            web_push: false,
          },
        });
      } else {
        const days = action === 'day' ? 1 : action === 'week' ? 7 : 0;
        const result = await tx.user.updateMany({
          where: { id: uid, status: 'active' },
          data: {
            status: 'locked',
            locked_until: days
              ? new Date(now.getTime() + days * 86400000)
              : null,
            lock_reason: note,
          },
        });
        if (!result.count) throw new ConflictException();
        await tx.session.updateMany({
          where: { user_id: uid, revoked_at: null },
          data: { revoked_at: now },
        });
        await tx.passwordReset.deleteMany({ where: { user_id: uid } });
        await tx.emailVerificationToken.deleteMany({ where: { user_id: uid } });
      }
      return { id };
    });
  }
}
