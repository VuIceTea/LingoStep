import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { scoredDays } from '../flashcards/quest.service.js';
import { levelAt, titleAt } from '../flashcards/level.service.js';
import { localDay } from './student-home.service.js';
import type {
  Cheer,
  FeedQuery,
  CommentInput,
  CommentQuery,
} from './dto/feed.dto.js';

const size = 10;
type Person = {
  id: string;
  name: string;
  avatar: string | null;
  selected: number | null;
  xp: number | null;
};
type EventRow = {
  owner: string;
  key: string;
  kind: string;
  day: string;
  label: string;
  comments: number;
  cheers: number;
  active: boolean;
};

// Apply the same audience and visibility rules on reads and reactions.
function source(me: string, owner?: string, allowSelf = false) {
  const audience =
    allowSelf && owner === me
      ? Prisma.sql`SELECT id FROM users WHERE id=${me}::uuid AND profile_public AND status='active'`
      : Prisma.sql`SELECT u.id FROM learner_follows f
    JOIN users u ON u.id=f.followed_id JOIN user_roles r ON r.user_id=u.id AND r.role='student'
    WHERE f.follower_id=${me}::uuid AND u.status='active' AND u.profile_public
    ${owner ? Prisma.sql`AND u.id=${owner}::uuid` : Prisma.empty}`;
  return Prisma.sql`${scoredDays(localDay(new Date()), undefined, undefined, Prisma.sql`AND user_id IN (${audience})`)},
    people AS (
      SELECT id,display_name,avatar,share_avatar,share_title,share_stats,share_badges,
        share_milestones,share_courses,selected_title_tier
      FROM users WHERE id IN (${audience})
    ), daily_totals AS (
      SELECT user_id,day,sum(xp) OVER(PARTITION BY user_id ORDER BY day)::bigint AS total FROM points
    )`;
}

function events(me: string, owner?: string, allowSelf = false) {
  return Prisma.sql`${source(me, owner, allowSelf)}, counts AS (
    SELECT user_id,day,total AS amount,'xp' AS category,1000 AS step FROM daily_totals
    UNION ALL
    SELECT user_id,first_day,row_number() OVER(PARTITION BY user_id ORDER BY first_day),'cards',100
      FROM (SELECT a.user_id,a.card_id,min(day) first_day FROM flashcard_activity a
        JOIN people p ON p.id=a.user_id WHERE reviewed AND p.share_milestones GROUP BY a.user_id,a.card_id) cards
    UNION ALL
    SELECT user_id,(submitted_at+interval '7 hours')::date,
      row_number() OVER(PARTITION BY user_id ORDER BY submitted_at),'tests',10
      FROM attempts a JOIN people p ON p.id=a.user_id WHERE submitted_at IS NOT NULL AND p.share_milestones
  ), levels AS (
    SELECT user_id,day,floor((1+sqrt(1+8.0*total/100))/2)::int AS lvl FROM daily_totals
  ), changes AS (
    SELECT *,lag(lvl,1,1) OVER(PARTITION BY user_id ORDER BY day) AS previous FROM levels
  ), events AS (
    SELECT p.id AS owner,'badge:'||b.code AS key,'badge' AS kind,b.earned_on AS day,b.code AS label
      FROM people p JOIN flashcard_badges b ON b.user_id=p.id WHERE p.share_badges
    UNION ALL
    SELECT p.id,'course:'||e.course_id,'course',(e.completed_at+interval '7 hours')::date,c.title
      FROM people p JOIN enrollments e ON e.user_id=p.id JOIN courses c ON c.id=e.course_id
      WHERE p.share_courses AND e.status='completed' AND e.completed_at IS NOT NULL
    UNION ALL
    SELECT p.id,'level:'||n,'level',d.day,n::text FROM changes d JOIN people p ON p.id=d.user_id
      CROSS JOIN LATERAL generate_series(d.previous+1,d.lvl) n WHERE p.share_title
    UNION ALL
    SELECT p.id,category||':'||(amount/step*step),'milestone',min(day),(amount/step*step)::text
      FROM counts c JOIN people p ON p.id=c.user_id WHERE p.share_milestones AND amount>=step
      GROUP BY p.id,category,amount/step*step
  )`;
}

@Injectable()
export class FeedService {
  constructor(private readonly db: PrismaService) {}

