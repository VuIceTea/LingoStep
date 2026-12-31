import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { VoucherInput } from './dto/voucher.dto.js';
export const holdMs = 15 * 60000;
export const occupied = () => ({
  OR: [
    { status: { in: ['paid', 'partial', 'refunded'] } },
    { status: 'pending', created_at: { gt: new Date(Date.now() - holdMs) } },
  ],
});
@Injectable()
export class VouchersService {
  constructor(private db: PrismaService) {}
  async list(promotions = false) {
    const [rows, courses] = await Promise.all([
      this.db.voucher.findMany({
        where: { kind: promotions ? { not: 'voucher' } : 'voucher' },
        orderBy: { start: 'desc' },
        include: {
          orders: {
            where: occupied(),
            select: { discount: true, status: true },
          },
        },
      }),
      this.db.course.findMany({
        select: { id: true, title: true, slug: true, price: true },
        orderBy: { title: 'asc' },
      }),
    ]);
    return {
      courses,
      rows: rows.map(({ orders, ...r }) => {
        const paid = orders.filter((o) => o.status !== 'pending');
        return {
          ...r,
          used: paid.length,
          held: orders.length - paid.length,
          total: paid.reduce((s, o) => s + o.discount, 0),
        };
      }),
    };
  }
  async save({ id, ...data }: VoucherInput) {
    try {
      return await this.db.$transaction(async (tx) => {
        if (!id) return tx.voucher.create({ data });
        const locked = await tx.$queryRaw<
          unknown[]
        >`SELECT id FROM vouchers WHERE id=${id}::uuid FOR UPDATE`;
        if (!locked.length) throw new NotFoundException();
        const current = await tx.voucher.findUniqueOrThrow({ where: { id } });
        if (
          (current.kind === 'voucher') !==
          ((data.kind ?? 'voucher') === 'voucher')
        )
          throw new ConflictException();
        const counts = await tx.courseOrder.groupBy({
          by: ['user_id'],
          where: { voucherId: id, ...occupied() },
          _count: true,
        });
        if (
          counts.some((c) => c._count > data.perUser) ||
          counts.reduce((n, c) => n + c._count, 0) > data.quota
        )
          throw new ConflictException();
        return tx.voucher.update({ where: { id }, data });
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException();
      throw e;
    }
  }
}
