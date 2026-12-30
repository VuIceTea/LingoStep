import { describe, it, expect } from 'vitest';
import { structureSchema } from './structure.dto.js';
const parse = (values: object) =>
  structureSchema.safeParse({
    versionId: null,
    revision: null,
    seconds: 60,
    parts: [
      {
        skill: 'reading',
        name: 'Reading',
        groups: [
          {
            audio: null,
            name: 'Text',
            qs: [
              { text: 'Question', why: '', points: 1, image: null, ...values },
            ],
          },
        ],
      },
    ],
  });
describe('admin structure question types', () => {
  it('keeps existing single-answer drafts compatible', () => {
    expect(
      parse({ answers: ['A', 'B'], correct: 1 }).data?.parts[0].groups[0].qs[0]
        .kind,
    ).toBe('single');
  });
  it.each([
    { indexes: [0] },
    { indexes: [1, 1] },
    { indexes: [0, 3] },
    { indexes: [-1, 0] },
  ])('rejects invalid multi indexes %j', ({ indexes }) => {
    expect(
      parse({ kind: 'multiple', answers: ['A', 'B', 'C'], correct: indexes })
        .success,
    ).toBe(false);
  });
  it('accepts unordered multi answers', () => {
    expect(
      parse({ kind: 'multiple', answers: ['A', 'B', 'C'], correct: [2, 0] })
        .success,
    ).toBe(true);
  });
  it('accepts alternate spellings but rejects duplicates', () => {
    const fill = { kind: 'fill_blank', correct: null };
    expect(parse({ ...fill, answers: ['color', 'colour'] }).success).toBe(true);
    expect(parse({ ...fill, answers: ['color', ' color '] }).success).toBe(
      false,
    );
  });
  it('keeps essay questions free of automatic answer keys', () => {
    const essay = { kind: 'essay', answers: [] };
    expect(parse({ ...essay, correct: null }).success).toBe(true);
    expect(parse({ ...essay, correct: 0 }).success).toBe(false);
  });
});
