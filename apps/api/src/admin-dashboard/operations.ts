import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Controller, Get, Sse, Header, Query } from '@nestjs/common';
import { exhaustMap, timer, takeUntil } from 'rxjs';
import { z } from 'zod';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Distribution } from './dto/dashboard.dto.js';
import { period } from './admin-dashboard.service.js';
import { MonitorService } from './monitor.service.js';
import { BackupService } from './backup.service.js';
import { dashboardQuery } from './dto/dashboard.dto.js';
import type { Sample } from './dto/monitor.dto.js';
const query = dashboardQuery.extend({
  source: z.enum(['real', 'sandbox']).default('real'),
});
type Filter = z.infer<typeof query>;
type Day = {
  date: string;
  revenue: number;
  students: number;
  enrolled: number;
  tests: number;
  orders: number;
  voucher: number;
  flash: number;
  certificates: number;
};
@Controller('admin/dashboard')
@Roles(Role.ADMIN)
export class OperationsController {
  constructor(
    private db: PrismaService,
    private monitor: MonitorService,
    private backup: BackupService,
  ) {}
  @Sse('live') live(
    @Query({ schema: query }) q: Filter,
    @CurrentUser() me?: CurrentAccount,
  ) {
    return timer(0, 5000).pipe(
      exhaustMap(async () => ({ data: await this.snapshot(q, me) })),
      takeUntil(timer(60000)),
    );
  }
  @Get('operations')
  @Header('Cache-Control', 'private, no-store')
  snapshot(
    @Query({ schema: query }) q: Filter,
    @CurrentUser() me?: CurrentAccount,
  ) {
    const audit = me?.dashboardGrants?.includes('audit') ?? false;
    const key = q.days + q.source + ':' + audit;
    const old = this.cache.get(key);
    if (old && old.until > Date.now()) return old.data;
    const data = this.read(q, audit);
    const entry = { data, until: Infinity };
    this.cache.set(key, entry);
    data.then(
      () => {
        entry.until = Date.now() + 3500;
      },
      () => {
        this.cache.delete(key);
      },
    );
    return data;
  }
  private cache = new Map<string, { until: number; data: Promise<unknown> }>();
  private async read(q: Filter, audit: boolean) {
    const days = Number(q.days),
      sandbox = q.source === 'sandbox';
    const { from, previous, until } = period(days);
    const [
      daily,
      ranking,
      support,
      reviews,
      reports,
      contacts,
      mail,
      reply,
      recent,
      distribution,
    ] = await this.db.$transaction(
      [
        this.db.$queryRaw<Day[]>`
WITH b AS (SELECT ${previous.toISOString()}::timestamptz lo,${until.toISOString()}::timestamptz hi),
events AS (
SELECT t.created_at stamp,t.kind k,case when t.kind='refund' then -t.amount else t.amount end price,v.kind promo FROM order_transactions t JOIN course_orders o ON o.id=t.order_id LEFT JOIN vouchers v ON v.id=o."voucherId" CROSS JOIN b WHERE (o.method='vnpay_test')=${sandbox} AND t.kind IN ('paid','refund') AND t.created_at>=lo AND t.created_at<hi
UNION ALL SELECT created_at,'student',0,null FROM user_roles,b WHERE role='student' AND created_at>=lo AND created_at<hi
UNION ALL SELECT enrolled_at,'enrolled',0,null FROM enrollments,b WHERE status IN ('active','completed') AND enrolled_at>=lo AND enrolled_at<hi
UNION ALL SELECT submitted_at AT TIME ZONE 'UTC','test',0,null FROM attempts,b WHERE submitted_at>=lo AT TIME ZONE 'UTC' AND submitted_at<hi AT TIME ZONE 'UTC'
UNION ALL SELECT issued_at AT TIME ZONE 'UTC','cert',0,null FROM credentials,b WHERE issued_at>=lo AT TIME ZONE 'UTC' AND issued_at<hi AT TIME ZONE 'UTC'
), dates as (SELECT generate_series(lo AT TIME ZONE 'Asia/Ho_Chi_Minh',(hi AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '1 day',interval '1 day') d FROM b)
SELECT to_char(d,'YYYY-MM-DD') date,coalesce(sum(price),0)::float8 revenue,
(count(*) filter(where k='student'))::int students,(count(*) filter(where k='enrolled'))::int enrolled,(count(*) filter(where k='test'))::int tests,
(count(*) filter(where k='paid'))::int orders,(count(*) filter(where k='paid' AND promo='voucher'))::int voucher,(count(*) filter(where k='paid' AND promo='flash'))::int flash,(count(*) filter(where k='cert'))::int certificates
FROM dates LEFT JOIN events ON (stamp AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d::date GROUP BY d ORDER BY d`,
        this.db.$queryRaw<
          { title: string; revenue: number; enrolled: number }[]
        >`
WITH b AS (SELECT ${from.toISOString()}::timestamptz lo,${until.toISOString()}::timestamptz hi), sales AS (
SELECT o.course_id,sum(case when t.kind='refund' then -t.amount else t.amount end)::float8 revenue FROM course_orders o JOIN order_transactions t ON o.id=t.order_id,b WHERE (o.method='vnpay_test')=${sandbox} AND t.kind IN ('paid','refund') AND t.created_at>=lo AND t.created_at<hi GROUP BY o.course_id)
SELECT c.title,coalesce(s.revenue,0) revenue,count(e.id)::int enrolled FROM courses c CROSS JOIN b LEFT JOIN sales s ON c.id=s.course_id LEFT JOIN enrollments e ON e.course_id=c.id AND e.status IN ('active','completed') AND e.enrolled_at>=lo AND e.enrolled_at<hi GROUP BY c.id,s.revenue HAVING count(e.id)>0 OR s.revenue IS NOT NULL ORDER BY revenue DESC,enrolled DESC,c.id LIMIT 3`,
        this.db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int n FROM "SupportTicket" t WHERE status!='resolved' AND coalesce((SELECT author_id=t.student_id FROM "SupportMessage" m WHERE m.ticket_id=t.id AND NOT internal ORDER BY id DESC LIMIT 1),true)`,
        this.db.courseReview.count({ where: { status: 'pending' } }),
        this.db.chatReport.count({ where: { status: 'pending' } }),
        this.db.websiteContact.count({ where: { status: 'new' } }),
        this.db.mailAttempt.count({
          where: { state: 'failed', claimed: false },
        }),
        this.db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int n FROM "ContactReply" r WHERE state='failed' AND NOT EXISTS(SELECT FROM "ContactReply" x WHERE x.contact_id=r.contact_id AND x.id>r.id)`,
        this.db.$queryRaw<
          { kind: number; title: string; at: Date }[]
        >`SELECT * FROM (
(SELECT 0 kind,u.display_name title,r.created_at at FROM user_roles r JOIN users u ON u.id=r.user_id WHERE role='student' ORDER BY r.created_at DESC LIMIT 4)
UNION ALL (SELECT 1,o.title,t.created_at FROM order_transactions t JOIN course_orders o ON o.id=t.order_id WHERE t.kind='paid' AND (o.method='vnpay_test')=${sandbox} ORDER BY t.created_at DESC LIMIT 4)
UNION ALL (SELECT 2,title,created_at FROM courses WHERE status='published' ORDER BY created_at DESC LIMIT 4)
UNION ALL (SELECT 3,actor||' · '||area,"createdAt" FROM admin_audit WHERE ${audit} AND success ORDER BY "createdAt" DESC LIMIT 4)
) a WHERE a.at>=${from.toISOString()}::timestamptz ORDER BY a.at DESC LIMIT 4`,
        this.db.$queryRaw<
          Distribution[]
        >`SELECT e.code AS name,count(*)::int AS count FROM attempts a JOIN test_versions v ON a.test_version_id=v.id JOIN tests t ON v.test_id=t.id JOIN exam_types e ON t.exam_type_id=e.id
 WHERE a.submitted_at>=${from.toISOString()}::timestamptz AT TIME ZONE 'UTC' AND a.submitted_at<${until.toISOString()}::timestamptz AT TIME ZONE 'UTC' GROUP BY e.code ORDER BY count DESC,e.code`,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const { latest, events } = this.monitor.list(1);
    const sample = latest as unknown as Sample | null;
    const last = this.backup.list().rows.find((x) => !x.source);
    return {
      daily,
      ranking,
      tasks: [support[0].n, reviews, reports, contacts, mail + reply[0].n],
      recent,
      distribution,
      sample,
      alerts: events.filter((x) => !x.ended).length,
      security: this.monitor.securityCount(),
      backup: last ? { state: last.state, at: last.started } : null,
      at: Date.now(),
    };
  }
}
