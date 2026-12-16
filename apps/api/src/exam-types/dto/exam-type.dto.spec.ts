import { createExamTypeSchema } from './create-exam-type.dto.js';
import { queryExamTypeSchema } from './query-exam-type.dto.js';
import { updateExamTypeSchema } from './update-exam-type.dto.js';
import { updateExamTypeStatusSchema } from './update-exam-type-status.dto.js';

describe('Exam type DTOs', () => {
  const input = { code: ' toeic ', name: ' TOEIC ' };

  it('normalizes input and defaults to active', () => {
    expect(createExamTypeSchema.parse(input)).toEqual({
      code: 'TOEIC', name: 'TOEIC', status: 'active',
    });
  });

  it.each([{ code: 'A B' }, { name: ' ' }, { status: 'invalid' }, { id: 1 }])(
    'rejects invalid create fields %o', (fields) => {
      expect(createExamTypeSchema.safeParse({ ...input, ...fields }).success).toBe(false);
    },
  );

  it('keeps status changes separate from partial updates', () => {
    expect(updateExamTypeSchema.parse({ name: 'IELTS' })).toEqual({ name: 'IELTS' });
    expect(updateExamTypeSchema.safeParse({}).success).toBe(false);
    expect(updateExamTypeSchema.safeParse({ status: 'inactive' }).success).toBe(false);
    expect(updateExamTypeStatusSchema.safeParse({ status: 'inactive' }).success).toBe(true);
  });

  it('parses pagination and enforces the page size limit', () => {
    expect(queryExamTypeSchema.parse({ page: '2' })).toEqual({ page: 2, limit: 20 });
    expect(queryExamTypeSchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});
