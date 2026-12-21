import { PayloadTooLargeException } from '@nestjs/common';
import { inspectAudio, maxAudioBytes } from './audio.js';
it('rejects audio over 50 MiB before parsing', async () => {
  await expect(
    inspectAudio(Buffer.alloc(maxAudioBytes + 1), 'audio/mpeg'),
  ).rejects.toBeInstanceOf(PayloadTooLargeException);
});
