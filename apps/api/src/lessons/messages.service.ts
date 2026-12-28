import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { NotificationLiveService } from '../notifications/notification-live.service.js';
import type { SendInput } from './dto/messages.dto.js';
import { learnerLevel } from '../flashcards/level.service.js';

function shared(me: string, peer: string) {
  const enrolled = (user_id: string) => ({
    enrollments: { some: { user_id, status: { in: ['active', 'completed'] } } },
  });
  return {
    course: { status: 'published', AND: [enrolled(me), enrolled(peer)] },
  };
}
async function changed(tx: Prisma.TransactionClient, me: string, peer: string) {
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
      WHERE recipient_id=${me}::uuid AND read_at IS NULL AND u.profile_public AND u.status='active'
      AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role='student')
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
      }[]
    >`
 WITH history AS (
 SELECT *,CASE WHEN sender_id=${me}::uuid THEN recipient_id ELSE sender_id END peer FROM direct_messages
 WHERE sender_id=${me}::uuid OR recipient_id=${me}::uuid
 ), latest AS (
 SELECT DISTINCT ON(peer) *, (count(*) FILTER(WHERE read_at IS NULL AND recipient_id=${me}::uuid) OVER(PARTITION BY peer))::int unread
 FROM history ORDER BY peer,id DESC)
 SELECT u.id,u.display_name AS name,CASE WHEN u.share_avatar THEN u.avatar END avatar,
 left(m.body,120) AS preview,m.sender_id=${me}::uuid AS own,m.created_at AS at,m.unread
 FROM latest m JOIN users u ON u.id=m.peer
 WHERE u.profile_public AND u.status='active' AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role='student')
 ORDER BY m.id DESC`;
    const online = this.live.onlineIds();
    return rows.map((r) => ({ ...r, online: online.has(r.id) }));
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
  async history(me: string, id: string, before?: string) {
    const p = await this.peer(this.db, me, id);
    const messages = await this.db.directMessage.findMany({
      where: {
        OR: [
          { sender_id: me, recipient_id: id },
          { sender_id: id, recipient_id: me },
        ],
        ...(before ? { id: { lt: BigInt(before) } } : {}),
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
        body: m.body,
        lesson: m.lesson_id,
        at: m.created_at,
        read: !!m.read_at,
      }));
    if (before) return { items, more: messages.length > 50 };
    const viewer = await this.db.user.findUniqueOrThrow({
      where: { id: me },
      select: {
        profile_public: true,
        share_matching: true,
        learning_goal: true,
        english_level: true,
      },
    });
    const sharing = viewer.share_matching && p.share_matching;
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
      items,
      more: messages.length > 50,
      lessons,
      canSend: viewer.profile_public,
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
        online: messages.length > 0 && this.live.onlineIds().has(id),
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
      const msg = await tx.directMessage.create({
        data: {
          sender_id: me,
          recipient_id: id,
          ...('lesson' in input
            ? { lesson_id: input.lesson }
            : { body: input.body }),
        },
      });
      await changed(tx, me, [id, 'incoming', me, msg.id].join(':'));
      return { id: String(msg.id) };
    });
  }
  async read(me: string, id: string, through: string) {
    return this.db.$transaction(async (tx) => {
      const result = await tx.directMessage.updateMany({
        where: {
          sender_id: id,
          recipient_id: me,
          read_at: null,
          id: { lte: BigInt(through) },
        },
        data: { read_at: new Date() },
      });
      if (result.count) await changed(tx, me, id);
      return { count: result.count };
    });
  }
}
