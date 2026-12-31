import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminEnrollmentsService } from './admin-enrollments.service.js';
import { enrollmentAction } from './dto/admin-enrollments.dto.js';
const me = {
  id: randomUUID(),
  email: 'a@example.org',
  displayName: 'Admin',
  roles: ['admin'],
  emailVerified: true,
};
const input = {
  action: 'enroll' as const,
  students: [randomUUID()],
  course: randomUUID(),
};
function setup(status: string) {
  const tx = {
    course: { findFirst: async () => ({ title: 'A' }) },
    user: {
      findMany: async () => [{ id: input.students[0], display_name: 'T' }],
    },
    enrollment: {
      findMany: async () => [
        { id: 'old', user_id: input.students[0], status, completed_at: null },
      ],
      update: vi.fn(async () => ({ id: 'old' })),
    },
    enrollmentEvent: { createMany: vi.fn() },
  };
  const service = new AdminEnrollmentsService({
    $transaction: (f: (t: typeof tx) => unknown) => f(tx),
  } as unknown as PrismaService);
  return { tx, service };
}
describe('Admin enrollments', () => {
  it('rejects repeated students', () =>
    expect(
      enrollmentAction.safeParse({
        ...input,
        students: [...input.students, ...input.students],
      }).success,
    ).toBe(false));
  it('preserves the ID when restoring progress', async () => {
    const { tx, service } = setup('cancelled');
    await service.save(me, input);
    expect(tx.enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'old', status: 'cancelled' } }),
    );
    expect(tx.enrollmentEvent.createMany).toHaveBeenCalledOnce();
  });
  it('rejects an active enrollment before writing', async () => {
    const { tx, service } = setup('active');
    await expect(service.save(me, input)).rejects.toThrow(ConflictException);
    expect(tx.enrollment.update).not.toHaveBeenCalled();
  });
});
