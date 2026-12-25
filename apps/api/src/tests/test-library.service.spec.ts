import { NotFoundException } from '@nestjs/common';
import { TestLibraryService } from './test-library.service.js';
import { bookmarkSchema } from './dto/library.dto.js';

function setup() {
  const db = {
    savedTest: {
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn().mockResolvedValue([{ test_id: 'test' }]),
    },
    testVersion: { findFirst: vi.fn() },
    attempt: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
  };
  return { db, service: new TestLibraryService(db as never) };
}
it('rejects unavailable tests and client supplied account ids', async () => {
  const { db, service } = setup();
  await expect(service.bookmark('student', 'test', true)).rejects.toThrow(
    NotFoundException,
  );
  expect(db.savedTest.upsert).not.toHaveBeenCalled();
  expect(
    bookmarkSchema.safeParse({ saved: true, user_id: 'other' }).success,
  ).toBe(false);
});
it('saves and removes only the current student bookmark', async () => {
  const { db, service } = setup();
  db.testVersion.findFirst.mockResolvedValue({ id: 'version' });
  const key = { user_id: 'student', test_id: 'test' };
  await service.bookmark('student', 'test', true);
  expect(db.savedTest.upsert).toHaveBeenCalledWith({
    where: { user_id_test_id: key },
    create: key,
    update: {},
  });
  await service.bookmark('student', 'test', false);
  expect(db.savedTest.deleteMany).toHaveBeenCalledWith({ where: key });
});
it('scopes history and saved ids to the authenticated account', async () => {
  const { db, service } = setup();
  expect(await service.mine('student')).toEqual({
    saved: ['test'],
    attempts: [],
  });
  for (const fn of [db.attempt.findMany, db.savedTest.findMany])
    expect(fn.mock.calls[0][0].where).toEqual({ user_id: 'student' });
});
