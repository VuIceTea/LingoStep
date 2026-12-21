import { PayloadTooLargeException } from '@nestjs/common';
import { inspectVideo, maxVideoBytes } from './video.js';
it('rejects oversized video before opening it', async () => {
  await expect(
    inspectVideo({
      path: 'unused',
      size: maxVideoBytes + 1,
      mimetype: 'video/mp4',
    }),
  ).rejects.toBeInstanceOf(PayloadTooLargeException);
});
