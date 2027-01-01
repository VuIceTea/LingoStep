import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'node:stream';
import { createReadStream } from 'node:fs';
import {
  GetObjectCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { mediaConfig } from './media.config.js';

@Injectable()
export class MediaStorageService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly config = mediaConfig(process.env);
  private readonly client = this.config
    ? new S3Client(this.config.options)
    : null;

  private retry?: NodeJS.Timeout;
  private stopped = false;

  async onApplicationBootstrap(): Promise<void> {
    await this.probe(0);
  }

  private async probe(attempt: number): Promise<void> {
    if (!this.config) return;

    try {
      await this.checkBucket();
      this.logger.log('Kho media đã sẵn sàng.');
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      if (this.stopped) return;
      if (attempt === 0) {
        this.logger.warn(
          'Kho media chưa sẵn sàng. API sẽ tự kiểm tra lại. Nếu chạy cục bộ, kiểm tra Docker và chạy npm run media:up.',
        );
      }
      const delay = Math.min(60000, 3000 * 2 ** Math.min(attempt, 5));
      this.retry = setTimeout(() => void this.probe(attempt + 1), delay);
      this.retry.unref();
    }
  }

  async signReadUrl(key: string) {
    if (!this.client || !this.config)
      throw new ServiceUnavailableException('Kho media chưa được bật.');
    const expiresIn = 900;
    try {
      const url = await getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          ResponseCacheControl: 'private, no-store',
        }),
        { expiresIn },
      );
      return { url, expires_in: expiresIn };
    } catch {
      throw new ServiceUnavailableException('Không thể tạo liên kết media.');
    }
  }

  async bucketBytes() {
    if (!this.client || !this.config) return null;
    const abortSignal = AbortSignal.timeout(6500);
    let sum = 0,
      token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.config.bucket,
          ContinuationToken: token,
        }),
        { abortSignal },
      );
      for (const item of page.Contents ?? []) sum += item.Size ?? 0;
      token = page.NextContinuationToken;
    } while (token);
    return sum;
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
  async putObject(key: string, body: Buffer, contentType: string) {
    if (!this.client || !this.config)
      throw new ServiceUnavailableException('Kho media chưa được bật.');
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
    } catch {
      throw new ServiceUnavailableException(
        'Không thể tải file lên kho media.',
      );
    }
  }
  async putVideo(key: string, path: string, size: number) {
    if (!this.client || !this.config)
      throw new ServiceUnavailableException('Kho media chưa được bật.');
    const stream = createReadStream(path, { highWaterMark: 256 * 1024 });
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          Body: stream,
          ContentLength: size,
          ContentType: 'video/mp4',
        }),
        { abortSignal: AbortSignal.timeout(600000) },
      );
    } catch {
      throw new ServiceUnavailableException(
        'Không thể tải video lên kho media.',
      );
    } finally {
      stream.destroy();
    }
  }
  async readPrivate(key: string) {
    if (!this.client || !this.config) throw new ServiceUnavailableException();
    try {
      const result = await this.client.send(
        new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
      if (!(result.Body instanceof Readable)) throw new Error();
      return result.Body;
    } catch {
      throw new ServiceUnavailableException('Không thể đọc tệp tin nhắn.');
    }
  }
  async deleteObject(key: string) {
    if (!this.client || !this.config)
      throw new ServiceUnavailableException('Kho media chưa được bật.');
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }),
      { abortSignal: AbortSignal.timeout(5000) },
    );
  }

  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.client?.destroy();
  }
}
