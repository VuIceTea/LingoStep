import { ServiceUnavailableException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { MediaStorageService } from './media-storage.service.js';

it('retries a late media bucket and stops polling after recovery', async () => {
  vi.useFakeTimers();
  vi.stubEnv('MEDIA_ENABLED', 'true');
  vi.stubEnv('MEDIA_BUCKET', 'lingostep-media');
  vi.stubEnv('MEDIA_REGION', 'us-east-1');
  const service = new MediaStorageService();
  try {
    const check = vi.spyOn(service, 'checkBucket')
      .mockRejectedValueOnce(new ServiceUnavailableException())
      .mockResolvedValue(undefined);
    await service.onApplicationBootstrap();
    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60000);
    expect(check).toHaveBeenCalledTimes(2);
  } finally {
    service.onModuleDestroy();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
});
