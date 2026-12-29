import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { requireDelivery } from '../lessons/chat-safety.service.js';
import type { Command } from './dto/groups.dto.js';
type Tx = Prisma.TransactionClient;
function key(group_id: string, user_id: string) {
  return { group_id_user_id: { group_id, user_id } };
}
async function signal(tx: Tx, id: string, removed?: string) {
  await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':groups-changed') FROM study_group_members WHERE group_id=${id}::uuid`;
  if (removed)
    await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${removed} || ':groups-changed')`;
}
@Injectable()
export class GroupsService {
  constructor(private readonly db: PrismaService) {}
  async list(me: string) {
    const rows = await this.db.studyGroupMember.findMany({
      where: { user_id: me },
      select: {
        role: true,
        group: { select: { id: true, name: true, created_at: true } },
      },
      orderBy: { group: { created_at: 'desc' } },
    });
    return rows.map(({ role, group }) => ({
      role,
      id: group.id,
      name: group.name,
    }));
  }
  create(me: string, name: string) {
    return this.db.$transaction(async (tx) => {
      const { id } = await tx.studyGroup.create({
        data: { name, members: { create: { user_id: me, role: 'owner' } } },
        select: { id: true },
      });
      await signal(tx, id);
      return { id };
    });
  }
  private run<T>(
    me: string,
    id: string,
    fn: (tx: Tx, role: string) => Promise<T>,
    pending = false,
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM study_groups WHERE id=${id}::uuid FOR UPDATE`;
      const row = await tx.studyGroupMember.findUnique({ where: key(id, me) });
      if (!row || (!pending && row.role === 'invited'))
        throw new ForbiddenException('Bạn chưa tham gia nhóm.');
      return fn(tx, row.role);
    });
  }
  history(me: string, id: string, before?: string) {
    return this.run(me, id, async (tx, role) => {
      const members = await tx.studyGroupMember.findMany({
        where: {
          group_id: id,
          ...(role === 'member' ? { role: { not: 'invited' } } : {}),
        },
        select: {
          user_id: true,
          role: true,
          user: { select: { display_name: true } },
        },
        orderBy: { user_id: 'asc' },
      });
      const rows = await tx.studyGroupMessage.findMany({
        where: {
          group_id: id,
          ...(before ? { id: { lt: BigInt(before) } } : {}),
        },
        orderBy: { id: 'desc' },
        take: 51,
        include: { sender: { select: { display_name: true } } },
      });
      return {
        me,
        role,
        members: members.map((m) => ({
          id: m.user_id,
          name: m.user.display_name,
          role: m.role,
        })),
        more: rows.length > 50,
        messages: rows
          .slice(0, 50)
          .reverse()
          .map((m) => ({
            id: String(m.id),
            mine: m.sender_id === me,
            name: m.sender.display_name,
            body: m.body,
            time: m.created_at,
          })),
      };
    });
  }
  send(me: string, id: string, body: string) {
    return this.run(me, id, async (tx) => {
      const msg = await tx.studyGroupMessage.create({
        data: { group_id: id, sender_id: me, body },
      });
      await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':groups-changed') FROM study_group_members WHERE group_id=${id}::uuid AND role <> 'invited'`;
      return { id: String(msg.id) };
    });
  }
  command(me: string, id: string, c: Command) {
    return this.run(
      me,
      id,
      async (tx, role) => {
        const members = tx.studyGroupMember,
          owner = role === 'owner',
          manager = owner || role === 'admin';
        const mine = key(id, me),
          action = c.action;
        let removed: string | undefined;
        if (action === 'accept' || action === 'decline') {
          if (role !== 'invited')
            throw new ConflictException('Lời mời không còn hiệu lực.');
          if (action === 'accept')
            await members.update({ where: mine, data: { role: 'member' } });
          else {
            await members.delete({ where: mine });
            removed = me;
          }
        } else if (action === 'leave' && role !== 'invited' && !owner) {
          await members.delete({ where: mine });
          removed = me;
        } else if (action === 'delete' && owner) {
          await signal(tx, id);
          await tx.studyGroup.delete({ where: { id } });
          return { id };
        } else if (c.action === 'rename' && manager) {
          await tx.studyGroup.update({ where: { id }, data: { name: c.name } });
        } else if ('user' in c && manager && me !== c.user) {
          const where = key(id, c.user),
            target = await members.findUnique({ where });
          if (action === 'invite') {
            if (target)
              throw new ConflictException(
                'Học viên đã có trong nhóm hoặc đang chờ xác nhận.',
              );
            if (
              !(await tx.user.findFirst({
                where: {
                  id: c.user,
                  status: 'active',
                  profile_public: true,
                  roles: { some: { role: 'student' } },
                },
                select: { id: true },
              }))
            )
              throw new NotFoundException();
            await requireDelivery(tx, me, c.user);
            await members.create({
              data: { group_id: id, user_id: c.user, role: 'invited' },
            });
          } else if (
            !target ||
            target.role === 'owner' ||
            (!owner && target.role === 'admin')
          )
            throw new ForbiddenException();
          else if (action === 'remove') {
            await members.delete({ where });
            removed = c.user;
          } else if (owner && target.role !== 'invited') {
            if (action === 'transfer')
              await members.update({ where: mine, data: { role: 'admin' } });
            await members.update({
              where,
              data: {
                role:
                  action === 'transfer'
                    ? 'owner'
                    : action === 'promote'
                      ? 'admin'
                      : 'member',
              },
            });
          } else throw new ForbiddenException();
        } else throw new ForbiddenException();
        await signal(tx, id, removed);
        return { id };
      },
      true,
    );
  }
}
