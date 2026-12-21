import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import {
  Injectable,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { mediaConfig } from './media.config.js';

@Injectable()
export class MediaStorageService implements OnModuleDestroy {
  private readonly config = mediaConfig(process.env);
  private readonly client = this.config
    ? new S3Client(this.config.options)
    : null;

  async checkBucket(): Promise<void> {
    if (!this.client || !this.config)
      throw new ServiceUnavailableException('Kho media chưa được bật.');
    try {
      await this.client.send(
        new HeadBucketCommand({ Bucket: this.config.bucket }),
        { abortSignal: AbortSignal.timeout(5000) },
      );
    } catch {
      throw new ServiceUnavailableException(
        'Không thể kiểm tra quyền truy cập kho media.',
      );
    }
  }
  onModuleDestroy() {
    this.client?.destroy();
  }
}
