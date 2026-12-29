import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
@Injectable()
export class StudyRemindersService {
  constructor(private db: PrismaService) {}
  private timer?: NodeJS.Timeout;
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    const run = () =>
      void this.sweep().catch(() =>
        Logger.warn('Không thể gửi nhắc lịch nhóm, sẽ thử lại.'),
      );
    this.timer = setInterval(run, 15000);
    this.timer.unref();
    run();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async sweep() {
    // Claim and deliver in one statement, even with multiple API replicas.
    const now = new Date();
    await this.db.$executeRaw`
 WITH due AS (
 SELECT r.message_id,r.user_id,m.body,m.group_id,m.starts_at,g.name
 FROM study_responses r JOIN study_group_messages m ON m.id=r.message_id
 JOIN study_groups g ON g.id=m.group_id
 JOIN study_group_members u ON u.group_id=m.group_id AND u.user_id=r.user_id
 WHERE r.sent_at IS NULL AND r.remind_at<=${now}::timestamptz AND m.starts_at>${now}::timestamptz-interval '5 minutes'
 AND m.recalled_at IS NULL AND u.role<>'invited' AND NOT u.muted
 AND NOT EXISTS(SELECT 1 FROM study_group_hidden h WHERE h.message_id=m.id AND h.user_id=r.user_id)
 ORDER BY r.remind_at LIMIT 200 FOR UPDATE OF r SKIP LOCKED
 ), claimed AS (
 UPDATE study_responses r SET sent_at=${now}::timestamptz FROM due d
 WHERE r.message_id=d.message_id AND r.user_id=d.user_id RETURNING d.*
 )
 INSERT INTO notifications(id,user_id,type,day_key,title,body,data,created_at)
 SELECT gen_random_uuid(),user_id,'group_study',message_id::text,'Lịch học · ' || name,
 body || ' · ' || to_char(starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI DD/MM/YYYY') || ' (VN)',
 jsonb_build_object('group_id',group_id,'message',message_id::text),${now}::timestamptz
 FROM claimed ON CONFLICT (user_id,type,day_key) DO NOTHING`;
  }
}
