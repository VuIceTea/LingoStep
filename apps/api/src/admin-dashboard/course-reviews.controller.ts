import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Header,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import type { z } from 'zod';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Role } from '../common/enums/role.enum.js';
import { Roles } from '../common/decorators/role.decorator.js';
import {
  CourseReviewsService,
  submission,
  moderation,
} from './course-reviews.service.js';
@Controller('course-reviews')
export class CourseReviewsController {
  constructor(private reviews: CourseReviewsService) {}
  @Public()
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  list(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.publicList(id);
  }
  @Roles(Role.STUDENT)
  @Post()
  submit(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: submission }) data: z.infer<typeof submission>,
  ) {
    return this.reviews.submit(user.id, data);
  }
}
@Controller('admin/reviews')
@Roles(Role.ADMIN)
export class AdminReviewsController {
  constructor(private reviews: CourseReviewsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.reviews.list();
  }
  @Post() moderate(
    @Body({ schema: moderation }) data: z.infer<typeof moderation>,
  ) {
    return this.reviews.moderate(data);
  }
}
