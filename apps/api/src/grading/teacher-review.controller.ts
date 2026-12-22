import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  HttpCode,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { TeacherReviewService } from './teacher-review.service.js';
import { reviewSchema, type ReviewDto } from './dto/teacher-review.dto.js';
@ApiTags('Teacher Reviews')
@ApiBearerAuth()
@Roles(Role.TEACHER, Role.ADMIN)
@Controller('teacher/attempts')
export class TeacherReviewController {
  constructor(private readonly reviews: TeacherReviewService) {}
  @Post(':id/sections/:sectionId/review')
  @HttpCode(200)
  @ApiOperation({ summary: 'Chấm phần thi thủ công đang chờ' })
  review(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Body({ schema: reviewSchema }) dto: ReviewDto,
  ) {
    return this.reviews.review(
      user.id,
      id,
      sectionId,
      dto,
      user.roles.includes(Role.ADMIN),
    );
  }
}
