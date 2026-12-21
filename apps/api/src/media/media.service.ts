import { inspectAudio } from './audio.js';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaStorageService } from './media-storage.service.js';

export const maxImageBytes = 5 * 1024 * 1024;
export type MediaFile = { buffer: Buffer; mimetype: string };

async function normalizeImage(file: MediaFile) {
  try {
    const image = sharp(file.buffer, {
      limitInputPixels: 20000000,
      failOn: 'warning',
    });
    const { format, pages } = await image.metadata();
    if (
      (format !== 'jpeg' && format !== 'png' && format !== 'webp') ||
      file.mimetype !== 'image/' + format ||
      (pages ?? 1) > 1
    )
      throw new Error();
    const body = await image.rotate().toFormat(format).toBuffer();
    return { body, extension: format === 'jpeg' ? 'jpg' : format };
  } catch {
    throw new BadRequestException(
      'Cần ảnh JPEG, PNG hoặc WebP hợp lệ, tối đa 20 triệu điểm ảnh.',
    );
  }
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
  ) {}
  async uploadImage(uploaderId: string, file?: MediaFile) {
    if (!file?.buffer?.length) throw new BadRequestException('Thiếu file ảnh.');
    if (file.buffer.length > maxImageBytes)
      throw new PayloadTooLargeException();
    const { body, extension } = await normalizeImage(file);
    if (body.length > maxImageBytes) throw new PayloadTooLargeException();
    return this.save(uploaderId, body, file.mimetype, extension);
  }
  async uploadAudio(uploaderId: string, file?: MediaFile) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Thiếu file audio.');
    const { extension, mimeType, durationMs } = await inspectAudio(
      file.buffer,
      file.mimetype,
    );
    return this.save(uploaderId, file.buffer, mimeType, extension, durationMs);
  }
  private async save(
    uploaderId: string,
    body: Buffer,
    mimeType: string,
    extension: string,
    durationMs?: number,
  ) {
    const audio = durationMs !== undefined;
    const key = (audio ? 'audio/' : 'images/') + randomUUID() + '.' + extension;
    await this.storage.putObject(key, body, mimeType);

    try {
      const asset = await this.prisma.mediaAsset.create({
        data: {
          uploader_id: uploaderId,
          object_key: key,
          kind: audio ? 'audio' : 'image',
          ...(audio ? { duration_ms: durationMs } : {}),
          mime_type: mimeType,
          size_bytes: BigInt(body.length),
          status: 'ready',
        },
        select: {
          id: true,
          kind: true,
          mime_type: true,
          size_bytes: true,
          status: true,
          created_at: true,
          ...(audio ? { duration_ms: true } : {}),
        },
      });
      return { ...asset, size_bytes: Number(asset.size_bytes) };
    } catch (error) {
      try {
        await this.storage.deleteObject(key);
      } catch {
        this.logger.error('Không thể dọn file sau lỗi lưu dữ liệu: ' + key);
      }
      throw error;
    }
  }
}