  list(me: string, query: FeedQuery) {
    return this.db.$transaction(
      async (tx) => {
        const people = await tx.$queryRaw<Person[]>`${source(me)}
        SELECT p.id,p.display_name AS name,CASE WHEN share_avatar THEN avatar END AS avatar,
          selected_title_tier AS selected, CASE WHEN share_title THEN coalesce(t.xp,0)::int END AS xp
        FROM people p LEFT JOIN (SELECT user_id,max(total) xp FROM daily_totals GROUP BY user_id) t ON t.user_id=p.id
        ORDER BY name,p.id`;
        const rows = await tx.$queryRaw<EventRow[]>`${events(me, query.owner)}
        SELECT e.owner,e.key,e.kind,e.label,to_char(e.day,'YYYY-MM-DD') AS day,
          (SELECT count(*)::int FROM feed_comments fc WHERE fc.owner_id=e.owner AND fc.event_key=e.key) AS comments,
          count(c.actor_id)::int AS cheers, coalesce(bool_or(c.actor_id=${me}::uuid),false) AS active
        FROM events e LEFT JOIN feed_cheers c ON c.owner_id=e.owner AND c.event_key=e.key
        WHERE (${query.kind}='all' OR e.kind=${query.kind})
        GROUP BY e.owner,e.key,e.kind,e.label,e.day
        ORDER BY e.day DESC,e.owner,e.key LIMIT ${size + 1} OFFSET ${(query.page - 1) * size}`;
        return {
          people: people.map(({ id, name, avatar, selected, xp }) => {
            if (xp === null) return { id, name, avatar };
            const { level } = levelAt(xp);
            return { id, name, avatar, level, title: titleAt(level, selected) };
          }),
          items: rows.slice(0, size),
          more: rows.length > size,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async accessible(
    tx: Prisma.TransactionClient,
    me: string,
    owner: string,
    key: string,
  ) {
    const [event] = await tx.$queryRaw<
      { kind: string; label: string; name: string }[]
    >`
      ${events(me, owner, true)}
      SELECT e.kind,e.label,p.display_name AS name FROM events e JOIN people p ON p.id=e.owner
      WHERE e.key=${key} LIMIT 1`;
    if (!event) throw new NotFoundException();
    return event;
  }

  comments(me: string, { owner, key, page }: CommentQuery) {
    return this.db.$transaction(
      async (tx) => {
        const event = await this.accessible(tx, me, owner, key);
        const where = { owner_id: owner, event_key: key };
        const author = { select: { display_name: true } };
        const total = await tx.feedComment.count({ where });
        const rows = await tx.feedComment.findMany({
          where,
          orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          take: 15,
          skip: (page - 1) * 15,
          select: {
            id: true,
            body: true,
            created_at: true,
            author_id: true,
            author,
            parent: { select: { body: true, author } },
          },
        });
        return {
          event,
          total,
          items: rows.map((row) => ({
            id: row.id,
            body: row.body,
            createdAt: row.created_at,
            name: row.author.display_name,
            mine: row.author_id === me,
            owner: row.author_id === owner,
            parent: row.parent
              ? {
                  name: row.parent.author.display_name,
                  body: row.parent.body.slice(0, 120),
                }
              : null,
          })),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  comment(me: string, { owner, key, body, parentId }: CommentInput) {
    return this.db.$transaction(
      async (tx) => {
        await this.accessible(tx, me, owner, key);
        const thread = { owner_id: owner, event_key: key };
        const parent = parentId
          ? await tx.feedComment.findFirst({
              where: { ...thread, id: parentId },
              select: { author_id: true },
            })
          : null;
        if (parentId && !parent) throw new NotFoundException();
        const row = await tx.feedComment.create({
          data: { ...thread, author_id: me, parent_id: parentId, body },
          select: { id: true, author: { select: { display_name: true } } },
        });
        const recipients = new Set([owner]);
        if (
          parent &&
          parent.author_id !== me &&
          (parent.author_id === owner ||
            (await tx.learnerFollow.findUnique({
              where: {
                follower_id_followed_id: {
                  follower_id: parent.author_id,
                  followed_id: owner,
                },
              },
            })))
        ) {
          recipients.add(parent.author_id);
        }
        recipients.delete(me);
        if (recipients.size)
          await tx.notification.createMany({
            data: [...recipients].map((user_id) => {
              const reply = parent?.author_id === user_id;
              return {
                user_id,
                type: reply ? 'feed_reply' : 'feed_comment',
                day_key: row.id,
                title: reply ? 'Có phản hồi mới' : 'Bình luận mới',
                body:
                  row.author.display_name +
                  (reply
                    ? ' đã trả lời bình luận của bạn.'
                    : ' đã bình luận về hoạt động của bạn.'),
                data: { owner, key, commentId: row.id },
              };
            }),
          });
        return { id: row.id };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  cheer(me: string, { owner, key, active }: Cheer) {
    return this.db.$transaction(async (tx) => {
      const found = await tx.$queryRaw<
        { kind: string; label: string }[]
      >`${events(me, owner)}
        SELECT kind,label FROM events WHERE key=${key} LIMIT 1`;
      if (!found.length) throw new NotFoundException();
      const event = { owner_id: owner, event_key: key };
      const row = { ...event, actor_id: me };
      if (active) {
        const added = await tx.feedCheer.createMany({
          data: [row],
          skipDuplicates: true,
        });
        if (added.count) {
          const sender = await tx.user.findUniqueOrThrow({
            where: { id: me },
            select: { display_name: true },
          });
          const { kind, label } = found[0];
          const activity =
            kind === 'level'
              ? 'đạt cấp ' + label
              : kind === 'course'
                ? 'hoàn thành khóa học ' + label
                : kind === 'badge'
                  ? 'mở khóa huy hiệu mới'
                  : 'đạt cột mốc ' +
                    label +
                    (key.startsWith('cards:')
                      ? ' thẻ đã ôn'
                      : key.startsWith('tests:')
                        ? ' lượt thi'
                        : ' XP');
          await tx.notification.createMany({
            data: [
              {
                user_id: owner,
                type: 'feed_cheer',
                day_key: me + ':' + key,
                title: 'Bạn nhận được lời chúc mừng!',
                body:
                  sender.display_name + ' đã chúc mừng bạn ' + activity + '.',
                data: { kind, key },
              },
            ],
            skipDuplicates: true,
          });
        }
      } else await tx.feedCheer.deleteMany({ where: row });
      return { active, cheers: await tx.feedCheer.count({ where: event }) };
    });
  }
}
