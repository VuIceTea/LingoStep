import { NotificationLiveService } from '../notifications/notification-live.service.js';
import { UploadCapacityInterceptor } from '../media/upload-policy.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { fileLimit, type ChatUpload } from '../lessons/dto/message-file.dto.js';
import {
  Param,
  ParseIntPipe,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
  Body,
  Controller,
  Get,
  Header,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { SupportService, studentInput, adminInput } from './support.service.js';
import type { z } from 'zod';
@Roles(Role.ADMIN)
@Controller('admin/support')
export class AdminSupportController {
  constructor(
    private service: SupportService,
    private live: NotificationLiveService,
  ) {}
  @Post('live-ticket')
  @Header('Cache-Control', 'no-store')
  ticket(@CurrentUser() me: CurrentAccount) {
    return this.live.issue(me, true);
  }
  @Get('alerts')
  @Header('Cache-Control', 'private, no-store')
  alerts(@CurrentUser() me: CurrentAccount) {
    return this.service.alerts(me.id);
  }
  @Post('read') read(@CurrentUser() me: CurrentAccount) {
    return this.service.mark(me.id);
  }

  @Get('files/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  file(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.download(id);
  }
  @Post('upload')
  @UseInterceptors(
    UploadCapacityInterceptor,
    FileInterceptor('file', {
      limits: { files: 1, fields: 1, fileSize: fileLimit },
    }),
  )
  upload(
    @CurrentUser() me: CurrentAccount,
    @Body('payload') payload: string,
    @UploadedFile() file: ChatUpload,
  ) {
    if (!file) throw new BadRequestException();
    let obj: unknown;
    try {
      obj = JSON.parse(payload);
    } catch {
      throw new BadRequestException();
    }
    const parsed = adminInput.safeParse(obj);
    if (!parsed.success) throw new BadRequestException();
    return this.service.admin(me.id, parsed.data, file);
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.service.list();
  }
  @Post() save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: adminInput }) data: z.infer<typeof adminInput>,
  ) {
    return this.service.admin(me.id, data);
  }
}
@Roles(Role.STUDENT)
@Controller('me/support')
export class StudentSupportController {
  @Get('files/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  file(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.download(id, me.id);
  }
  @Post('upload')
  @UseInterceptors(
    UploadCapacityInterceptor,
    FileInterceptor('file', {
      limits: { files: 1, fields: 1, fileSize: fileLimit },
    }),
  )
  upload(
    @CurrentUser() me: CurrentAccount,
    @Body('payload') payload: string,
    @UploadedFile() file: ChatUpload,
  ) {
    if (!file) throw new BadRequestException();
    let obj: unknown;
    try {
      obj = JSON.parse(payload);
    } catch {
      throw new BadRequestException();
    }
    const parsed = studentInput.safeParse(obj);
    if (!parsed.success) throw new BadRequestException();
    return this.service.student(me.id, parsed.data, file);
  }

  constructor(private service: SupportService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() me: CurrentAccount) {
    return this.service.list(me.id);
  }
  @Post() save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: studentInput }) data: z.infer<typeof studentInput>,
  ) {
    return this.service.student(me.id, data);
  }
}
