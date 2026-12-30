import { validateDocument, type DocumentUpload } from './dto/document.dto.js';
function filename(file: { originalname?: string }) {
  if (!file.originalname) return undefined;
  let name = file.originalname;
  try {
    name = decodeURIComponent(name);
  } catch {}
  return (
    name
      .replace(/[\\/\x00-\x1f\x7f]/g, '')
      .trim()
      .slice(0, 220) || undefined
  );
}
import { unlink } from 'node:fs/promises';
import { inspectVideo, type VideoFile } from './video.js';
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
export type MediaFile = {
  originalname?: string;
  buffer: Buffer;
  mimetype: string;
};

export async function normalizeImage(file: MediaFile) {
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
  async uploadCover(file?: MediaFile) {
    if (!file?.buffer?.length) throw new BadRequestException('Thiếu ảnh bìa.');
    if (file.buffer.length > maxImageBytes)
      throw new PayloadTooLargeException();
    const { body } = await normalizeImage(file);
    const image = await sharp(body)
      .resize({
        width: 1600,
        height: 1000,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer();
    const cover = 'cover-' + randomUUID();
    await this.storage.putObject(
      'course-covers/' + cover + '.webp',
      image,
      'image/webp',
    );
    return { cover };
  }

  async uploadDocument(user: string, file?: DocumentUpload) {
    const f = validateDocument(file);
    const key = 'documents/' + randomUUID();
    await this.storage.putObject(key, f.body, 'application/octet-stream');
    return this.record(
      user,
      key,
      'document',
      'application/octet-stream',
      f.body.length,
      undefined,
      f.name,
    );
  }
  async uploadImage(uploaderId: string, file?: MediaFile) {
    if (!file?.buffer?.length) throw new BadRequestException('Thiếu file ảnh.');
    if (file.buffer.length > maxImageBytes)
      throw new PayloadTooLargeException();
    const { body, extension } = await normalizeImage(file);
    if (body.length > maxImageBytes) throw new PayloadTooLargeException();
    return this.save(
      uploaderId,
      body,
      file.mimetype,
      extension,
      undefined,
      filename(file),
    );
  }
  async uploadAudio(uploaderId: string, file?: MediaFile) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Thiếu file audio.');
    const { extension, mimeType, durationMs } = await inspectAudio(
      file.buffer,
      file.mimetype,
    );
    return this.save(
      uploaderId,
      file.buffer,
      mimeType,
      extension,
      durationMs,
      filename(file),
    );
  }
  async uploadVideo(
    uploaderId: string,
    file?: VideoFile & { originalname?: string },
  ) {
    if (!file?.path) throw new BadRequestException('Thiếu file video.');
    try {
      const durationMs = await inspectVideo(file);
      const key = 'videos/' + randomUUID() + '.mp4';
      await this.storage.putVideo(key, file.path, file.size);
      return await this.record(
        uploaderId,
        key,
        'video',
        'video/mp4',
        file.size,
        durationMs,
        filename(file),
      );
    } finally {
      await unlink(file.path).catch(() =>
        this.logger.warn('Không thể xóa file video tạm.'),
      );
    }
  }
  private async save(
    uploaderId: string,
    body: Buffer,
    mimeType: string,
    extension: string,
    durationMs?: number,
    name?: string,
  ) {
    const audio = durationMs !== undefined;
    const key = (audio ? 'audio/' : 'images/') + randomUUID() + '.' + extension;
    await this.storage.putObject(key, body, mimeType);
    return this.record(
      uploaderId,
      key,
      audio ? 'audio' : 'image',
      mimeType,
      body.length,
      durationMs,
      name,
    );
  }
  private async record(
    uploaderId: string,
    key: string,
    kind: 'video' | 'audio' | 'image' | 'document',
    mimeType: string,
    size: number,
    durationMs?: number,
    name?: string,
  ) {
    try {
      const asset = await this.prisma.mediaAsset.create({
        data: {
          uploader_id: uploaderId,
          filename: name,
          object_key: key,
          kind,
          ...(durationMs !== undefined ? { duration_ms: durationMs } : {}),
          mime_type: mimeType,
          size_bytes: BigInt(size),
          status: 'ready',
        },
        select: {
          id: true,
          kind: true,
          mime_type: true,
          size_bytes: true,
          status: true,
          created_at: true,
          ...(durationMs !== undefined ? { duration_ms: true } : {}),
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
