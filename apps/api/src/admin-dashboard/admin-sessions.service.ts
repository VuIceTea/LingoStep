import {
  Injectable,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
const admin = { roles: { some: { role: 'admin' } } };
const profile = { select: { display_name: true } };
@Injectable()
export class AdminSessionsService {
  constructor(private db: PrismaService) {}
  async list(me: CurrentAccount) {
    if (!me.sessionKey) throw new ForbiddenException();
    const now = new Date(),
      since = new Date(now.getTime() - 30 * 86400000);
    const [sessions, failed] = await this.db.$transaction([
      this.db.session.findMany({
        where: {
          user: admin,
          OR: [
            { created_at: { gte: since } },
            { revoked_at: null, expires_at: { gt: now } },
          ],
        },
        select: {
          id: true,
          user_id: true,
          session_key: true,
          device: true,
          device_type: true,
          login_method: true,
          login_ip: true,
          created_at: true,
          revoked_at: true,
          last_active_at: true,
          expires_at: true,
          user: { select: { display_name: true, status: true } },
        },
        orderBy: { created_at: 'desc' },
      }),
      this.db.adminLoginFailure.findMany({
        where: { created_at: { gte: since }, user: admin },
        select: {
          id: true,
          user_id: true,
          device: true,
          device_type: true,
          login_method: true,
          login_ip: true,
          created_at: true,
          user: profile,
        },
        orderBy: { created_at: 'desc' },
      }),
    ]);
    return {
      me: me.id,
      rows: [
        ...sessions.map(({ session_key, user, ...r }) => ({
          ...r,
          name: user.display_name,
          current: session_key === me.sessionKey,
          state: r.revoked_at
            ? 'out'
            : r.expires_at <= now
              ? 'expired'
              : user.status !== 'active'
                ? 'locked'
                : 'active',
        })),
        ...failed.map(({ user, ...r }) => ({
          ...r,
          name: user.display_name,
          current: false,
          state: 'fail',
        })),
      ],
    };
  }
  async revoke(me: CurrentAccount, id: string) {
    if (!me.sessionKey) throw new ForbiddenException();
    const now = new Date();
    const result = await this.db.session.updateMany({
      where: {
        ...(id === 'others' ? { user_id: me.id } : { id }),
        user: admin,
        revoked_at: null,
        expires_at: { gt: now },
        session_key: { not: me.sessionKey },
      },
      data: { revoked_at: now },
    });
    if (!result.count)
      throw new ConflictException(
        'Phiên hiện tại được bảo vệ hoặc phiên đã kết thúc.',
      );
    return { count: result.count };
  }
}
