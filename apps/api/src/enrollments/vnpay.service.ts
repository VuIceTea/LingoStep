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
import type { Prisma } from '../generated/prisma/client.js';
import { occupied, holdMs } from '../admin-dashboard/vouchers.service.js';
const receipt = {
  voucherCode: true,
  discount: true,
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
  ttl = holdMs;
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
  private async price(
    tx: Prisma.TransactionClient,
    user_id: string,
    courseId: string,
    price: number,
    code?: string,
    reserve = false,
  ) {
    const now = new Date();
    const candidates = await tx.voucher.findMany({
      where: {
        paused: false,
        start: { lte: now },
        end: { gt: now },
        minimum: { lte: price },
        AND: [
          { OR: [{ courseId: null }, { courseId }] },
          {
            OR: [
              { kind: { in: ['sale', 'flash'] } },
              ...(code ? [{ kind: 'voucher', code }] : []),
            ],
          },
        ],
      },
      orderBy: { id: 'asc' },
    });
    const ids = candidates.map((r) => r.id);
    if (reserve && ids.length) {
      await tx.$queryRaw`SELECT id FROM vouchers WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
      const fresh = await tx.voucher.findMany({
        where: { id: { in: ids } },
        orderBy: { id: 'asc' },
      });
      if (JSON.stringify(fresh) !== JSON.stringify(candidates))
        throw new ConflictException('Ưu đãi vừa thay đổi.');
    }
    const counts = async (mine: boolean) =>
      new Map(
        (
          await tx.courseOrder.groupBy({
            by: ['voucherId'],
            where: {
              voucherId: { in: ids },
              ...occupied(),
              ...(mine ? { user_id } : {}),
            },
            _count: true,
          })
        ).map((g) => [g.voucherId, g._count]),
      );
    const all = await counts(false),
      mine = await counts(true);
    return selectOffer(candidates, price, all, mine, code);
  }
  async offers(user_id?: string) {
    const now = new Date();
    const deals = await this.db.voucher.findMany({
      where: {
        kind: { in: ['sale', 'flash'] },
        paused: false,
        start: { lte: now },
        end: { gt: now },
      },
      orderBy: { id: 'asc' },
    });
    if (!deals.length) return { now, items: [] };
    const counts = async (user?: string) =>
      new Map(
        (
          await this.db.courseOrder.groupBy({
            by: ['voucherId'],
            where: {
              voucherId: { in: deals.map((d) => d.id) },
              ...occupied(),
              ...(user ? { user_id: user } : {}),
            },
            _count: true,
          })
        ).map((g) => [g.voucherId, g._count]),
      );
    const [all, mine, courses, excluded] = await Promise.all([
      counts(),
      user_id ? counts(user_id) : new Map<string, number>(),
      this.db.course.findMany({
        where: {
          status: 'published',
          exam_type: { status: 'active' },
          price: { gt: 0 },
          ...(deals.some((r) => !r.courseId)
            ? {}
            : { id: { in: deals.map((r) => r.courseId!) } }),
        },
        select: { id: true, title: true, slug: true, price: true, cover: true },
      }),
      user_id
        ? this.db.enrollment.findMany({
            where: { user_id, status: { in: ['active', 'completed'] } },
            select: { course_id: true },
          })
        : [],
    ]);
    const skip = new Set(excluded.map((e) => e.course_id));
    const items = courses.flatMap((c) => {
      if (skip.has(c.id) || !c.price) return [];
      const result = selectOffer(
        deals.filter(
          (r) => (!r.courseId || r.courseId === c.id) && r.minimum <= c.price!,
        ),
        c.price,
        all,
        mine,
      );
      if ('error' in result || !result.voucherId) return [];
      const deal = deals.find((d) => d.id === result.voucherId)!;
      return [
        {
          ...c,
          kind: deal.kind,
          name: deal.code,
          end: deal.end,
          amount: result.amount,
          remaining: deal.quota - (all.get(deal.id) ?? 0),
        },
      ];
    });
    return { now: new Date(), items };
  }
  quote(user_id: string, d: Checkout) {
    return this.db.$transaction(async (tx) => {
      const c = await tx.course.findFirst({
        where: {
          id: d.courseId,
          status: 'published',
          exam_type: { status: 'active' },
        },
      });
      if (!c?.price) return { error: 'Vui lòng kiểm tra mã và khóa học.' };
      const old = await tx.courseOrder.findFirst({
        where: {
          user_id,
          course_id: c.id,
          method,
          status: 'pending',
          created_at: { gt: new Date(Date.now() - ttl) },
        },
      });
      if (old)
        return !d.code || old.voucherCode === d.code
          ? {
              discount: old.discount,
              amount: old.amount,
              voucherCode: old.voucherCode,
              pending: true,
            }
          : {
              error:
                'Đơn đang chờ thanh toán. Vui lòng đợi đơn hết hạn trước khi đổi mã.',
            };
      return this.price(tx, user_id, c.id, c.price, d.code);
    });
  }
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
      if (!course || !course.price || d.amount < 5000 || d.amount > 999999999)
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
        if (old.amount !== d.amount || (d.code && old.voucherCode !== d.code))
          throw new ConflictException('Đơn cũ chưa hết hạn.');
        return old;
      }
      const pricing = await this.price(
        tx,
        user_id,
        course_id,
        course.price,
        d.code,
        true,
      );
      if ('error' in pricing || pricing.amount !== d.amount)
        throw new ConflictException('Vui lòng áp dụng lại mã.');
      return tx.courseOrder.create({
        data: {
          ...key,
          title: course.title,
          ...pricing,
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
        if (paid && o.voucherId) {
          await tx.$queryRaw`SELECT id FROM vouchers WHERE id=${o.voucherId}::uuid FOR UPDATE`;
          const current = await tx.courseOrder.findUniqueOrThrow({
            where: { id },
            select: { status: true },
          });
          if (current.status !== 'pending')
            return reply('02', 'Order already confirmed');
          const r = await tx.voucher.findUniqueOrThrow({
            where: { id: o.voucherId },
          });
          const where = { voucherId: r.id, id: { not: id }, ...occupied() };
          if (
            +o.created_at + ttl <= Date.now() &&
            o.status === 'pending' &&
            ((await tx.courseOrder.count({ where })) >= r.quota ||
              (await tx.courseOrder.count({
                where: { ...where, user_id: o.user_id },
              })) >= r.perUser)
          ) {
            Logger.error('IPN trễ cần đối soát đơn ' + id, 'VnpayService');
            return reply('99', 'Late payment requires reconciliation');
          }
        }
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

function selectOffer(
  candidates: import('../generated/prisma/client.js').Voucher[],
  price: number,
  all: ReadonlyMap<string | null, number>,
  mine: ReadonlyMap<string | null, number>,
  code?: string,
) {
  let valid = !code;
  let best: {
    amount: number;
    discount: number;
    voucherId?: string;
    voucherCode?: string;
  } = { amount: price, discount: 0 };
  for (const r of candidates) {
    if (
      +r.end <= Date.now() ||
      (all.get(r.id) ?? 0) >= r.quota ||
      (mine.get(r.id) ?? 0) >= r.perUser
    )
      continue;
    const discount = r.percent
      ? Math.min(r.cap, Math.floor((price * r.value) / 100))
      : r.value;
    if (!discount || price - discount < 5000) continue;
    if (r.kind === 'voucher') valid = true;
    if (
      discount > best.discount ||
      (discount === best.discount && r.kind !== 'voucher')
    )
      best = {
        amount: price - discount,
        discount,
        voucherId: r.id,
        voucherCode: r.code,
      };
  }
  if (!valid)
    return {
      error: 'Mã không hợp lệ, hết lượt hoặc không đủ điều kiện.',
    } as const;
  return best;
}
