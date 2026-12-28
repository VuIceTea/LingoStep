import { expect, it, vi } from 'vitest';
import {
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { fileLimit, validateAttachment } from './dto/message-file.dto.js';
import { MessageFilesService } from './message-files.service.js';

it('preserves Vietnamese file names without accepting path separators', async () => {
  const result = await validateAttachment({
    originalname: encodeURIComponent('Ôn tập.txt'),
    mimetype: 'text/plain',
    buffer: Buffer.from('lesson'),
  });
  expect(result.name).toBe('Ôn tập.txt');
});
it('rejects oversized files before decoding', async () => {
  await expect(
    validateAttachment({
      originalname: 'a.png',
      mimetype: 'image/png',
      buffer: Buffer.alloc(fileLimit + 1),
    }),
  ).rejects.toThrow(PayloadTooLargeException);
});
it.each([
  ['a.jpg', 'image/jpeg'],
  ['a.svg', 'image/svg+xml'],
  ['a.wav', 'audio/wav'],
  ['a.pdf', 'application/pdf'],
  ['a.docx', 'application/octet-stream'],
])('rejects disguised %s', async (originalname, mimetype) => {
  await expect(
    validateAttachment({
      originalname,
      mimetype,
      buffer: Buffer.from('not valid'),
    }),
  ).rejects.toThrow(BadRequestException);
});
it('scopes downloads to the viewer and returns no metadata for strangers', async () => {
  const findFirst = vi.fn().mockResolvedValue(null),
    readPrivate = vi.fn();
  const service = new MessageFilesService(
    { directMessage: { findFirst } } as never,
    {} as never,
    { readPrivate } as never,
  );
  await expect(service.download('me', '1')).rejects.toThrow(NotFoundException);
  expect(findFirst).toHaveBeenCalledWith({
    where: {
      id: 1n,
      recalled_at: null,
      OR: [
        { sender_id: 'me', sender_hidden: false },
        { recipient_id: 'me', recipient_hidden: false },
      ],
    },
  });
  expect(readPrivate).not.toHaveBeenCalled();
});
