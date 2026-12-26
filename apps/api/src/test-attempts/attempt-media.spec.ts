import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { findAttemptMedia } from './attempt-media.js';
function setup() {
  const attempt = {
    status: 'in_progress',
    deadline_at: null,
    attemptSections: [
      {
        testSection: {
          questionGroups: [
            { audio_id: 'audio', questions: [{ image_id: 'image' }] },
          ],
        },
      },
    ],
  };
  const findUnique = vi.fn().mockResolvedValue(attempt);
  const media = vi.fn().mockResolvedValue({
    kind: 'audio',
    status: 'ready',
    mime_type: 'audio/mpeg',
    object_key: 'audio/a.mp3',
  });
  const tx = {
    attempt: { findUnique },
    mediaAsset: { findUnique: media },
  } as unknown as Prisma.TransactionClient;
  return {
    attempt,
    findUnique,
    media,
    run: (id: string) => findAttemptMedia(tx, 'owner', 'attempt', id),
  };
}
it('signs only linked audio for the owner', async () => {
  const { run, findUnique } = setup();
  await expect(run('audio')).resolves.toBe('audio/a.mp3');
  expect(findUnique.mock.calls[0][0].where).toEqual({
    id: 'attempt',
    user_id: 'owner',
  });
});
it('accepts linked images with matching type', async () => {
  const { run, media } = setup();
  media.mockResolvedValue({
    kind: 'image',
    status: 'ready',
    mime_type: 'image/png',
    object_key: 'images/a.png',
  });
  await expect(run('image')).resolves.toBe('images/a.png');
});
it('rejects unlinked media without looking it up', async () => {
  const { run, media } = setup();
  await expect(run('other')).rejects.toBeInstanceOf(NotFoundException);
  expect(media).not.toHaveBeenCalled();
});
it('rejects another users attempt', async () => {
  const { run, findUnique } = setup();
  findUnique.mockResolvedValue(null);
  await expect(run('audio')).rejects.toBeInstanceOf(NotFoundException);
});
it.each([{ status: 'submitted' }, { deadline_at: new Date(0) }])(
  'rejects closed attempts %#',
  async (fields) => {
    const { run, findUnique, attempt } = setup();
    findUnique.mockResolvedValue({ ...attempt, ...fields });
    await expect(run('audio')).rejects.toBeInstanceOf(ConflictException);
  },
);
it('rejects wrong kind and unavailable media', async () => {
  const { run, media } = setup();
  media.mockResolvedValue({
    kind: 'image',
    status: 'ready',
    mime_type: 'image/png',
  });
  await expect(run('audio')).rejects.toBeInstanceOf(NotFoundException);
});

it('allows review of linked media after grading, even after the deadline', async () => {
  const { run, findUnique, attempt } = setup();
  findUnique.mockResolvedValue({
    ...attempt,
    status: 'graded',
    deadline_at: new Date(0),
  });
  await expect(run('audio')).resolves.toBe('audio/a.mp3');
  await expect(run('other')).rejects.toBeInstanceOf(NotFoundException);
});
