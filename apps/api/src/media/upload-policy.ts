import { tmpdir } from 'node:os';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { defer, finalize } from 'rxjs';
import { maxAudioBytes } from './audio.js';
import { maxVideoBytes } from './video.js';
import { maxImageBytes } from './media.service.js';

const rules = {
  image: {
    max: maxImageBytes,
    types: ['image/png', 'image/jpeg', 'image/webp'],
  },
  audio: {
    max: maxAudioBytes,
    types: [
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
      'audio/mpeg',
      'audio/mp3',
    ],
  },
  video: { max: maxVideoBytes, types: ['video/mp4'] },
};

export function mediaUpload(kind: keyof typeof rules) {
  const rule = rules[kind];
  return FileInterceptor('file', {
    ...(kind === 'video' ? { dest: tmpdir() } : {}),
    // Multer signals a limit when the final byte reaches fileSize.
    // Services enforce the inclusive maximum after multipart parsing.
    limits: { files: 1, fields: 0, fileSize: rule.max + 1, fieldNameSize: 64 },
    fileFilter(_req, file, done) {
      if (!rule.types.includes(file.mimetype))
        return done(
          new BadRequestException('Loại tệp không được hỗ trợ.'),
          false,
        );
      done(null, true);
    },
  });
}

// One shared limit per API process, before Multer buffers or writes files.
@Injectable()
export class UploadCapacityInterceptor implements NestInterceptor {
  private active = 0;
  private readonly limit = 2;
  intercept(_context: ExecutionContext, next: CallHandler) {
    return defer(() => {
      if (this.active >= this.limit)
        throw new HttpException(
          'Đang xử lý nhiều tệp. Vui lòng thử lại sau.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      this.active++;
      return defer(() => next.handle()).pipe(
        finalize(() => {
          this.active--;
        }),
      );
    });
  }
}
