import {
  Query,
  Controller,
  Get,
  Header,
  Post,
  Param,
  ParseUUIDPipe,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { UploadCapacityInterceptor } from '../media/upload-policy.js';
import { type ChatUpload, fileLimit } from '../lessons/dto/message-file.dto.js';
import { replyQuery, type ReplyQuery } from '../lessons/dto/messages.dto.js';
import { GroupsService } from './groups.service.js';
@ApiBearerAuth()
@ApiTags('Study groups')
@Roles(Role.STUDENT)
@Controller('me/groups')
export class GroupFilesController {
  constructor(private files: GroupsService) {}
  @Post(':id/files')
  @ApiOperation({ summary: 'Gửi ảnh, tệp hoặc ghi âm (10 MiB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    UploadCapacityInterceptor,
    FileInterceptor('file', {
      limits: { fileSize: fileLimit + 1, fields: 0, files: 1 },
    }),
  )
  upload(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) peer: string,
    @Query({ schema: replyQuery }) query: ReplyQuery,
    @UploadedFile() file?: ChatUpload,
  ) {
    return this.files.upload(me.id, peer.toLowerCase(), file, query.reply);
  }
  @Get('files/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Đọc tệp trong nhóm học tập' })
  download(@CurrentUser() me: CurrentAccount, @Param('id') id: string) {
    return this.files.download(me.id, id);
  }
}
