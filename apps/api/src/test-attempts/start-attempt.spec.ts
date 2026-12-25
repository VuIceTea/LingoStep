import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { startAttempt } from './start-attempt.js';
const dto = {
  mode: 'full' as const,
  testId: 'test',
  clientRequestId: 'request',
};
const version = {
  id: 'version',
  duration_seconds: 60,
  testSections: [{ id: 'section', suggested_seconds: 20 }],
};
function setup() {
  const tx = {
    attempt: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'attempt' }),
    },
    testVersion: { findFirst: vi.fn().mockResolvedValue(version) },
  };
  return {
    tx,
    run: (data = dto) =>
      startAttempt(tx as unknown as Prisma.TransactionClient, 'user', data),
  };
}
it('creates full attempt and sections with server deadline', async () => {
  const { tx, run } = setup();
  const before = Date.now();
  await expect(run()).resolves.toEqual({ id: 'attempt' });
  const data = tx.attempt.create.mock.calls[0][0].data;
  expect(data.user_id).toBe('user');
  expect(data.test_version_id).toBe('version');
  expect(data.attemptSections.create).toEqual([
    {
      section_id: 'section',
      grading_status: 'pending',
    },
  ]);
  expect(data.deadline_at.getTime() - data.started_at.getTime()).toBe(60000);
  expect(data.started_at.getTime()).toBeGreaterThanOrEqual(before);
  expect(tx.testVersion.findFirst.mock.calls[0][0].where.status).toBe(
    'published',
  );
});
it('uses the selected section duration for practice', async () => {
  const { tx } = setup();
  await startAttempt(tx as unknown as Prisma.TransactionClient, 'user', {
    ...dto,
    mode: 'practice',
    sectionId: 'section',
  });
  const data = tx.attempt.create.mock.calls[0][0].data;
  expect(data.deadline_at.getTime() - data.started_at.getTime()).toBe(20000);
});
it('rejects unpublished tests', async () => {
  const { tx, run } = setup();
  tx.testVersion.findFirst.mockResolvedValue(null);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
  expect(tx.attempt.create).not.toHaveBeenCalled();
});
it('reuses an identical request and rejects conflicting reuse', async () => {
  const { tx, run } = setup();
  tx.attempt.findUnique.mockResolvedValue({
    id: 'attempt',
    mode: 'full',
    testVersion: { test_id: 'test' },
    attemptSections: [],
  });
  await expect(run()).resolves.toMatchObject({ id: 'attempt', mode: 'full' });
  await expect(run({ ...dto, testId: 'other' })).rejects.toBeInstanceOf(
    ConflictException,
  );
  expect(tx.attempt.create).not.toHaveBeenCalled();
});
