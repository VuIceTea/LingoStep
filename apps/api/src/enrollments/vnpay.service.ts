import {
  Injectable,
  ConflictException,
  ServiceUnavailableException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Checkout } from './dto/vnpay.dto.js';
const receipt = {
  id: true,
  method: true,
  status: true,
  created_at: true,
  amount: true,
  refunded: true,
  title: true,
  course_id: true,
  course: { select: { slug: true, cover: true } },
  transactions: {
    select: { reference: true, kind: true, amount: true, created_at: true },
    orderBy: { created_at: 'desc' as const },
  },
} as const;
const method = 'vnpay_test',
  ttl = 15 * 60000;
const time = (ms: number) =>
  new Date(ms + 7 * 3600000).toISOString().replace(/\D/g, '').slice(0, 14);
function config() {
  const code = process.env.VNPAY_TMN_CODE?.trim(),
    secret = process.env.VNPAY_HASH_SECRET?.trim(),
    url = process.env.VNPAY_RETURN_URL?.trim();
  if (
    process.env.NODE_ENV === 'production' ||
    !code ||
    !secret ||
    !url ||
    !/^[A-Za-z0-9]{8}$/.test(code) ||
    !/^https:\/\/|^http:\/\/localhost[:/]/.test(url)
  )
    throw new ServiceUnavailableException(
      'VNPay Sandbox chưa được cấu hình hoặc đang bị tắt.',
    );
  return { code, secret, url };
}
export function sign(params: Record<string, string>, secret: string) {
  const sorted = new URLSearchParams();
  for (const k of Object.keys(params).sort())
    if (!['vnp_SecureHash', 'vnp_SecureHashType'].includes(k))
      sorted.append(k, params[k]);
  const query = sorted.toString();
  return {
    query,
    hash: createHmac('sha512', secret).update(query).digest('hex'),
  };
}
const reply = (RspCode: string, Message: string) => ({ RspCode, Message });
@Injectable()
export class VnpayService {
  constructor(private db: PrismaService) {}
  async start(user_id: string, d: Checkout, ip: string) {
    const { code, secret, url } = config();
    const course_id = d.courseId,
      key = { user_id, course_id };
    const o = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${user_id}::uuid FOR UPDATE`;
      const course = await tx.course.findFirst({
        where: {
          id: course_id,
          status: 'published',
          exam_type: { status: 'active' },
        },
        select: { price: true, title: true },
      });
      if (
        !course ||
        course.price !== d.amount ||
        d.amount < 5000 ||
        d.amount > 999999999
      )
        throw new ConflictException(
          'Học phí đã thay đổi hoặc ngoài hạn mức Sandbox.',
        );
      const existing = await tx.enrollment.findUnique({
        where: { user_id_course_id: key },
      });
      if (existing && existing.status !== 'cancelled')
        throw new ConflictException('Bạn đã ghi danh.');
      const old = await tx.courseOrder.findFirst({
        where: { ...key, method, status: 'pending' },
        orderBy: { created_at: 'desc' },
      });
      if (old && +old.created_at + ttl > Date.now()) {
        if (old.amount !== d.amount)
          throw new ConflictException('Đơn cũ chưa hết hạn.');
        return old;
      }
      return tx.courseOrder.create({
        data: {
          ...key,
          title: course.title,
          amount: d.amount,
          method,
          actor_id: user_id,
        },
      });
    });
    const ref = o.id.replaceAll('-', '');
    const { query, hash } = sign(
      {
        vnp_Version: '2.1.0',
        vnp_Command: 'pay',
        vnp_TmnCode: code,
        vnp_Amount: String(o.amount * 100),
        vnp_CurrCode: 'VND',
        vnp_TxnRef: ref,
        vnp_OrderInfo: 'Thanh toan khoa hoc ' + ref,
        vnp_OrderType: 'other',
        vnp_Locale: 'vn',
        vnp_ReturnUrl: url,
        vnp_IpAddr: ip === '::1' ? '127.0.0.1' : ip.replace(/^::ffff:/, ''),
        vnp_CreateDate: time(+o.created_at),
        vnp_ExpireDate: time(+o.created_at + ttl),
      },
      secret,
    );
    return {
      url:
        'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?' +
        query +
        '&vnp_SecureHash=' +
        hash,
    };
  }
  private async receipts(user_id: string, id?: string) {
    const rows = await this.db.courseOrder.findMany({
      where: { user_id, ...(id ? { id } : {}) },
      select: receipt,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    });
    const active = await this.db.enrollment.findMany({
      where: {
        user_id,
        course_id: { in: [...new Set(rows.map((o) => o.course_id))] },
        status: { in: ['active', 'completed'] },
        course: { status: 'published', exam_type: { status: 'active' } },
      },
      select: { course_id: true },
    });
    const access = new Set(active.map((e) => e.course_id));
    return rows.map((o) => ({
      ...o,
      hasAccess: access.has(o.course_id),
      status:
        o.method === method &&
        o.status === 'pending' &&
        +o.created_at + ttl <= Date.now()
          ? 'expired'
          : o.status,
    }));
  }
  history(user_id: string) {
    return this.receipts(user_id);
  }
  async status(user_id: string, id: string) {
    const [o] = await this.receipts(user_id, id);
    if (!o) throw new NotFoundException();
    return o;
  }
  async notify(q: Record<string, string>) {
    try {
      const { secret, code } = config();
      if (
        Object.entries(q).some(
          ([k, v]) => !/^vnp_[A-Za-z0-9]+$/.test(k) || typeof v !== 'string',
        ) ||
        !/^([a-f0-9]{128})$/i.test(q.vnp_SecureHash) ||
        q.vnp_TmnCode !== code ||
        !timingSafeEqual(
          Buffer.from(sign(q, secret).hash, 'hex'),
          Buffer.from(q.vnp_SecureHash, 'hex'),
        )
      )
        return reply('97', 'Invalid signature');
      if (!/^[a-f0-9]{32}$/.test(q.vnp_TxnRef))
        return reply('01', 'Order not found');
      const id = q.vnp_TxnRef.replace(
        /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
        '$1-$2-$3-$4-$5',
      );
      const paid =
        q.vnp_ResponseCode === '00' && q.vnp_TransactionStatus === '00';
      if (
        !q.vnp_ResponseCode ||
        !q.vnp_TransactionStatus ||
        (paid && !/^[1-9]\d*$/.test(q.vnp_TransactionNo))
      )
        return reply('99', 'Invalid transaction');
      return await this.db.$transaction(async (tx) => {
        const o = await tx.courseOrder.findFirst({ where: { id, method } });
        if (!o) return reply('01', 'Order not found');
        if (
          String(o.amount * 100) !== q.vnp_Amount ||
          (q.vnp_CurrCode && q.vnp_CurrCode !== 'VND')
        )
          return reply('04', 'Invalid amount');
        const kind = paid ? 'paid' : 'failed';
        const changed = await tx.courseOrder.updateMany({
          where: { id, status: 'pending', method },
          data: { status: kind },
        });
        if (!changed.count) return reply('02', 'Order already confirmed');
        await tx.orderTransaction.create({
          data: {
            order_id: id,
            actor_id: o.user_id,
            amount: o.amount,
            kind,
            reference: 'VNPTEST-' + (paid ? q.vnp_TransactionNo : id),
            reason:
              'VNPay Sandbox ' +
              q.vnp_ResponseCode +
              '/' +
              q.vnp_TransactionStatus,
          },
        });
        if (paid) {
          const key = { user_id: o.user_id, course_id: o.course_id };
          const existing = await tx.enrollment.findUnique({
            where: { user_id_course_id: key },
          });
          if (!existing)
            await tx.enrollment.create({
              data: { ...key, status: 'active', completed_at: null },
            });
          else if (existing.status === 'cancelled')
            await tx.enrollment.updateMany({
              where: { id: existing.id, status: 'cancelled' },
              data: {
                status: existing.completed_at ? 'completed' : 'active',
                enrolled_at: new Date(),
                updated_at: new Date(),
              },
            });
        }
        return reply('00', 'Confirm Success');
      });
    } catch (e) {
      Logger.error(
        'IPN chưa xử lý được: ' + (e instanceof Error ? e.name : 'unknown'),
        'VnpayService',
      );
      return reply('99', 'Retry later');
    }
  }
}
