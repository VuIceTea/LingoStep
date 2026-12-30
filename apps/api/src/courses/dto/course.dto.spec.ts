import { randomUUID } from 'node:crypto';
import { createCourseSchema } from './create-course.dto.js';
import { updateCourseSchema } from './update-course.dto.js';
import { updateCourseStatusSchema } from './update-course-status.dto.js';
import {
  queryCourseSchema,
  queryAdminCourseSchema,
} from './query-course.dto.js';

const input = {
  examTypeId: randomUUID(),
  title: 'TOEIC 650',
  slug: 'toeic-650',
  description: 'Listening and reading',
};

describe('Course input schemas', () => {
  it('accepts generated cover keys in both create and edit', () => {
    const cover = 'cover-' + randomUUID();
    expect(createCourseSchema.parse({ ...input, cover }).cover).toBe(cover);
    expect(updateCourseSchema.parse({ cover }).cover).toBe(cover);
  });
  it.each(['../private', 'cover-not-a-uuid', 'https://example.com/image.jpg'])(
    'rejects arbitrary cover %s',
    (cover) => {
      expect(updateCourseSchema.safeParse({ cover }).success).toBe(false);
    },
  );
  it('normalizes the title, slug and description', () => {
    expect(
      createCourseSchema.parse({
        ...input,
        title: ' TOEIC 650 ',
        slug: ' TOEIC-650 ',
        description: ' Listening and reading ',
      }),
    ).toEqual(input);
  });
  it.each([
    { examTypeId: 'bad' },
    { title: ' 1234 ' },
    { slug: 'ab' },
    { slug: 'a--b' },
    { slug: 'two words' },
    { description: 'short' },
    { ownerId: randomUUID() },
    { status: 'published' },
  ])('rejects invalid creation fields %j', (fields) => {
    expect(createCourseSchema.safeParse({ ...input, ...fields }).success).toBe(
      false,
    );
  });
  it('accepts the exact maximum lengths but rejects longer values', () => {
    const limits = { title: 200, slug: 200, description: 5000 };
    for (const [key, max] of Object.entries(limits)) {
      const value = 'a'.repeat(max);
      expect(
        createCourseSchema.safeParse({ ...input, [key]: value }).success,
      ).toBe(true);
      expect(
        createCourseSchema.safeParse({ ...input, [key]: value + 'a' }).success,
      ).toBe(false);
    }
  });
  it('normalizes a partial edit without adding absent fields', () => {
    expect(updateCourseSchema.parse({ slug: ' IELTS-65 ' })).toEqual({
      slug: 'ielts-65',
    });
  });
  it.each([
    {},
    { title: ' ' },
    { slug: '-bad' },
    { title: input.title, examTypeId: input.examTypeId },
    { ownerId: randomUUID() },
    { status: 'published' },
  ])('rejects invalid edits %j', (fields) => {
    expect(updateCourseSchema.safeParse(fields).success).toBe(false);
  });
  it('allows only the three course states and no additional fields', () => {
    for (const status of ['draft', 'published', 'archived'])
      expect(updateCourseStatusSchema.parse({ status })).toEqual({ status });
    for (const body of [
      {},
      { status: 'active' },
      { status: 'draft', title: input.title },
    ])
      expect(updateCourseStatusSchema.safeParse(body).success).toBe(false);
  });
  it('shares pagination defaults and preserves admin-only filters', () => {
    const filters = { ownerId: randomUUID(), status: 'draft' };
    expect(queryCourseSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(queryCourseSchema.safeParse(filters).success).toBe(false);
    expect(
      queryAdminCourseSchema.parse({
        ...filters,
        page: '2',
        limit: '100',
        search: ' TOEIC ',
      }),
    ).toEqual({ ...filters, page: 2, limit: 100, search: 'TOEIC' });
  });
});
