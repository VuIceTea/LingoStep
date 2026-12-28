import { titleChoiceSchema } from './dto/student-home.dto.js';
import { it, expect, vi } from 'vitest';
import {
  studySeries,
  localDay,
  StudentHomeService,
} from './student-home.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
it('fills the past 30 days across leap day and excludes earlier activity', () => {
  const series = studySeries('2024-03-01', [
    { day: new Date('2024-01-31'), minutes: 15 },
    { day: new Date('2024-02-29'), minutes: 36 },
  ]);
  expect(series).toHaveLength(30);
  expect(series[0]).toEqual({ day: '2024-02-01', minutes: 0 });
  expect(series[28].minutes).toBe(36);
  expect(series[29]).toEqual({ day: '2024-03-01', minutes: 0 });
});
it('rolls over at Vietnamese midnight', () => {
  expect(localDay(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
});
it('scopes submitted tests, reviewed cards and non-revoked credentials to the current learner', async () => {
  const count = vi.fn().mockResolvedValue(0);
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([{ xp: 300, reviews: 0, correct: 0, rd: 0, cd: 0, bonus: 0 }]),
    user: {
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({
          created_at: new Date('2026-01-01'),
          studyDays: [],
        }),
    },
    attempt: { count },
    flashCard: { count },
    credential: { count },
  };
  const service = new StudentHomeService(
    db as unknown as PrismaService,
    {} as never,
    {} as never,
  );
  vi.spyOn(service, 'read').mockResolvedValue({} as never);
  const profile = await service.profile('learner');
  expect(profile).toMatchObject({ level: 3, title: { name: "Khám phá", tier: 2 } });
  expect(profile.activity.every((r) => r.minutes === 0)).toBe(true);
  expect(count).toHaveBeenCalledWith({
    where: { user_id: 'learner', submitted_at: { not: null } },
  });
  expect(count).toHaveBeenCalledWith({
    where: { user_id: 'learner', last_reviewed_at: { not: null } },
  });
  expect(count).toHaveBeenCalledWith({
    where: {
      enrollment: { user_id: 'learner' },
      revoked_at: null,
      status: { in: ['pending_anchor', 'anchored'] },
    },
  });
});

it.each([0, 7, 1.5, '1', undefined])('rejects malformed title tier %s', tier => {
  expect(titleChoiceSchema.safeParse({ tier }).success).toBe(false);
});

it('allows pinning an earned title and returning to automatic selection', async () => {
  const update = vi.fn();
  const tx = { user: { update }, $queryRaw: vi.fn().mockResolvedValue([{ xp: 300 }]) };
  const db = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) };
  const home = new StudentHomeService(db as unknown as PrismaService, {} as never, {} as never);
  await expect(home.chooseTitle('me', 3)).rejects.toThrow('chưa mở khóa');
  expect(update).not.toHaveBeenCalled();
  expect(await home.chooseTitle('me', 1)).toMatchObject({
    selectedTier: 1, title: { tier: 1, next: { level: 5 } },
  });
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'me' }, data: { selected_title_tier: 1 },
  }));
  expect(await home.chooseTitle('me', null)).toMatchObject({ selectedTier: null, title: { tier: 2 } });
});
