import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { FollowsQuery } from './dto/follows.dto.js';
import { localDay } from './student-home.service.js';

import type {DiscoveryQuery,Matching} from './dto/discovery.dto.js'
import {discoverLearners} from './discovery.service.js'

const active = { status: 'active', roles: { some: { role: 'student' } } };
const size = 8;

@Injectable()
export class FollowsService {
  constructor(private readonly db: PrismaService) {}

  preferences(id:string,data?:Matching){
    const select={learning_goal:true,english_level:true,share_matching:true}
    return data ? this.db.user.update({where:{id},data,select}) : this.db.user.findUniqueOrThrow({where:{id},select})
  }

  discover(me:string, query:DiscoveryQuery){
    return discoverLearners(this.db,me,query)
  }

  async change(me: string, other: string, follow: boolean) {
    if (me === other) throw new BadRequestException('Không thể tự theo dõi.');
    return this.db.$transaction(async tx => {
      const pair = { follower_id: me, followed_id: other };
      if (!follow) {
        const removed = await tx.learnerFollow.deleteMany({ where: pair });
        if (removed.count) {
          await tx.$executeRaw`SELECT pg_notify('lingostep_notifications', ${other})`;
        }
        return { following: false };
      }
      const targets = await tx.$queryRaw<{id:string}[]>`
        SELECT id FROM users WHERE id=${other}::uuid AND profile_public AND status='active'
        AND EXISTS (SELECT 1 FROM user_roles WHERE user_id=users.id AND role='student')
        FOR SHARE`;
      if (!targets.length) throw new NotFoundException();
      const added = await tx.learnerFollow.createMany({ data: [pair], skipDuplicates: true });
      if (added.count) {
        const sender = await tx.user.findUniqueOrThrow({ where: { id: me }, select: { display_name: true } });
        const sent = await tx.notification.createMany({
          data: [{
            user_id: other, type: 'learner_follow',
            day_key: me + ':' + localDay(new Date()),
            title: 'Bạn có người theo dõi mới',
            body: sender.display_name + ' đã theo dõi bạn.',
            data: {},
          }],
          skipDuplicates: true,
        });
        if (!sent.count) await tx.$executeRaw`SELECT pg_notify('lingostep_notifications', ${other})`;
      }
      return { following: true };
    });
  }

  list(me: string, { tab, page }: FollowsQuery) {
    const incoming = { followed_id: me, follower: active };
    const outgoing = { follower_id: me, followed: active };
    const people = {
      id: true, display_name: true, avatar: true, profile_public: true, share_avatar: true,
      followers: { where: { follower_id: me }, select: { follower_id: true } },
    } as const;
    return this.db.$transaction(async tx => {
      const followers = await tx.learnerFollow.count({ where: incoming });
      const following = await tx.learnerFollow.count({ where: outgoing });
      const total = tab === 'followers' ? followers : following;
      const current = Math.min(page, Math.max(1, Math.ceil(total / size)));
      const options = { take: size, skip: (current - 1) * size };
      const rows = tab === 'followers'
        ? (await tx.learnerFollow.findMany({ ...options, where: incoming,
            orderBy: [{ created_at: 'desc' }, { follower_id: 'asc' }], select: { follower: { select: people } },
          })).map(r => r.follower)
        : (await tx.learnerFollow.findMany({ ...options, where: outgoing,
            orderBy: [{ created_at: 'desc' }, { followed_id: 'asc' }], select: { followed: { select: people } },
          })).map(r => r.followed);
      return {
        followers, following, page: current, pages: Math.ceil(total / size),
        items: rows.map(u => ({
          id: u.id, name: u.display_name, visible: u.profile_public,
          avatar: u.profile_public && u.share_avatar ? u.avatar : null,
          following: u.followers.length > 0,
        })),
      };
    }, { isolationLevel: 'RepeatableRead' });
  }
}
