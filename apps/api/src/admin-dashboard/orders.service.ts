import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Action, QueryInput } from './dto/orders.dto.js';
import { period } from './admin-dashboard.service.js';
const catalog = {
  status: 'published',
  exam_type: { status: 'active' },
  price: { gt: 0 },
};
const statuses: Record<string, string> = {
  pending: 'Chờ thanh toán',
  paid: 'Đã thanh toán',
  failed: 'Thất bại',
  refunded: 'Đã hoàn tiền',
  partial: 'Hoàn một phần',
};
const methods: Record<string, string> = {
  bank: 'Chuyển khoản',
  momo: 'MoMo',
  vnpay: 'VNPay',
  vnpay_test: 'VNPay Sandbox',
};
@Injectable()
export class OrdersService {
  constructor(private db: PrismaService) {}
  async save(actor_id: string, d: Action) {
    try {
      return await this.db.$transaction(async (tx) => {
        if (d.kind === 'create') {
          const student = await tx.user.findFirst({
            where: {
              email: { equals: d.email, mode: 'insensitive' },
              status: 'active',
              roles: { some: { role: 'student' } },
            },
            select: { id: true },
          });
          const course = await tx.course.findFirst({
            where: {
              ...catalog,
              id: d.course,
              price: { equals: d.amount, gt: 0 },
            },
            select: { id: true, title: true },
          });
          if (!student || !course)
            throw new NotFoundException(
              'Kiểm tra email học viên, khóa học và học phí.',
            );
          return tx.courseOrder.create({
            data: {
              id: d.id,
              actor_id,
              user_id: student.id,
              course_id: course.id,
              title: course.title,
              amount: d.amount,
              method: d.method,
            },
          });
        }
        const o = await tx.courseOrder.findUnique({ where: { id: d.id } });
        if (!o) throw new NotFoundException();
        if (o.method === 'vnpay_test')
          throw new ConflictException(
            'Đơn Sandbox chỉ được xác nhận bởi VNPay.',
          );
        const refund = d.kind === 'refund';
        if (
          refund
            ? !['paid', 'partial'].includes(o.status) ||
              d.remaining !== o.amount - o.refunded ||
              d.amount > d.remaining
            : o.status !== 'pending' ||
              (d.kind === 'paid' && o.amount !== d.amount)
        )
          throw new ConflictException(
            'Số tiền hoặc trạng thái không hợp lệ. Hãy tải lại đơn.',
          );
        const refunded = o.refunded + (refund ? d.amount : 0);
        const result = await tx.courseOrder.updateMany({
          where: { id: o.id, status: o.status, refunded: o.refunded },
          data: {
            status: refund
              ? refunded === o.amount
                ? 'refunded'
                : 'partial'
              : d.kind,
            refunded,
          },
        });
        if (!result.count) throw new ConflictException('Đơn đã thay đổi.');
        return tx.orderTransaction.create({
          data: {
            actor_id,
            order_id: o.id,
            kind: d.kind,
            amount: refund ? d.amount : o.amount,
            reference: d.reference,
            reason: d.kind === 'paid' ? '' : d.reason,
          },
        });
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException('Mã giao dịch hoặc đơn hàng đã tồn tại.');
      throw e;
    }
  }
  private async list(q: QueryInput) {
    const { from } = period(Number(q.days));
    const orders = await this.db.courseOrder.findMany({
      where: {
        method: q.source === 'sandbox' ? 'vnpay_test' : { not: 'vnpay_test' },
        OR: [
          { created_at: { gte: from } },
          { transactions: { some: { created_at: { gte: from } } } },
        ],
      },
      include: {
        user: { select: { display_name: true, email: true } },
        transactions: { orderBy: { created_at: 'desc' } },
      },
      orderBy: { created_at: 'desc' },
    });
    const stats = {
      orders: 0,
      paid: 0,
      pending: 0,
      refund: 0,
      paidCount: 0,
      pendingCount: 0,
      refundCount: 0,
    };
    const rows = orders
      .flatMap((o) => {
        const current = o.created_at >= from;
        if (current) {
          stats.orders++;
          if (o.status === 'pending') {
            stats.pending += o.amount;
            stats.pendingCount++;
          }
        }
        const events = o.transactions.filter((t) => t.created_at >= from);
        for (const t of events) {
          if (t.kind === 'paid') {
            stats.paid += t.amount;
            stats.paidCount++;
          }
          if (t.kind === 'refund') {
            stats.refund += t.amount;
            stats.refundCount++;
          }
        }
        const base = {
          order: o,
          date: o.created_at,
          amount: o.amount,
          status: o.status,
          reference: '',
          reason: '',
        };
        if (q.tab === 'orders') return current ? [base] : [];
        return events
          .filter((t) => (t.kind === 'refund') === (q.tab === 'refunds'))
          .map((t) => ({
            ...base,
            date: t.created_at,
            reference: t.reference,
            reason: t.reason,
            amount: t.amount,
            status:
              t.kind === 'refund'
                ? t.amount === o.amount
                  ? 'refunded'
                  : 'partial'
                : t.kind,
          }));
      })
      .filter(
        (r) =>
          (!q.method || r.order.method === q.method) &&
          (!q.status || r.status === q.status) &&
          [
            r.order.id,
            'LS-' + r.order.id.slice(0, 8),
            r.order.title,
            r.order.user.display_name,
            r.order.user.email,
            r.reference,
            r.reason,
            ...r.order.transactions.map((t) => t.reference),
          ].some((v) => v.toLowerCase().includes(q.q.toLowerCase())),
      )
      .sort((a, b) => +b.date - +a.date);
    return { stats, rows };
  }
  async report(q: QueryInput) {
    const { stats, rows } = await this.list(q);
    const courses = await this.db.course.findMany({
      where: catalog,
      select: { id: true, title: true, price: true },
      orderBy: { title: 'asc' },
    });
    return {
      stats,
      courses,
      total: rows.length,
      rows: rows.slice((q.page - 1) * 12, q.page * 12),
    };
  }
  async excel(q: QueryInput) {
    const { rows } = await this.list(q);
    const book = new ExcelJS.Workbook();
    book.title = q.source === 'sandbox' ? 'VNPay Sandbox' : 'Thực thu';
    const sheet = book.addWorksheet(
      q.tab === 'orders'
        ? 'Đơn hàng'
        : q.tab === 'transactions'
          ? 'Giao dịch'
          : 'Hoàn tiền',
    );
    sheet.addRow([
      'Mã đơn',
      'ID đơn',
      'Thời gian (VN)',
      'Học viên',
      'Email',
      'Khóa học',
      'Phương thức',
      'Trạng thái',
      'Số tiền (₫)',
      'Mã đối soát',
      'Lý do',
      'Tổng hoàn của đơn (₫)',
    ]);
    for (const r of rows) {
      const o = r.order;
      sheet.addRow([
        'LS-' + o.id.slice(0, 8).toUpperCase(),
        o.id,
        r.date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
        o.user.display_name,
        o.user.email,
        o.title,
        methods[o.method],
        statuses[r.status],
        r.amount,
        r.reference,
        r.reason,
        o.refunded,
      ]);
    }
    sheet.columns.forEach((c) => (c.width = 27));
    for (const n of [9, 12]) {
      sheet.getColumn(n).numFmt = '#,##0';
      sheet.getColumn(n).font = { color: { argb: 'FFBF243C' } };
    }
    sheet.getRow(1).eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF008568' },
      };
    });
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    return Buffer.from(await book.xlsx.writeBuffer());
  }
}
