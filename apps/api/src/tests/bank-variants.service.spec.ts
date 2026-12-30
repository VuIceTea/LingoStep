import { it, expect } from 'vitest';
import { shuffleDraft } from './bank.service.js';
import { bankBuild } from './dto/bank.dto.js';
import type { StructureDto } from './dto/structure.dto.js';
it('keeps correct answer texts and leaves the source intact', () => {
  const base = {
    text: 'x',
    why: '',
    image: null,
    points: 1,
    answers: ['A', 'B', 'C'],
  };
  const draft: StructureDto = {
    seconds: 60,
    versionId: null,
    revision: null,
    parts: [
      {
        skill: 'reading',
        name: 'Read',
        groups: [
          {
            name: '',
            audio: null,
            qs: [
              { ...base, kind: 'single', correct: 1 },
              { ...base, kind: 'multiple', correct: [0, 2] },
              { ...base, kind: 'fill_blank', correct: null },
            ],
          },
        ],
      },
    ],
  };
  const original = structuredClone(draft);
  for (let i = 0; i < 20; i++) {
    const [a, b, c] = shuffleDraft(draft, true, true).parts[0].groups[0].qs;
    expect(a.kind === 'single' && a.answers[a.correct]).toBe('B');
    expect(
      b.kind === 'multiple' && b.correct.map((j) => b.answers[j]).sort(),
    ).toEqual(['A', 'C']);
    expect(c.answers).toEqual(base.answers);
  }
  expect(draft).toEqual(original);
});
it('requires shuffling for batches and limits batch size', () => {
  const input = {
    title: 'Test',
    minutes: 30,
    items: [{ id: 1, revision: 1 }],
    copies: 2,
  };
  expect(bankBuild.safeParse(input).success).toBe(false);
  expect(bankBuild.safeParse({ ...input, shuffleAnswers: true }).success).toBe(
    true,
  );
  expect(
    bankBuild.safeParse({ ...input, copies: 11, shuffleQuestions: true })
      .success,
  ).toBe(false);
});
