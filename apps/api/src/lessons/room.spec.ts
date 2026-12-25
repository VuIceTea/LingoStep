import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { LessonProgressService } from './lesson-progress.service.js';
import { noteSchema } from './dto/lesson-note.dto.js';

function setup() {
  const findFirst = vi.fn();
  const updateMany = vi.fn();
  const db = {
    enrollment: { findFirst },
    lessonProgress: { updateMany },
    $transaction: (work: (tx: unknown) => unknown) => work(db),
  };
  const service = new LessonProgressService(
    db as never,
    {
      accessibleBy: (user_id: string) => ({ user_id }),
    } as never,
  );
  return { service, findFirst, updateMany };
}

it('requires an accessible enrollment to load the room or write notes', async () => {
  const { service, updateMany } = setup();
  await expect(service.room('u', 'c')).rejects.toThrow(ForbiddenException);
  await expect(service.saveNote('u', 'c', 'l', 'x')).rejects.toThrow(
    ForbiddenException,
  );
  expect(updateMany).not.toHaveBeenCalled();
});
it('scopes notes to the current enrollment and lesson without changing completion', async () => {
  const { service, findFirst, updateMany } = setup();
  findFirst.mockResolvedValue({ id: 'en' });
  updateMany
    .mockResolvedValueOnce({ count: 1 })
    .mockResolvedValueOnce({ count: 0 });
  await service.saveNote('u', 'c', 'l', 'example');
  expect(findFirst.mock.calls[0][0].where).toEqual({
    user_id: 'u',
    course_id: 'c',
  });
  expect(updateMany).toHaveBeenCalledWith({
    where: { enrollment_id: 'en', course_id: 'c', lesson_id: 'l' },
    data: { note: 'example' },
  });
  await expect(service.saveNote('u', 'c', 'other', '')).rejects.toThrow(
    NotFoundException,
  );
});
it('allows clearing notes and rejects large or spoofed input', () => {
  expect(noteSchema.safeParse({ note: '' }).success).toBe(true);
  expect(noteSchema.safeParse({ note: 'x'.repeat(10001) }).success).toBe(false);
  expect(noteSchema.safeParse({ note: 'a', user_id: 'other' }).success).toBe(
    false,
  );
});
