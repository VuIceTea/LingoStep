import {
  Body,
  Controller,
  Get,
  Post,
  Delete,
  Param,
  ParseUUIDPipe,
  UploadedFiles,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { UploadCapacityInterceptor } from '../media/upload-policy.js';
import { fileLimit, type ChatUpload } from './dto/message-file.dto.js';
import { contentSchema, type ContentInput } from './dto/lesson-content.dto.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Lesson content')
@ApiBearerAuth()
@Controller('courses/:courseId/content')
export class LessonContentController {
  constructor(private readonly lessons: LessonsService) {}
  @Roles(Role.ADMIN)
  @Get()
  list(@Param('courseId', ParseUUIDPipe) course: string) {
    return this.lessons.content(course);
  }
  @Roles(Role.ADMIN)
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['lesson'],
      properties: {
        lesson: {
          type: 'string',
          description: 'JSON thông tin và vị trí bài học',
        },
        files: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @UseInterceptors(
    UploadCapacityInterceptor,
    FilesInterceptor('files', 5, {
      limits: {
        files: 5,
        fileSize: fileLimit + 1,
        fields: 1,
        fieldSize: 262144,
      },
    }),
  )
  save(
    @Param('courseId', ParseUUIDPipe) course: string,
    @Body('lesson', { schema: contentSchema }) input: ContentInput,
    @UploadedFiles() files: ChatUpload[],
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.lessons.saveContent(course, input, files || [], user.id,!user.roles.includes(Role.ADMIN));
  }
  @Roles(Role.ADMIN)
  @Delete(':id')
  remove(
    @Param('courseId', ParseUUIDPipe) course: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lessons.removeContent(course, id);
  }
  @Roles(Role.ADMIN)
  @Get(':id/preview')
  preview(
    @Param('courseId', ParseUUIDPipe) course: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lessons.preview(course, id);
  }
  @Roles(Role.ADMIN, Role.STUDENT)
  @Get(':id/documents/:doc')
  async download(
    @Param('courseId', ParseUUIDPipe) course: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('doc', ParseUUIDPipe) doc: string,
    @CurrentUser() user: CurrentAccount,
  ) {
    const file = await this.lessons.downloadDocument(
      course,
      id,
      doc,
      user.roles.includes(Role.ADMIN)||user.assignedDocument ? undefined : user.id,
    );
    return new StreamableFile(file.stream, {
      type: 'application/octet-stream',
      disposition:
        "attachment; filename*=UTF-8''" +
        encodeURIComponent(file.name).replace(/'/g, '%27'),
    });
  }
}
