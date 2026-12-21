import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { readAttemptContent } from './attempt-content.js';
const section = {
  id: 's',
  position: 1,
  questionGroups: [
    {
      id: 'g',
      questions: [
        {
          id: 'q',
          type: 'choice',
          choice_config: { choices: ['A', 'B'], correctIndexes: [1] },
          answerKeys: [{ key_data: 'secret' }],
        },
      ],
    },
  ],
};
function setup(overrides = {}) {
  const findUnique = vi
    .fn()
    .mockResolvedValue({
      id: 'a',
      status: 'in_progress',
      deadline_at: null,
      revision: 1,
      testVersion: { title_snapshot: 'Test' },
      attemptSections: [{ testSection: section }],
      ...overrides,
    });
  return {
    findUnique,
    run: () =>
      readAttemptContent(
        { attempt: { findUnique } } as unknown as Prisma.TransactionClient,
        'owner',
        'a',
      ),
  };
}
it('selects only owned content and strips answer data', async () => {
  const { run, findUnique } = setup();
  const result = await run();
  expect(findUnique.mock.calls[0][0].where).toEqual({
    id: 'a',
    user_id: 'owner',
  });
  expect(JSON.stringify(result)).not.toContain('correctIndexes');
  expect(JSON.stringify(result)).not.toContain('secret');
  expect(result.sections[0].questionGroups[0].questions[0].choices).toEqual([
    'A',
    'B',
  ]);
});
it('rejects unknown or foreign attempts', async () => {
  const { run } = setup();
  const tx = { attempt: { findUnique: async () => null } };
  await expect(
    readAttemptContent(tx as unknown as Prisma.TransactionClient, 'other', 'a'),
  ).rejects.toBeInstanceOf(NotFoundException);
  await expect(run()).resolves.toBeDefined();
});
it.each([{ status: 'submitted' }, { deadline_at: new Date(0) }])(
  'rejects closed attempts',
  async (fields) => {
    await expect(setup(fields).run()).rejects.toBeInstanceOf(ConflictException);
  },
);
