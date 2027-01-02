import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  Day,
  Activity,
  CourseSummary,
  Distribution,
} from './dto/dashboard.dto.js';
export function period(days: number, now = new Date()) {
  const day = 86400000,
    offset = 7 * 3600000;
  const end = Math.floor((now.getTime() + offset) / day) * day - offset + day;
  return {
    from: new Date(end - days * day),
    previous: new Date(end - days * 2 * day),
    until: new Date(end),
  };
}
@Injectable()
export class AdminDashboardService {
  constructor(private db: PrismaService) {}
  private top(from: Date, until: Date) {
    return this.db.$queryRaw<
      CourseSummary[]
    >`SELECT c.title,c.slug,c.cover,x.code AS exam,count(e.id)::int AS count,
 (count(e.id) FILTER(WHERE e.status='completed'))::int AS completed,(SELECT count(*)::int FROM lessons l WHERE l.course_id=c.id) AS lessons
 FROM courses c JOIN exam_types x ON x.id=c.exam_type_id LEFT JOIN enrollments e ON e.course_id=c.id AND e.status IN ('active','completed') AND e.enrolled_at>=${from.toISOString()}::timestamptz AND e.enrolled_at<${until.toISOString()}::timestamptz
 WHERE c.status='published' AND x.status='active' GROUP BY c.id,x.code ORDER BY count DESC,c.title LIMIT 30`;
  }
  private events(from: Date, until: Date) {
    return this.db.$queryRaw<Activity[]>`SELECT * FROM (
 (SELECT 0 AS kind,u.display_name AS name,c.title,e.enrolled_at AS at FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id ORDER BY e.enrolled_at DESC LIMIT 15)
 UNION ALL (SELECT 1,u.display_name,v.title_snapshot,a.submitted_at AT TIME ZONE 'UTC' FROM attempts a JOIN users u ON u.id=a.user_id JOIN test_versions v ON v.id=a.test_version_id WHERE a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 15)
 UNION ALL (SELECT 2,u.display_name,c.title,k.issued_at AT TIME ZONE 'UTC' FROM credentials k JOIN enrollments e ON e.id=k.enrollment_id JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE k.issued_at IS NOT NULL ORDER BY k.issued_at DESC LIMIT 15)
 UNION ALL (SELECT 3,u.display_name,'',r.created_at FROM user_roles r JOIN users u ON u.id=r.user_id WHERE r.role='student' ORDER BY r.created_at DESC LIMIT 15)
 ) events WHERE at>=${from.toISOString()}::timestamptz AND at<${until.toISOString()}::timestamptz ORDER BY at DESC LIMIT 15`;
  }
  async navigation(days: number, keys: readonly string[], search: boolean) {
    const { from, until } = period(days);
    const [pending, top, events] = await Promise.all([
      keys.includes('report.read')
        ? this.db.chatReport.count({ where: { status: 'pending' } })
        : 0,
      search && keys.includes('course.read') ? this.top(from, until) : [],
      this.events(from, until),
    ]);
    return { pending, top, events };
  }
  async overview(days: number) {
    const { from, previous, until } = period(days);
    // Prisma DateTime without a database timezone is stored as UTC.
    const [
      students,
      courses,
      pending,
      media,
      decks,
      timeline,
      distribution,
      top,
      events,
    ] = await this.db.$transaction(
      [
        this.db.userRole.count({ where: { role: 'student' } }),
        this.db.course.count({
          where: { status: 'published', exam_type: { status: 'active' } },
        }),
        this.db.chatReport.count({ where: { status: 'pending' } }),
        this.db.mediaAsset.count(),
        this.db.flashcardDeck.count(),
        this.db.$queryRaw<Day[]>`
 WITH bounds AS (SELECT ${previous.toISOString()}::timestamptz AS lo,${until.toISOString()}::timestamptz AS hi),
 activity AS (
 SELECT completed_at AS stamp,1 AS kind FROM lesson_progress,bounds WHERE status='completed' AND completed_at>=lo AND completed_at<hi
 UNION ALL SELECT submitted_at AT TIME ZONE 'UTC',2 FROM attempts,bounds WHERE submitted_at>=lo AT TIME ZONE 'UTC' AND submitted_at<hi AT TIME ZONE 'UTC'
 UNION ALL SELECT created_at,3 FROM user_roles,bounds WHERE role='student' AND created_at>=lo AND created_at<hi
 UNION ALL SELECT created_at,4 FROM courses,bounds WHERE status='published' AND created_at>=lo AND created_at<hi
 UNION ALL SELECT issued_at AT TIME ZONE 'UTC',5 FROM credentials,bounds WHERE issued_at>=lo AT TIME ZONE 'UTC' AND issued_at<hi AT TIME ZONE 'UTC'
 ), calendar AS (SELECT generate_series(lo AT TIME ZONE 'Asia/Ho_Chi_Minh',(hi AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '1 day',interval '1 day') AS d FROM bounds)
 SELECT to_char(d,'YYYY-MM-DD') AS date,
 (count(*) FILTER(WHERE kind=1))::int lessons,(count(*) FILTER(WHERE kind=2))::int tests,
 (count(*) FILTER(WHERE kind=3))::int students,(count(*) FILTER(WHERE kind=4))::int courses,
 (count(*) FILTER(WHERE kind=5))::int credentials
 FROM calendar LEFT JOIN activity ON (stamp AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d::date GROUP BY d ORDER BY d`,
        this.db.$queryRaw<
          Distribution[]
        >`SELECT e.code AS name,count(*)::int AS count FROM attempts a JOIN test_versions v ON a.test_version_id=v.id JOIN tests t ON v.test_id=t.id JOIN exam_types e ON t.exam_type_id=e.id
 WHERE a.submitted_at>=${from.toISOString()}::timestamptz AT TIME ZONE 'UTC' AND a.submitted_at<${until.toISOString()}::timestamptz AT TIME ZONE 'UTC' GROUP BY e.code ORDER BY count DESC,e.code`,
        this.top(from, until),
        this.events(from, until),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      students,
      courses,
      pending,
      media,
      decks,
      distribution,
      top,
      events,
      daily: timeline.slice(days),
      previous: timeline.slice(0, days),
    };
  }
}
