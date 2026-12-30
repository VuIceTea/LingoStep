import { describe, expect, it } from 'vitest';
import { prepare } from './excel-import.service.js';
import { readRows, template } from './excel-workbook.service.js';
const categories = new Map([['TOEIC', 'category']]);
async function example() {
  return readRows({
    originalname: 'example.xlsx',
    buffer: await template('TOEIC'),
  });
}
describe('Excel test import', () => {
  it('round trips all question types in the template', async () => {
    const rows = await example(),
      drafts = prepare(rows, categories, new Set());
    expect(rows.map((r) => r.errors)).toEqual([[], [], [], []]);
    expect(
      drafts[0].structure.parts.flatMap((p) =>
        p.groups.flatMap((g) => g.qs.map((q) => q.kind)),
      ),
    ).toEqual(['single', 'multiple', 'fill_blank', 'essay']);
  });
  it('reports the actual line for bad answers and inconsistent metadata', async () => {
    const rows = await example();
    rows[1].values[15] = 'A,A';
    rows[2].values[3] = '25';
    prepare(rows, categories, new Set());
    expect(rows.filter((r) => r.errors.length).map((r) => r.line)).toEqual([
      3, 4,
    ]);
  });
  it('rejects missing categories and existing slugs', async () => {
    const rows = await example();
    expect(prepare(rows, new Map(), new Set())).toEqual([]);
    expect((await example()).length).toBe(4);
    expect(
      prepare(
        await example(),
        categories,
        new Set(['TOEIC/english-practice-01']),
      ),
    ).toEqual([]);
  });
  it('rejects non-workbooks', async () => {
    expect(
      (
        await readRows({
          originalname: 'file.xlsx',
          buffer: Buffer.from('not excel'),
        })
      )[0].errors.length,
    ).toBe(1);
  });
});
