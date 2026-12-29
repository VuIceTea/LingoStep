import {
  Injectable,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { requireDelivery } from '../lessons/chat-safety.service.js';
import { MessageFilesService } from '../lessons/message-files.service.js';
import type { ChatUpload } from '../lessons/dto/message-file.dto.js';
import { cursor } from '../lessons/dto/messages.dto.js';
import type { Study, History, Command } from './dto/groups.dto.js';
const publicCourse = { status: 'published', exam_type: { status: 'active' } };
const visibleVersion = { status: 'published', published_at: { not: null } };
const publicTest = {
  archived_at: null,
  exam_type: { status: 'active' },
  testVersions: { some: visibleVersion },
};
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
  constructor(
    private readonly db: PrismaService,
    private readonly files: MessageFilesService,
  ) {}
  async list(me: string) {
    return this.db.$queryRaw<
      {
        id: string;
        name: string;
        role: string;
        muted: boolean;
        unread: number;
        mentioned: boolean;
      }[]
    >`
    SELECT g.id,g.name,m.role,m.muted,count(t.id)::int unread,
      coalesce(bool_or(m.user_id=ANY(t.mentions)),false) mentioned
    FROM study_group_members m JOIN study_groups g ON g.id=m.group_id
    LEFT JOIN study_group_messages t ON t.group_id=m.group_id AND m.role<>'invited'
      AND t.id>m.read_through AND t.sender_id<>m.user_id AND t.recalled_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM study_group_hidden h WHERE h.message_id=t.id AND h.user_id=m.user_id)
    WHERE m.user_id=${me}::uuid
    GROUP BY g.id,m.group_id,m.user_id ORDER BY g.created_at DESC`;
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
  history(me: string, id: string, before?: string, filter: History = {}) {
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
      const { kind, q } = filter;
      const search = q?.replace(/[\\%_]/g, (char) => '\\' + char);

      const image = { startsWith: 'image/' },
        audio = { startsWith: 'audio/' };
      const category: Prisma.StudyGroupMessageWhereInput =
        kind === 'study'
          ? { study_kind: { not: null } }
          : kind === 'pins'
            ? { pinned_at: { not: null } }
            : kind === 'images'
              ? { file_type: image }
              : kind === 'audio'
                ? { file_type: audio }
                : kind === 'files'
                  ? {
                      file_key: { not: null },
                      NOT: [{ file_type: image }, { file_type: audio }],
                    }
                  : {};
      const rows = await tx.studyGroupMessage.findMany({
        where: {
          group_id: id,
          hidden: { none: { user_id: me } },
          ...(kind || search ? { recalled_at: null } : {}),
          ...category,
          ...(search
            ? {
                OR: [
                  { body: { contains: search, mode: 'insensitive' as const } },
                  {
                    file_name: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                ],
              }
            : {}),
          ...(before ? { id: { lt: BigInt(before) } } : {}),
        },
        orderBy: { id: 'desc' },
        take: 51,
        include: {
          responses: {
            select: {
              user_id: true,
              vote: true,
              remind_at: true,
              sent_at: true,
            },
          },
          reactions: { select: { emoji: true, user_id: true } },
          reply: {
            select: {
              hidden: { where: { user_id: me }, select: { user_id: true } },
              recalled_at: true,
              body: true,
              file_name: true,
              sender: { select: { display_name: true } },
            },
          },
          sender: { select: { display_name: true } },
        },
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
            pinned: !!m.pinned_at,
            recalled: !!m.recalled_at,
            mentioned: m.mentions.includes(me),
            body: m.body,
            study: m.study_kind
              ? {
                  kind: m.study_kind,
                  start: m.starts_at,
                  path: m.resource_path,
                  options: m.choices.map((text, i) => ({
                    text,
                    count: m.responses.filter((r) => r.vote === i).length,
                  })),
                  choice:
                    m.responses.find((r) => r.user_id === me)?.vote ?? null,
                  reminder:
                    m.responses.find((r) => r.user_id === me)?.remind_at ??
                    null,
                  sent: !!m.responses.find((r) => r.user_id === me)?.sent_at,
                }
              : null,
            file: m.file_key
              ? {
                  name: m.file_name,
                  type: m.file_type,
                  size: m.file_size,
                  duration: m.duration_ms,
                }
              : null,
            reply:
              m.reply && !m.reply.hidden.length && !m.reply.recalled_at
                ? {
                    name: m.reply.sender.display_name,
                    body: m.reply.file_name ?? m.reply.body.slice(0, 160),
                  }
                : null,
            reactions: [...new Set(m.reactions.map((r) => r.emoji))].map(
              (emoji) => ({
                emoji,
                count: m.reactions.filter((r) => r.emoji === emoji).length,
                mine: m.reactions.some(
                  (r) => r.emoji === emoji && r.user_id === me,
                ),
              }),
            ),
            time: m.created_at,
          })),
      };
    });
  }
  resources(me: string, id: string) {
    return this.run(me, id, async (tx) => ({
      course: await tx.course.findMany({
        where: publicCourse,
        select: { id: true, title: true },
        orderBy: { title: 'asc' },
      }),
      test: (
        await tx.test.findMany({
          where: publicTest,
          select: {
            id: true,
            testVersions: {
              where: visibleVersion,
              orderBy: { published_at: 'desc' },
              take: 1,
              select: { title_snapshot: true },
            },
          },
        })
      ).map((t) => ({ id: t.id, title: t.testVersions[0].title_snapshot })),
      deck: (
        await tx.flashcardDeck.findMany({
          where: { user_id: me, cards: { some: {} } },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        })
      ).map((d) => ({ id: d.id, title: d.name })),
    }));
  }
  deck(me: string, id: string, message: string) {
    if (!cursor.safeParse(message).success) throw new NotFoundException();
    return this.run(me, id, async (tx) => {
      const snapshot = await tx.groupDeckSnapshot.findFirst({
        where: {
          message_id: BigInt(message),
          message: {
            group_id: id,
            recalled_at: null,
            hidden: { none: { user_id: me } },
          },
        },
        select: { cards: true },
      });
      if (!snapshot) throw new NotFoundException();
      return snapshot;
    });
  }
  private async prepare(tx: Tx, me: string, s: Study) {
    if (s.kind === 'poll') return { body: s.title, choices: s.choices };
    if (s.kind === 'event') {
      const starts_at = new Date(s.start);
      if (starts_at.getTime() <= Date.now())
        throw new ConflictException('Lịch học đã qua.');
      return { body: s.title, starts_at };
    }
    if (s.kind === 'course') {
      const item = await tx.course.findFirst({
        where: { id: s.resource, ...publicCourse },
        select: { title: true, slug: true },
      });
      if (item)
        return {
          body: item.title,
          resource_path: '/courses/' + encodeURIComponent(item.slug),
        };
    } else if (s.kind === 'test') {
      const item = await tx.testVersion.findFirst({
        where: { test_id: s.resource, ...visibleVersion, test: publicTest },
        orderBy: { published_at: 'desc' },
        select: { title_snapshot: true },
      });
      if (item)
        return {
          body: item.title_snapshot,
          resource_path: '/tests/' + s.resource,
        };
    } else {
      const deck = await tx.flashcardDeck.findFirst({
        where: { id: s.resource, user_id: me },
        select: {
          name: true,
          cards: {
            orderBy: { created_at: 'asc' },
            select: {
              front: true,
              back: true,
              phonetic: true,
              part_of_speech: true,
              example: true,
            },
          },
        },
      });
      if (deck?.cards.length)
        return {
          body: deck.name,
          deck_snapshot: { create: { cards: deck.cards } },
        };
    }
    throw new NotFoundException();
  }
  async download(me: string, id: string) {
    if (!cursor.safeParse(id).success) throw new NotFoundException();
    const row = await this.db.studyGroupMessage.findFirst({
      where: {
        id: BigInt(id),
        recalled_at: null,
        hidden: { none: { user_id: me } },
        group: { members: { some: { user_id: me, role: { not: 'invited' } } } },
      },
    });
    if (!row) throw new NotFoundException();
    return this.files.stream(row);
  }
  async upload(me: string, id: string, file?: ChatUpload, reply?: string) {
    await this.run(me, id, async () => undefined);
    return this.files.store(file, (metadata) =>
      this.send(me, id, '', reply, metadata),
    );
  }
  send(
    me: string,
    id: string,
    body: string,
    reply?: string,
    file?: {
      key: string;
      name: string;
      type: string;
      size: number;
      duration?: number | null;
    },
    mentions: string[] = [],
    study?: Study,
  ) {
    return this.run(me, id, async (tx) => {
      if (
        reply &&
        !(await tx.studyGroupMessage.findFirst({
          where: {
            group_id: id,
            id: BigInt(reply),
            recalled_at: null,
            hidden: { none: { user_id: me } },
          },
          select: { id: true },
        }))
      )
        throw new NotFoundException();
      if (mentions.length) {
        const targets = await tx.studyGroupMember.findMany({
          where: {
            group_id: id,
            role: { not: 'invited' },
            user_id: { in: mentions, not: me },
          },
          select: { user: { select: { display_name: true } } },
        });
        if (
          targets.length !== mentions.length ||
          targets.some((t) => !body.includes('@' + t.user.display_name))
        )
          throw new ForbiddenException('Lượt nhắc không hợp lệ.');
      }
      const extra = study ? await this.prepare(tx, me, study) : {};
      const msg = await tx.studyGroupMessage.create({
        data: {
          group_id: id,
          sender_id: me,
          body,
          study_kind: study?.kind,
          ...extra,
          mentions,
          reply_id: reply ? BigInt(reply) : null,
          file_key: file?.key,
          file_name: file?.name,
          file_type: file?.type,
          file_size: file?.size,
          duration_ms: file?.duration,
        },
      });
      await tx.$executeRaw`SELECT pg_notify('lingostep_messages',m.user_id::text ||
      CASE WHEN m.muted OR m.user_id=t.sender_id THEN ':groups-changed'
        ELSE ':group-incoming:' || m.group_id::text || ':' || t.id::text ||
        CASE WHEN m.user_id=ANY(t.mentions) THEN ':mention' ELSE ':message' END END)
      FROM study_group_members m JOIN study_group_messages t ON t.group_id=m.group_id
      WHERE t.id=${msg.id} AND m.role <> 'invited'`;
      return { id: String(msg.id) };
    });
  }
  async command(me: string, id: string, c: Command) {
    if (c.action === 'study')
      return this.send(me, id, '', undefined, undefined, [], c.study);
    if (c.action === 'vote' || c.action === 'remind')
      return this.run(me, id, async (tx) => {
        const target = { message_id: BigInt(c.id), user_id: me };
        const row = await tx.studyGroupMessage.findFirst({
          where: {
            id: target.message_id,
            group_id: id,
            recalled_at: null,
            hidden: { none: { user_id: me } },
            study_kind: c.action === 'vote' ? 'poll' : 'event',
          },
        });
        if (!row) throw new NotFoundException();
        const where = { message_id_user_id: target };
        if (c.action === 'vote') {
          if (c.choice !== null && c.choice >= row.choices.length)
            throw new ConflictException();
          if (c.choice === null)
            await tx.studyResponse.deleteMany({ where: target });
          else
            await tx.studyResponse.upsert({
              where,
              create: { ...target, vote: c.choice },
              update: { vote: c.choice },
            });
          await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':groups-changed:' || ${id}::text || ':' || ${c.id}::text) FROM study_group_members WHERE group_id=${id}::uuid AND role <> 'invited'`;
        } else {
          if (c.minutes === null)
            await tx.studyResponse.deleteMany({
              where: { ...target, sent_at: null },
            });
          else {
            const remind_at = new Date(
              row.starts_at!.getTime() - c.minutes * 60000,
            );
            if (
              remind_at.getTime() <= Date.now() ||
              (await tx.studyResponse.findUnique({ where }))?.sent_at
            )
              throw new ConflictException();
            await tx.studyResponse.upsert({
              where,
              create: { ...target, remind_at },
              update: { remind_at },
            });
          }
          await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me}::text || ':groups-changed:' || ${id}::text || ':' || ${c.id}::text)`;
        }
        return { id };
      });
    if (c.action === 'read' || 'active' in c)
      return this.run(me, id, async (tx) => {
        if (c.action === 'typing') {
          const type = c.active ? 'group-typing' : 'group-idle';
          await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':' || ${type}::text || ':' || group_id::text || ':' || ${me}::text) FROM study_group_members WHERE group_id=${id}::uuid AND user_id<>${me}::uuid AND role<>'invited'`;
          return { id };
        }
        if (c.action === 'read') {
          const through = BigInt(c.through);
          if (
            !(await tx.studyGroupMessage.findFirst({
              where: { id: through, group_id: id },
              select: { id: true },
            }))
          )
            throw new NotFoundException();
          const result = await tx.studyGroupMember.updateMany({
            where: { group_id: id, user_id: me, read_through: { lt: through } },
            data: { read_through: through },
          });
          if (!result.count) return { id };
        } else
          await tx.studyGroupMember.update({
            where: key(id, me),
            data: { muted: c.active },
          });
        await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me}::text || ':group-summary')`;
        return { id };
      });
    if (c.action === 'react')
      return this.run(me, id, async (tx) => {
        const target = { message_id: BigInt(c.id), user_id: me };
        if (
          !(await tx.studyGroupMessage.findFirst({
            where: {
              group_id: id,
              id: target.message_id,
              recalled_at: null,
              hidden: { none: { user_id: me } },
            },
            select: { id: true },
          }))
        )
          throw new NotFoundException();
        if (c.emoji)
          await tx.studyGroupReaction.upsert({
            where: { message_id_user_id: target },
            create: { ...target, emoji: c.emoji },
            update: { emoji: c.emoji },
          });
        else await tx.studyGroupReaction.deleteMany({ where: target });
        await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':groups-changed:' || ${id}::text || ':' || ${c.id}::text) FROM study_group_members WHERE group_id=${id}::uuid AND role <> 'invited'`;
        return { id };
      });
    if ('id' in c) {
      const key = await this.run(me, id, async (tx, role) => {
        const message_id = BigInt(c.id);
        const row = await tx.studyGroupMessage.findFirst({
          where: {
            group_id: id,
            id: message_id,
            hidden: { none: { user_id: me } },
          },
        });
        if (!row) throw new NotFoundException();
        if (c.action === 'hide') {
          await tx.studyGroupHidden.create({
            data: { message_id, user_id: me },
          });
          await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me}::text || ':groups-changed:' || ${id}::text || ':reset')`;
          return null;
        }
        if (row.recalled_at) throw new NotFoundException();
        if (c.action === 'recall') {
          if (row.sender_id !== me) throw new ForbiddenException();
          await tx.studyResponse.deleteMany({ where: { message_id } });
          await tx.groupDeckSnapshot.deleteMany({ where: { message_id } });
          await tx.studyGroupReaction.deleteMany({ where: { message_id } });
          await tx.studyGroupMessage.update({
            where: { id: message_id },
            data: {
              body: '',
              study_kind: null,
              resource_path: null,
              starts_at: null,
              choices: [],
              mentions: [],
              reply_id: null,
              pinned_at: null,
              recalled_at: new Date(),
              file_key: null,
              file_name: null,
              file_size: null,
              file_type: null,
              duration_ms: null,
            },
          });
        } else {
          if (role !== 'owner' && role !== 'admin')
            throw new ForbiddenException();
          await tx.studyGroupMessage.update({
            where: { id: message_id },
            data: { pinned_at: c.action === 'pin' ? new Date() : null },
          });
        }
        const signal = c.action === 'recall' ? 'reset' : c.id;
        await tx.$executeRaw`SELECT pg_notify('lingostep_messages',user_id::text || ':groups-changed:' || ${id}::text || ':' || ${signal}::text) FROM study_group_members WHERE group_id=${id}::uuid AND role <> 'invited'`;
        return c.action === 'recall' ? row.file_key : null;
      });
      if (key) await this.files.removeFile(key);
      return { id };
    }
    const keys: string[] = [];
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
            await members.update({
              where: mine,
              data: {
                role: 'member',
                read_through:
                  (
                    await tx.studyGroupMessage.findFirst({
                      where: { group_id: id },
                      orderBy: { id: 'desc' },
                      select: { id: true },
                    })
                  )?.id ?? 0n,
              },
            });
          else {
            await members.delete({ where: mine });
            removed = me;
          }
        } else if (action === 'leave' && role !== 'invited' && !owner) {
          await members.delete({ where: mine });
          removed = me;
        } else if (action === 'delete' && owner) {
          await signal(tx, id);
          const files = await tx.studyGroupMessage.findMany({
            where: { group_id: id, file_key: { not: null } },
            select: { file_key: true },
          });
          for (const f of files) if (f.file_key) keys.push(f.file_key);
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
        if (removed)
          await tx.studyResponse.deleteMany({
            where: {
              user_id: removed,
              message: { group_id: id },
              sent_at: null,
            },
          });
        await signal(tx, id, removed);
        return { id };
      },
      true,
    ).then(async (result) => {
      for (const key of keys) await this.files.removeFile(key);
      return result;
    });
  }
}
