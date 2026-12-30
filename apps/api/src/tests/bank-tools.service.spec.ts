import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { allocate, quotas } from './bank-sample.service.js';
import { sampleSchema } from './dto/bank.dto.js';
import { workbook } from './bank-excel.service.js';
import { readRows } from './excel-workbook.service.js';
describe('question bank sampling', () => {
  it('rounds by largest remainder without changing total', () => {
    expect(quotas(7, { easy: 30, medium: 50, hard: 20 })).toEqual([2, 4, 1]);
  });
  it('reserves scarce levels when another skill has no alternative', () => {
    expect(
      allocate(
        [2, 2],
        [2, 1, 1],
        [
          [2, 1, 1],
          [2, 0, 0],
        ],
      ),
    ).toEqual([
      [0, 1, 1],
      [2, 0, 0],
    ]);
  });
  it('refuses an impossible mix even with sufficient total stock', () => {
    expect(
      allocate(
        [3, 1],
        [2, 2, 0],
        [
          [4, 0, 0],
          [0, 5, 0],
        ],
      ),
    ).toBeNull();
  });
  it('checks percentages and amounts', () => {
    const config = {
      examTypeId: randomUUID(),
      count: 10,
      skills: [{ skill: 'reading', count: 10 }],
      ratios: { easy: 20, medium: 50, hard: 30 },
    };
    expect(sampleSchema.safeParse(config).success).toBe(true);
    expect(sampleSchema.safeParse({ ...config, count: 11 }).success).toBe(
      false,
    );
    expect(
      sampleSchema.safeParse({
        ...config,
        ratios: { ...config.ratios, easy: 40 },
      }).success,
    ).toBe(false);
  });
  it('keeps formula-like text as text and multiple choices intact', async () => {
    const buffer = await workbook(
      [
        {
          exam_type: { code: 'TOEIC' },
          difficulty: 'easy',
          skill: 'grammar',
          content: {
            kind: 'multiple',
            answers: ['one', 'two', 'three'],
            text: '=1+1',
            correct: [0, 2],
            points: 1,
            image: null,
            why: '',
          },
        },
      ],
      ['TOEIC'],
    );
    const rows = await readRows(
      { buffer, originalname: 'test.xlsx' },
      'NganHang',
      [
        'Kỳ thi',
        'Kỹ năng',
        'Độ khó',
        'Dạng',
        'Câu hỏi',
        'Đáp án',
        'Điểm',
        'Giải thích',
        ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      ],
    );
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].values.slice(4, 6)).toEqual(['=1+1', 'A,C']);
  });
});
