import { FileInterceptor } from '@nestjs/platform-express';
import { fileLimit, type DocumentUpload } from './dto/document.dto.js';
import { mediaUpload, UploadCapacityInterceptor } from './upload-policy.js';
import { type VideoFile } from './video.js';
import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiResponse,
  ApiTags,
  ApiOperation,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { MediaService, type MediaFile } from './media.service.js';

@ApiTags('Admin - Media')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@ApiResponse({
  status: 429,
  description: 'Đã đạt giới hạn upload đồng thời. Hãy thử lại sau.',
})
@UseInterceptors(UploadCapacityInterceptor)
@Controller('admin/media')
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}
  @Post('course-covers')
  @ApiOperation({
    summary: 'Tải ảnh bìa công khai JPEG, PNG hoặc WebP, tối đa 5 MiB',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(mediaUpload('image'))
  uploadCover(@UploadedFile() file?: MediaFile) {
    return this.media.uploadCover(file);
  }

  @Post('documents')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fields: 0, fileSize: fileLimit + 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  uploadDocument(
    @CurrentUser() user: CurrentAccount,
    @UploadedFile() file?: DocumentUpload,
  ) {
    return this.media.uploadDocument(user.id, file);
  }

  @Post('images')
  @ApiOperation({
    summary:
      'Tải ảnh JPEG, PNG hoặc WebP lên (tối đa 5 MiB, 20 triệu điểm ảnh)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        kind: { type: 'string', example: 'image' },
        mime_type: { type: 'string', example: 'image/png' },
        size_bytes: { type: 'integer' },
        status: { type: 'string', example: 'ready' },
        created_at: { type: 'string', format: 'date-time' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Thiếu ảnh hoặc ảnh không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Cần quyền admin' })
  @ApiResponse({ status: 413, description: 'Ảnh vượt quá 5 MiB' })
  @ApiResponse({ status: 503, description: 'Kho media không khả dụng' })
  @UseInterceptors(mediaUpload('image'))
  uploadImage(
    @CurrentUser() user: CurrentAccount,
    @UploadedFile() file?: MediaFile,
  ) {
    return this.media.uploadImage(user.id, file);
  }
  @Post('audio')
  @ApiOperation({
    summary: 'Tải MP3 hoặc WAV PCM lên (tối đa 50 MiB)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        kind: { type: 'string', example: 'audio' },
        mime_type: { type: 'string', example: 'audio/mpeg' },
        duration_ms: { type: 'integer', example: 45000 },
        size_bytes: { type: 'integer' },
        status: { type: 'string', example: 'ready' },
        created_at: { type: 'string', format: 'date-time' },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Thiếu audio hoặc audio không hợp lệ',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Cần quyền admin' })
  @ApiResponse({ status: 413, description: 'Audio vượt quá 50 MiB' })
  @ApiResponse({ status: 503, description: 'Kho media không khả dụng' })
  @UseInterceptors(mediaUpload('audio'))
  uploadAudio(
    @CurrentUser() user: CurrentAccount,
    @UploadedFile() file?: MediaFile,
  ) {
    return this.media.uploadAudio(user.id, file);
  }
  @Post('videos')
  @ApiOperation({
    summary: 'Tải video MP4 H.264 lên (tối đa 500 MiB)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        kind: { type: 'string', example: 'video' },
        mime_type: { type: 'string', example: 'video/mp4' },
        duration_ms: { type: 'integer', example: 45000 },
        size_bytes: { type: 'integer' },
        status: { type: 'string', example: 'ready' },
        created_at: { type: 'string', format: 'date-time' },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Thiếu video hoặc video không hợp lệ',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Cần quyền admin' })
  @ApiResponse({ status: 413, description: 'Video vượt quá 500 MiB' })
  @ApiResponse({ status: 503, description: 'Kho media không khả dụng' })
  @UseInterceptors(mediaUpload('video'))
  uploadVideo(
    @CurrentUser() user: CurrentAccount,
    @UploadedFile() file?: VideoFile,
  ) {
    return this.media.uploadVideo(user.id, file);
  }
}
