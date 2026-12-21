import { attemptResult } from './attempt-result.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
function setup(status = 'graded') {
  const findUnique = vi
    .fn()
    .mockResolvedValue({
      id: 'a',
      status,
      submitted_at: null,
      graded_at: null,
      overall_score: status === 'graded' ? { toNumber: () => 2 } : null,
      completion_reason: 'manual',
      attemptSections: [
        {
          section_id: 's',
          grading_status: 'graded',
          raw_points: { toNumber: () => 2 },
          scaled_points: null,
          testSection: {
            title: 'Part 1',
            position: 1,
            questionGroups: [
              { questions: [{ max_points: { toNumber: () => 2 } }] },
            ],
          },
        },
      ],
    });
  return {
    findUnique,
    run: () =>
      attemptResult(
        { attempt: { findUnique } } as unknown as Prisma.TransactionClient,
        'u',
        'a',
      ),
  };
}
it('returns scores for the owner without answer keys', async () => {
  const { run, findUnique } = setup();
  const r = await run();
  expect(r.overall_score).toBe(2);
  expect(r.sections[0]).toMatchObject({ raw_points: 2, max_points: 2 });
  expect(findUnique.mock.calls[0][0].where).toEqual({ id: 'a', user_id: 'u' });
  expect(JSON.stringify(r)).not.toContain('answerKeys');
});
it('returns null while awaiting review', async () =>
  expect((await setup('pending_review').run()).overall_score).toBeNull());
it('rejects active attempts', async () =>
  await expect(setup('in_progress').run()).rejects.toBeInstanceOf(
    ConflictException,
  ));
it('rejects missing attempts', async () => {
  const { run, findUnique } = setup();
  findUnique.mockResolvedValue(null);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
});
