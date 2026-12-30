import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  Prisma,
  type NotificationCampaign,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { pushEnabled, vapidConfig } from './push-config.js';
import {
  preferences,
  type CampaignInput,
  type Audience,
  type DeliverySummary,
} from './dto/campaign.dto.js';
type Tx = Prisma.TransactionClient;
const webReady = () => pushEnabled() && !!vapidConfig();
const active: Prisma.UserWhereInput = {
  status: 'active',
  roles: { some: { role: 'student' } },
};
function audience(key: string): Prisma.UserWhereInput {
  const [kind, id] = key.split(':');
  if (kind === 'all') return active;
  if (kind === 'recent')
    return {
      ...active,
      created_at: { gte: new Date(Date.now() - 30 * 86400000) },
    };
  if (kind === 'flashcards') return { ...active, flashCards: { some: {} } };
  if (!id) throw new BadRequestException();
  if (kind === 'group')
    return { ...active, group_memberships: { some: { group_id: id } } };
  if (kind === 'course' || kind === 'exam')
    return {
      ...active,
      enrollments: {
        some: {
          status: { in: ['active', 'completed'] },
          ...(kind === 'course'
            ? { course_id: id }
            : { course: { exam_type_id: id } }),
        },
      },
    };
  throw new BadRequestException();
}
const changed = () =>
  new ConflictException('Thông báo đã thay đổi hoặc đã được gửi.');
