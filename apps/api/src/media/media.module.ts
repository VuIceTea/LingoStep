import { CourseCoverController } from './course-cover.controller.js';
import { MediaLibraryController } from './media-library.controller.js';
import { MediaLibraryService } from './media-library.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminMediaController } from './admin-media.controller.js';
import { MediaService } from './media.service.js';
import { MediaStorageService } from './media-storage.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [CourseCoverController, AdminMediaController, MediaLibraryController],
  providers: [MediaStorageService, MediaService, MediaLibraryService],
  exports: [MediaStorageService],
})
export class MediaModule {}
