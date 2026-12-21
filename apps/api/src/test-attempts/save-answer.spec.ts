import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { saveAnswer } from './save-answer.js';
function setup() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findUnique: vi
        .fn()
        .mockResolvedValue({
          status: 'in_progress',
          deadline_at: null,
          test_version_id: 'v',
          attemptSections: [{ section_id: 's' }],
        }),
      update: vi.fn().mockResolvedValue({ revision: 2 }),
    },
    question: {
      findFirst: vi
        .fn()
        .mockResolvedValue({
          section_id: 's',
          type: 'choice',
          subtype: 'single',
          choice_config: { choices: ['A', 'B'] },
        }),
    },
    attemptAnswer: { upsert: vi.fn().mockResolvedValue({}) },
  };
  const run = () =>
    saveAnswer(tx as unknown as Prisma.TransactionClient, 'u', 'a', 'q', {
      type: 'choice',
      indexes: [1],
    });
  return { tx, run };
}
it('upserts an owned answer and increments revision', async () => {
  const { tx, run } = setup();
  expect((await run()).revision).toBe(2);
  expect(tx.question.findFirst.mock.calls[0][0].where).toEqual({
    id: 'q',
    test_version_id: 'v',
    section_id: { in: ['s'] },
  });
  expect(tx.attemptAnswer.upsert.mock.calls[0][0].create.answer_date).toEqual({
    type: 'choice',
    indexes: [1],
  });
});
it('rejects foreign attempts', async () => {
  const { tx, run } = setup();
  tx.$queryRaw.mockResolvedValue([]);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
  expect(tx.attemptAnswer.upsert).not.toHaveBeenCalled();
});
it('rejects expired attempts', async () => {
  const { tx, run } = setup();
  tx.attempt.findUnique.mockResolvedValue({
    status: 'in_progress',
    deadline_at: new Date(0),
  });
  await expect(run()).rejects.toBeInstanceOf(ConflictException);
});
it('rejects questions outside the attempt', async () => {
  const { tx, run } = setup();
  tx.question.findFirst.mockResolvedValue(null);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
});
it('rejects out of range choices', async () => {
  const { tx } = setup();
  await expect(
    saveAnswer(tx as unknown as Prisma.TransactionClient, 'u', 'a', 'q', {
      type: 'choice',
      indexes: [2],
    }),
  ).rejects.toBeInstanceOf(BadRequestException);
});
