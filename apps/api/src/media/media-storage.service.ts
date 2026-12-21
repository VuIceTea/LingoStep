import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger, type OnApplicationBootstrap, ServiceUnavailableException, type OnModuleDestroy, } from '@nestjs/common';
import { mediaConfig } from './media.config.js';

@Injectable()
export class MediaStorageService
  implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly config = mediaConfig(process.env);
  private readonly client = this.config
    ? new S3Client(this.config.options)
    : null;

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config) return;

    try {
      await this.checkBucket();
      this.logger.log('Kho media đã sẵn sàng.');
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      this.logger.warn(
        'Không truy cập được kho media. Kiểm tra dịch vụ lưu trữ, bucket và quyền truy cập. API vẫn tiếp tục chạy.',
      );
    }
  }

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
