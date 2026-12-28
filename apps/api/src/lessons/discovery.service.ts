import type { PrismaService } from '../prisma/prisma.service.js';
import { scoredDays } from '../flashcards/quest.service.js';
import { levelAt, titleAt } from '../flashcards/level.service.js';
import { localDay, activitySummary } from './student-home.service.js';
import type { DiscoveryQuery } from './dto/discovery.dto.js';

type Row = {
  same_goal: boolean;
  same_course: boolean;
  same_level: boolean;
  id: string;
  name: string;
  avatar: string | null;
  following: boolean;
  show_title: boolean;
  selected: number | null;
  xp: number;
  days: string[] | null;
  badges: string[] | null;
};
const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
    .replace(/\s+/g, ' ');

export function directory(rows: Row[], query: DiscoveryQuery, today: string) {
  const { q, level, tier, follow, sort } = query;
  const term = normalize(q);
  const items = rows.flatMap((r) => {
    if (
      !normalize(r.name).includes(term) ||
      (follow && r.following !== (follow === 2))
    )
      return [];
    const n = levelAt(r.xp).level;
    const title = r.show_title ? titleAt(n, r.selected) : null;
    if (level && (!title || Math.min(4, 1 + Math.floor(n / 5)) !== level))
      return [];
    if (tier && title?.tier !== tier) return [];
    return [
      {
        matches: [
          ...(r.same_goal ? ['goal'] : []),
          ...(r.same_course ? ['course'] : []),
          ...(r.same_level ? ['level'] : []),
        ],
        id: r.id,
        name: r.name,
        avatar: r.avatar,
        following: r.following,
        badges: r.badges,
        level: title ? n : null,
        tier: title?.tier ?? null,
        xp: r.days ? r.xp : null,
        days: r.days ? activitySummary(today, r.days).streak : null,
      },
    ];
  });
  items.sort((a, b) => {
    const diff =
      sort === 1
        ? (b.xp ?? -1) - (a.xp ?? -1)
        : sort === 2
          ? (b.days ?? -1) - (a.days ?? -1)
          : sort === 0
            ? b.matches.length - a.matches.length ||
              Number(a.following) - Number(b.following)
            : 0;
    return (
      diff ||
      a.name.localeCompare(b.name, 'vi') * (sort === 4 ? -1 : 1) ||
      a.id.localeCompare(b.id)
    );
  });
  const pages = Math.ceil(items.length / 9),
    page = Math.min(query.page, pages || 1);
  return {
    items: items.slice((page - 1) * 9, page * 9),
    total: items.length,
    following: rows.filter((r) => r.following).length,
    page,
    pages,
  };
}

export async function discoverLearners(
  db: PrismaService,
  me: string,
  query: DiscoveryQuery,
) {
  const today = localDay(new Date());
  const rows = await db.$queryRaw<Row[]>`
 ${scoredDays(today)}, scores AS (SELECT user_id,sum(xp)::int xp FROM points GROUP BY user_id),
 activity AS (
 SELECT user_id,day AS d FROM study_days
 UNION SELECT f.user_id,(r.reviewed_at::timestamp+interval '7 hours')::date FROM flashcard_reviews r JOIN flashcards f ON f.id=r.flashcard_id
 UNION SELECT user_id,(submitted_at+interval '7 hours')::date FROM attempts WHERE submitted_at IS NOT NULL
 UNION SELECT e.user_id,(p.completed_at::timestamp+interval '7 hours')::date FROM lesson_progress p JOIN enrollments e ON e.id=p.enrollment_id WHERE p.status='completed' AND p.completed_at IS NOT NULL
 ), dates AS (SELECT user_id,array_agg(to_char(d,'YYYY-MM-DD')) days FROM activity GROUP BY user_id)
 SELECT u.id,u.display_name AS name,CASE WHEN u.share_avatar THEN u.avatar END avatar,
 coalesce(u.share_matching AND u.learning_goal=viewer.learning_goal,false) AS same_goal,
 coalesce(u.share_matching AND u.english_level=viewer.english_level,false) AS same_level,
 u.share_matching AND EXISTS(
   SELECT 1 FROM enrollments mine
   JOIN enrollments peer ON peer.course_id=mine.course_id AND peer.user_id=u.id
   JOIN courses c ON c.id=mine.course_id
   WHERE mine.user_id=viewer.id AND mine.status='active' AND peer.status='active' AND c.status='published'
 ) AS same_course,
 u.share_title AS show_title,u.selected_title_tier AS selected,
 CASE WHEN u.share_stats OR u.share_title THEN coalesce(s.xp,0) ELSE 0 END xp,
 CASE WHEN u.share_stats THEN coalesce(d.days,ARRAY[]::text[]) END days,
 CASE WHEN u.share_badges THEN ARRAY(SELECT code::text FROM flashcard_badges WHERE user_id=u.id ORDER BY earned_on DESC,code) END badges,
 EXISTS(SELECT 1 FROM learner_follows WHERE follower_id=${me}::uuid AND followed_id=u.id) AS following
 FROM users u JOIN users viewer ON viewer.id=${me}::uuid LEFT JOIN scores s ON s.user_id=u.id LEFT JOIN dates d ON d.user_id=u.id
 WHERE u.profile_public AND u.status='active' AND u.id<>${me}::uuid AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role='student')`;
  return directory(rows, query, today);
}
