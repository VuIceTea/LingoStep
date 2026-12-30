import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { MediaStorageService } from './media-storage.service.js';

@Controller('course-covers')
export class CourseCoverController {
  constructor(private readonly storage: MediaStorageService) {}
  @Public()
  @Get(':id')
  async read(@Param('id', ParseUUIDPipe) id: string) {
    return new StreamableFile(
      await this.storage.readPrivate('course-covers/cover-' + id + '.webp'),
      { type: 'image/webp' },
    );
  }
}
