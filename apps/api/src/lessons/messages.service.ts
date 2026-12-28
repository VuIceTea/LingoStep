import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { chatAccess, requireDelivery } from './chat-safety.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationLiveService } from '../notifications/notification-live.service.js';
import type { LibraryQuery, SendInput } from './dto/messages.dto.js';
import { learnerLevel } from '../flashcards/level.service.js';

function shared(me: string, peer: string) {
  const enrolled = (user_id: string) => ({
    enrollments: { some: { user_id, status: { in: ['active', 'completed'] } } },
  });
  return {
    course: { status: 'published', AND: [enrolled(me), enrolled(peer)] },
  };
}
export function visiblePair(me: string, peer: string) {
  return [
    { sender_id: me, recipient_id: peer, sender_hidden: false },
    { recipient_id: me, sender_id: peer, recipient_hidden: false },
  ];
}
export async function replyTarget(
  tx: Prisma.TransactionClient,
  me: string,
  peer: string,
  reply?: string,
) {
  if (!reply) return null;
  const result = await tx.directMessage.findFirst({
    where: { id: BigInt(reply), recalled_at: null, OR: visiblePair(me, peer) },
    select: { id: true },
  });
  if (!result) throw new NotFoundException('Tin nhắn gốc không còn khả dụng.');
  return result.id;
}
export async function changed(
  tx: Prisma.TransactionClient,
  me: string,
  peer: string,
) {
  await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me}),pg_notify('lingostep_messages',${peer})`;
}

@Injectable()
export class MessagesService {
  constructor(
    private readonly db: PrismaService,
    private readonly live: NotificationLiveService,
  ) {}
  async unread(me: string) {
    const items = await this.db.$queryRaw<
      { id: string; name: string; count: number }[]
    >`
      SELECT u.id,u.display_name AS name,count(*)::int AS count
      FROM direct_messages m JOIN users u ON u.id=m.sender_id
      WHERE recipient_id=${me}::uuid AND NOT recipient_hidden AND recalled_at IS NULL AND read_at IS NULL AND u.profile_public AND u.status='active'
      AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role='student')
      AND NOT EXISTS (SELECT 1 FROM chat_preferences c WHERE
       (c.owner_id=${me}::uuid AND c.peer_id=u.id AND (c.muted OR c.blocked)) OR
       (c.peer_id=${me}::uuid AND c.owner_id=u.id AND c.blocked))
      GROUP BY u.id ORDER BY max(m.id) DESC`;
    return {
      total: items.reduce((n, r) => n + r.count, 0),
      items: items.slice(0, 5),
    };
  }

  async typing(me: string, id: string, active: boolean) {
    if (me === id) throw new NotFoundException();
    const count = await this.db.user.count({
      where: {
        id: { in: [me, id] },
        profile_public: true,
        status: 'active',
        roles: { some: { role: 'student' } },
      },
    });
    if (count !== 2) throw new NotFoundException();
    await requireDelivery(this.db, me, id);
    const signal = [id, active ? 'typing' : 'idle', me].join(':');
    await this.db.$executeRaw`SELECT pg_notify('lingostep_messages',${signal})`;
    return { ok: true };
  }

  async inbox(me: string) {
    const rows = await this.db.$queryRaw<
      {
        id: string;
        name: string;
        avatar: string | null;
        preview: string | null;
        own: boolean;
        at: Date;
        unread: number;
        muted: boolean;
        restricted: boolean;
      }[]
    >`
 WITH history AS (
 SELECT *,CASE WHEN sender_id=${me}::uuid THEN recipient_id ELSE sender_id END peer FROM direct_messages
 WHERE (sender_id=${me}::uuid AND NOT sender_hidden) OR (recipient_id=${me}::uuid AND NOT recipient_hidden)
 ), latest AS (
 SELECT DISTINCT ON(peer) *, (count(*) FILTER(WHERE recalled_at IS NULL AND read_at IS NULL AND recipient_id=${me}::uuid) OVER(PARTITION BY peer))::int unread
 FROM history ORDER BY peer,id DESC)
 SELECT u.id,u.display_name AS name,CASE WHEN u.share_avatar THEN u.avatar END avatar,
 CASE WHEN m.recalled_at IS NOT NULL THEN 'Tin nhắn đã thu hồi' WHEN m.file_type LIKE 'image/%' THEN 'Đã gửi ảnh' WHEN m.file_type LIKE 'audio/%' THEN 'Tin nhắn thoại' WHEN m.file_key IS NOT NULL THEN 'Tệp: ' || m.file_name ELSE left(m.body,120) END AS preview,m.sender_id=${me}::uuid AS own,m.created_at AS at,m.unread,coalesce(mine.muted,false) muted,coalesce(mine.blocked,false) OR coalesce(theirs.blocked,false) restricted
 FROM latest m JOIN users u ON u.id=m.peer
 LEFT JOIN chat_preferences mine ON mine.owner_id=${me}::uuid AND mine.peer_id=m.peer
 LEFT JOIN chat_preferences theirs ON theirs.owner_id=m.peer AND theirs.peer_id=${me}::uuid
 WHERE u.profile_public AND u.status='active' AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role='student')
 ORDER BY m.id DESC`;
    const online = this.live.onlineIds();
    return rows.map((r) => ({
      ...r,
      online: !r.restricted && online.has(r.id),
    }));
  }
  async peer(tx: Prisma.TransactionClient, me: string, id: string) {
    if (me === id) throw new NotFoundException();
    const peer = await tx.user.findFirst({
      where: {
        id,
        status: 'active',
        profile_public: true,
        roles: { some: { role: 'student' } },
      },
      select: {
        display_name: true,
        share_avatar: true,
        avatar: true,
        share_title: true,
        share_matching: true,
        learning_goal: true,
        english_level: true,
      },
    });
    if (!peer) throw new NotFoundException();
    return peer;
  }
  async library(me: string, id: string, { kind, page, q }: LibraryQuery) {
    await this.peer(this.db, me, id);
    const filter = {
      pins: Prisma.sql`pinned_at IS NOT NULL`,
      images: Prisma.sql`file_type LIKE 'image/%'`,
      audio: Prisma.sql`file_type LIKE 'audio/%'`,
      files: Prisma.sql`file_key IS NOT NULL AND file_type NOT LIKE 'image/%' AND file_type NOT LIKE 'audio/%'`,
      search: Prisma.sql`(body IS NOT NULL OR file_name IS NOT NULL)`,
    }[kind];
    const order =
      kind === 'pins'
        ? Prisma.sql`pinned_at DESC,m.id DESC`
        : Prisma.sql`m.id DESC`;
    const keyword = q
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replaceAll('đ', 'd');
    const match = keyword
      ? Prisma.sql`AND strpos(lower(translate(regexp_replace(normalize(coalesce(body,file_name,''), NFD),'[\u0300-\u036f]','','g'),'Đđ','Dd')),${keyword})>0`
      : Prisma.empty;
    const rows = await this.db.$queryRaw<
      {
        id: string;
        own: boolean;
        body: string | null;
        name: string | null;
        type: string | null;
        size: number | null;
        duration: number | null;
        at: Date;
        pinned: boolean;
      }[]
    >`
     SELECT id::text AS id,sender_id=${me}::uuid AS own,body,file_name AS name,file_type AS type,file_size AS size,duration_ms AS duration,created_at AS at,pinned_at IS NOT NULL AS pinned
     FROM direct_messages m
     WHERE ((sender_id=${me}::uuid AND recipient_id=${id}::uuid AND NOT sender_hidden)
        OR (sender_id=${id}::uuid AND recipient_id=${me}::uuid AND NOT recipient_hidden))
        AND recalled_at IS NULL AND ${filter} ${match}
     ORDER BY ${order} LIMIT 13 OFFSET ${(page - 1) * 12}`;
    return {
      more: rows.length > 12,
      items: rows.slice(0, 12).map((r) => ({
        id: r.id,
        own: r.own,
        body: r.body,
        pinned: r.pinned,
        at: r.at,
        file: r.name
          ? { name: r.name, type: r.type, size: r.size, duration: r.duration }
          : null,
      })),
    };
  }
  async history(me: string, id: string, before?: string) {
    const p = await this.peer(this.db, me, id);
    const messages = await this.db.directMessage.findMany({
      where: {
        OR: visiblePair(me, id),
        ...(before ? { id: { lt: BigInt(before) } } : {}),
      },
      include: {
        reply: {
          select: {
            id: true,
            sender_id: true,
            recipient_id: true,
            body: true,
            file_name: true,
            lesson_id: true,
            recalled_at: true,
            sender_hidden: true,
            recipient_hidden: true,
          },
        },
      },
      orderBy: { id: 'desc' },
      take: 51,
    });
    const items = messages
      .slice(0, 50)
      .reverse()
      .map((m) => ({
        id: String(m.id),
        own: m.sender_id === me,
        pinned: !!m.pinned_at,
        recalled: !!m.recalled_at,
        mine: m.sender_id === me ? m.sender_reaction : m.recipient_reaction,
        theirs: m.sender_id === me ? m.recipient_reaction : m.sender_reaction,
        reply: m.reply
          ? {
              id: String(m.reply.id),
              own: m.reply.sender_id === me,
              text:
                m.reply.recalled_at ||
                !(
                  (m.reply.sender_id === me &&
                    m.reply.recipient_id === id &&
                    !m.reply.sender_hidden) ||
                  (m.reply.recipient_id === me &&
                    m.reply.sender_id === id &&
                    !m.reply.recipient_hidden)
                )
                  ? null
                  : (
                      m.reply.body ??
                      m.reply.file_name ??
                      (m.reply.lesson_id ? 'Bài học' : 'Không còn khả dụng')
                    ).slice(0, 120),
            }
          : null,
        body: m.body,
        file: m.file_key
          ? {
              name: m.file_name,
              type: m.file_type,
              size: m.file_size,
              duration: m.duration_ms,
            }
          : null,
        lesson: m.lesson_id,
        at: m.created_at,
        read: !!m.read_at,
      }));
    if (before) return { items, more: messages.length > 50 };
    const latestPin = await this.db.directMessage.findFirst({
      where: {
        OR: visiblePair(me, id),
        recalled_at: null,
        pinned_at: { not: null },
      },
      orderBy: [{ pinned_at: 'desc' }, { id: 'desc' }],
      select: { id: true, body: true, file_name: true, lesson_id: true },
    });
    const viewer = await this.db.user.findUniqueOrThrow({
      where: { id: me },
      select: {
        profile_public: true,
        share_matching: true,
        learning_goal: true,
        english_level: true,
      },
    });
    const access = await chatAccess(this.db, me, id);
    const sharing =
      !access.restricted && viewer.share_matching && p.share_matching;
    const lessons = sharing
      ? await this.db.lesson.findMany({
          where: shared(me, id),
          select: {
            id: true,
            title: true,
            course_id: true,
            course: { select: { title: true } },
          },
          orderBy: [{ course_id: 'asc' }, { position: 'asc' }],
        })
      : [];
    const level = p.share_title ? await learnerLevel(this.db, id) : null;
    return {
      pin: latestPin
        ? {
            id: String(latestPin.id),
            label: (
              latestPin.body ??
              latestPin.file_name ??
              (latestPin.lesson_id ? 'Bài học' : 'Không còn khả dụng')
            ).slice(0, 100),
          }
        : null,
      items,
      more: messages.length > 50,
      lessons,
      muted: access.muted,
      blocked: access.blocked,
      restricted: access.restricted,
      publicProfile: viewer.profile_public,
      canSend: viewer.profile_public && !access.restricted && access.allowed,
      sharing,
      peer: {
        id,
        name: p.display_name,
        goal:
          p.share_matching && viewer.learning_goal === p.learning_goal
            ? p.learning_goal
            : null,
        english:
          p.share_matching && viewer.english_level === p.english_level
            ? p.english_level
            : null,
        avatar: p.share_avatar ? p.avatar : null,
        online:
          !access.restricted &&
          messages.length > 0 &&
          this.live.onlineIds().has(id),
        title: level?.title.name,
        level: level?.level,
      },
    };
  }
  async send(me: string, id: string, input: SendInput) {
    return this.db.$transaction(async (tx) => {
      const sender = await this.peer(tx, id, me);
      const target = await this.peer(tx, me, id);
      if (
        'lesson' in input &&
        (!sender.share_matching ||
          !target.share_matching ||
          !(await tx.lesson.findFirst({
            where: { id: input.lesson, ...shared(me, id) },
            select: { id: true },
          })))
      )
        throw new NotFoundException();
      const silent = await requireDelivery(tx, me, id);
      const msg = await tx.directMessage.create({
        data: {
          reply_id: await replyTarget(tx, me, id, input.reply),
          sender_id: me,
          recipient_id: id,
          ...('lesson' in input
            ? { lesson_id: input.lesson }
            : { body: input.body }),
        },
      });
      await changed(
        tx,
        me,
        silent ? id : [id, 'incoming', me, msg.id].join(':'),
      );
      return { id: String(msg.id) };
    });
  }
  async read(me: string, id: string, through: string) {
    return this.db.$transaction(async (tx) => {
      const result = await tx.directMessage.updateMany({
        where: {
          sender_id: id,
          recipient_id: me,
          recipient_hidden: false,
          recalled_at: null,
          read_at: null,
          id: { lte: BigInt(through) },
        },
        data: { read_at: new Date() },
      });
      if (result.count) {
        const access = await chatAccess(tx, me, id);
        if (!access.restricted) await changed(tx, me, id);
        else await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me})`;
      }
      return { count: result.count };
    });
  }
}
