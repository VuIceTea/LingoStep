import { randomUUID } from 'node:crypto';
import { createLessonSchema } from './create-lesson.dto.js';
import { updateLessonSchema } from './update-lesson.dto.js';

describe('CreateLessonDto', () => {
  const input = { position: 1, title: 'Part 1', contentMd: '    example  \n' };

  it('trims the title, preserves Markdown and leaves optional fields to Prisma', () => {
    expect(createLessonSchema.parse({ ...input, title: '  Part 1  ' })).toEqual(
      input,
    );
  });

  it('accepts optional media, practice test and requirement fields', () => {
    const lesson = {
      ...input,
      mediaId: randomUUID(),
      practiceTestId: randomUUID(),
      isRequired: true,
    };
    expect(createLessonSchema.parse(lesson)).toEqual(lesson);
  });

  it.each([
    { position: undefined },
    { position: 0 },
    { position: 1.5 },
    { position: 2_147_483_648 },
    { position: '1' },
    { title: '  ' },
    { title: 'x'.repeat(201) },
    { contentMd: ' \n\t' },
    { mediaId: 'invalid' },
    { practiceTestId: 'invalid' },
    { isRequired: 'false' },
    { courseId: randomUUID() },
    { id: randomUUID() },
  ])('rejects invalid or unexpected fields %j', (fields) => {
    expect(createLessonSchema.safeParse({ ...input, ...fields }).success).toBe(
      false,
    );
  });
});

describe('UpdateLessonDto', () => {
  it('does not reset isRequired when editing only the title', () => {
    expect(updateLessonSchema.parse({ title: ' Part 2 ' })).toStrictEqual({
      title: 'Part 2',
    });
  });

  it.each([{ mediaId: null }, { practiceTestId: null }, { isRequired: false }])(
    'keeps explicit changes %j',
    (fields) => {
      expect(updateLessonSchema.parse(fields)).toStrictEqual(fields);
    },
  );

  it.each([
    {},
    { title: undefined },
    { contentMd: ' ' },
    { title: 'Part 2', position: 2 },
    { courseId: randomUUID() },
    { isRequired: null },
    { mediaId: 'bad' },
  ])('rejects empty or invalid updates %j', (fields) => {
    expect(updateLessonSchema.safeParse(fields).success).toBe(false);
  });
});
