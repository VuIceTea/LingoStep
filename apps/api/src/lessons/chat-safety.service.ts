import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  Policy,
  Preference,
  Report,
  Review,
  Queue,
} from './dto/chat-safety.dto.js';

type Access = {
  blocked: boolean;
  restricted: boolean;
  muted: boolean;
  silent: boolean;
  allowed: boolean;
};
export async function chatAccess(
  tx: Prisma.TransactionClient,
  me: string,
  peer: string,
) {
  const [row] = await tx.$queryRaw<Access[]>`
 SELECT coalesce(mine.blocked,false) blocked,coalesce(mine.muted,false) muted,
 coalesce(mine.blocked,false) OR coalesce(theirs.blocked,false) restricted,
 coalesce(theirs.muted,false) silent,
 (u.message_policy='everyone' OR (u.message_policy='following' AND EXISTS(
 SELECT 1 FROM learner_follows WHERE follower_id=u.id AND followed_id=${me}::uuid))) allowed
 FROM users u LEFT JOIN chat_preferences mine ON mine.owner_id=${me}::uuid AND mine.peer_id=u.id
 LEFT JOIN chat_preferences theirs ON theirs.owner_id=u.id AND theirs.peer_id=${me}::uuid
 WHERE u.id=${peer}::uuid AND u.id<>${me}::uuid`;
  if (!row) throw new NotFoundException();
  return row;
}
export async function requireDelivery(
  tx: Prisma.TransactionClient,
  me: string,
  peer: string,
) {
  const a = await chatAccess(tx, me, peer);
  if (a.restricted || !a.allowed)
    throw new ForbiddenException('Không thể liên hệ học viên này.');
  return a.silent;
}
@Injectable()
export class ChatSafetyService {
  constructor(private db: PrismaService) {}
  async settings(me: string) {
    const user = await this.db.user.findUniqueOrThrow({
      where: { id: me },
      select: {
        message_policy: true,
        chatPreferences: {
          where: { OR: [{ blocked: true }, { muted: true }] },
          select: {
            blocked: true,
            muted: true,
            peer: { select: { id: true, display_name: true } },
          },
          orderBy: { peer_id: 'asc' },
        },
      },
    });
    return {
      policy: user.message_policy,
      peers: user.chatPreferences.map((p) => ({
        id: p.peer.id,
        name: p.peer.display_name,
        blocked: p.blocked,
        muted: p.muted,
      })),
    };
  }
  async policy(me: string, { policy }: Policy) {
    await this.db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: me },
        data: { message_policy: policy },
      });
      await tx.$executeRaw`SELECT pg_notify('lingostep_messages',peer::text) FROM (
 SELECT ${me}::uuid peer UNION SELECT sender_id FROM direct_messages WHERE recipient_id=${me}::uuid
 UNION SELECT recipient_id FROM direct_messages WHERE sender_id=${me}::uuid) contacts`;
    });
    return { policy };
  }
  async preference(me: string, peer: string, { kind, active }: Preference) {
    if (me === peer) throw new NotFoundException();
    await this.db.$transaction(async (tx) => {
      const pair = { owner_id: me, peer_id: peer };
      if (
        active &&
        !(await tx.user.findFirst({
          where: {
            id: peer,
            status: 'active',
            profile_public: true,
            roles: { some: { role: 'student' } },
          },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      if (active)
        await tx.chatPreference.upsert({
          where: { owner_id_peer_id: pair },
          create: { ...pair, [kind]: true },
          update: { [kind]: true },
        });
      else
        await tx.chatPreference.updateMany({
          where: pair,
          data: { [kind]: false },
        });
      await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me})`;
      if (kind === 'blocked')
        await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${peer})`;
    });
    return { ok: true };
  }
  async report(me: string, peer: string, input: Report) {
    if (me === peer) throw new NotFoundException();
    const msg = input.message
      ? await this.db.directMessage.findFirst({
          where: {
            id: BigInt(input.message),
            sender_id: peer,
            recipient_id: me,
            recipient_hidden: false,
            recalled_at: null,
          },
          select: { id: true, body: true, file_name: true, lesson_id: true },
        })
      : null;
    if (input.message && !msg) throw new NotFoundException();
    if (
      !msg &&
      !(await this.db.user.findFirst({
        where: {
          id: peer,
          status: 'active',
          profile_public: true,
          roles: { some: { role: 'student' } },
        },
        select: { id: true },
      }))
    )
      throw new NotFoundException();
    const result = await this.db.chatReport.createMany({
      skipDuplicates: true,
      data: [
        {
          reporter_id: me,
          subject_id: peer,
          reason: input.reason,
          details: input.details,
          message_id: msg?.id,
          evidence: msg?.body ?? msg?.file_name ?? msg?.lesson_id ?? null,
        },
      ],
    });
    if (!result.count) throw new ConflictException('Báo cáo đang chờ xử lý.');
    return { status: 'pending' };
  }
  async list({ status, page }: Queue) {
    const rows = await this.db.chatReport.findMany({
      where: { status },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * 25,
      take: 26,
    });
    return {
      more: rows.length > 25,
      items: rows
        .slice(0, 25)
        .map((r) => ({ ...r, message_id: r.message_id?.toString() ?? null })),
    };
  }
  async review(me: string, id: string, { status }: Review) {
    const r = await this.db.chatReport.updateMany({
      where: {
        id,
        status: 'pending',
        NOT: [{ reporter_id: me }, { subject_id: me }],
      },
      data: { status, reviewed_at: new Date(), reviewer_id: me },
    });
    if (!r.count) throw new NotFoundException();
    return { status };
  }
}