@Injectable()
export class AdminCampaignsService {
  constructor(private db: PrismaService) {}
  async audiences(tx: Tx) {
    return tx.$queryRaw<Audience[]>`
 WITH students AS (SELECT u.id,u.created_at FROM users u JOIN user_roles r ON r.user_id=u.id AND r.role='student' WHERE u.status='active'),
 enrolled AS (SELECT e.user_id,e.course_id,c.exam_type_id FROM enrollments e JOIN students s ON s.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE e.status IN ('active','completed'))
 SELECT 'all' AS key,'Tất cả học viên' AS name,count(*)::int AS size FROM students
 UNION ALL SELECT 'recent','Học viên mới · 30 ngày',count(*)::int FROM students WHERE created_at>=now()-interval '30 days'
 UNION ALL SELECT 'flashcards','Học viên có Flashcard',count(*)::int FROM students s WHERE EXISTS(SELECT 1 FROM flashcards f WHERE f.user_id=s.id)
 UNION ALL SELECT 'exam:'||t.id,'Học viên '||t.code,count(DISTINCT e.user_id)::int FROM exam_types t JOIN enrolled e ON e.exam_type_id=t.id GROUP BY t.id
 UNION ALL SELECT 'course:'||c.id,'Khóa học · '||c.title,count(*)::int FROM courses c JOIN enrolled e ON e.course_id=c.id GROUP BY c.id
 UNION ALL SELECT 'group:'||g.id,'Nhóm · '||g.name,count(*)::int FROM study_groups g JOIN study_group_members m ON m.group_id=g.id JOIN students s ON s.id=m.user_id GROUP BY g.id`;
  }
  async list() {
    return this.db.$transaction(
      async (tx) => {
        const groups = await this.audiences(tx);
        const rows = await tx.notificationCampaign.findMany({
          orderBy: { updated_at: 'desc' },
          omit: { author_id: true },
        });
        const summary = await tx.$queryRaw<DeliverySummary[]>`
 WITH per_user AS (SELECT n.campaign_id AS id,n.in_app,n.read_at,n.web_push,
 coalesce(bool_or(d.status='sent'),false) AS delivered,
 coalesce(bool_or(d.status IN ('pending','retry','awaiting_receipt')),false) AS waiting,
 count(d.id) AS devices
 FROM notifications n LEFT JOIN push_deliveries d ON d.notification_id=n.id
 WHERE n.campaign_id IS NOT NULL GROUP BY n.id)
 SELECT id,count(*) FILTER(WHERE in_app OR delivered)::int AS ok,
 count(*) FILTER(WHERE NOT in_app AND NOT delivered AND waiting)::int AS waiting,
 count(*) FILTER(WHERE in_app AND read_at IS NOT NULL)::int AS read,
 count(*) FILTER(WHERE in_app)::int AS app,count(*) FILTER(WHERE delivered)::int AS push,
 count(*) FILTER(WHERE web_push AND devices=0)::int AS no_device,
 count(*) FILTER(WHERE NOT in_app AND NOT web_push)::int AS muted,
 count(*) FILTER(WHERE devices>0 AND NOT delivered AND NOT waiting)::int AS push_failed
 FROM per_user GROUP BY id`;
        const totals = new Map(summary.map((s) => [s.id, s]));
        return {
          groups,
          webReady: webReady(),
          rows: rows.map((c) => {
            const stats = totals.get(c.id) ?? {
              ok: 0,
              waiting: 0,
              read: 0,
              app: 0,
              push: 0,
              no_device: 0,
              muted: 0,
              push_failed: 0,
            };
            const status =
              c.status !== 'dispatched'
                ? c.status
                : stats.waiting
                  ? 'sending'
                  : !stats.ok
                    ? 'failed'
                    : stats.ok < c.recipients
                      ? 'partial'
                      : 'sent';
            return { ...c, status, stats };
          }),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async save(author_id: string, input: CampaignInput) {
    return this.db.$transaction(
      async (tx) => {
        const now = new Date();
        if (input.id) {
          const res = await tx.notificationCampaign.updateMany({
            where: {
              id: input.id,
              revision: input.revision,
              status: {
                in:
                  input.action === 'cancel'
                    ? ['scheduled']
                    : ['draft', 'cancelled', 'scheduled'],
              },
            },
            data: { revision: { increment: 1 } },
          });
          if (!res.count) throw changed();
        }
        if (input.action === 'cancel')
          return tx.notificationCampaign.update({
            where: { id: input.id },
            data: { status: 'cancelled' },
            select: { id: true },
          });
        const {
          id,
          action,
          title,
          body,
          topic,
          audience: key,
          in_app,
          web_push,
        } = input;
        const group = (await this.audiences(tx)).find((g) => g.key === key);
        if (!group || (!group.size && action !== 'draft'))
          throw new BadRequestException('Nhóm không có học viên.');
        if (action !== 'draft' && web_push && !webReady())
          throw new ServiceUnavailableException();
        const scheduled_at = input.scheduled_at
          ? new Date(input.scheduled_at)
          : null;
        if (scheduled_at && scheduled_at <= now)
          throw new BadRequestException('Lịch gửi phải trong tương lai.');
        const data = {
          title,
          body,
          topic,
          audience: key,
          audience_name: group.name,
          in_app,
          web_push,
          scheduled_at,
          status: action === 'draft' ? 'draft' : 'scheduled',
        };
        const c = id
          ? await tx.notificationCampaign.update({ where: { id }, data })
          : await tx.notificationCampaign.create({
              data: { ...data, author_id },
            });
        if (action === 'send') await this.dispatch(tx, c);
        return { id: c.id };
      },
      { timeout: 30000 },
    );
  }
  async due() {
    return this.db.$transaction(
      async (tx) => {
        const [next] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM notification_campaigns WHERE status='scheduled' AND scheduled_at<=now() ORDER BY scheduled_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`;
        if (!next) return false;
        const c = await tx.notificationCampaign.findUniqueOrThrow({
          where: { id: next.id },
        });
        await this.dispatch(tx, c);
        return true;
      },
      { timeout: 30000 },
    );
  }
  private async dispatch(tx: Tx, c: NotificationCampaign) {
    const users = await tx.user.findMany({
      where: audience(c.audience),
      select: { id: true },
    });
    const now = new Date();
    for (let start = 0; start < users.length; start += 500) {
      await tx.notification.createMany({
        data: users.slice(start, start + 500).map((u) => ({
          user_id: u.id,
          campaign_id: c.id,
          type: 'admin_campaign',
          day_key: c.id,
          title: c.title,
          body: c.body,
          in_app: c.in_app,
          web_push: c.web_push,
          data: {
            topic: c.topic,
            preference: preferences[c.topic as keyof typeof preferences],
          },
          push_enqueued_at: now,
        })),
      });
    }
    if (c.web_push)
      await tx.$executeRaw`
 INSERT INTO push_deliveries(id,notification_id,device_id,next_attempt_at)
 SELECT gen_random_uuid(),n.id,d.id,now() FROM notifications n JOIN push_devices d ON d.user_id=n.user_id
 WHERE n.campaign_id=${c.id}::uuid AND n.web_push AND d.provider='web_push' AND d.disabled_at IS NULL
 ON CONFLICT (notification_id,device_id) DO NOTHING`;
    await tx.notificationCampaign.update({
      where: { id: c.id },
      data: { status: 'dispatched', sent_at: now, recipients: users.length },
    });
  }
}
