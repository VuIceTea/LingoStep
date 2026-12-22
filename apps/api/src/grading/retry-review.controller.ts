import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { TeacherReviewService } from './teacher-review.service.js';
import { retryReviewSchema, type RetryReviewDto } from './dto/retry-review.dto.js';

@ApiTags('Teacher Reviews')
@ApiBearerAuth()
@Roles(Role.TEACHER, Role.ADMIN)
@Controller('teacher/retry-sessions')
export class RetryReviewController {
  constructor(private readonly reviews: TeacherReviewService) {}
  @Post(':retryId/questions/:questionId/review')
  @HttpCode(200)
  @ApiOperation({ summary: 'Chấm thủ công câu trả lời lượt ôn' })
  review(
    @CurrentUser() user: CurrentAccount,
    @Param('retryId', ParseUUIDPipe) retryId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: retryReviewSchema }) dto: RetryReviewDto,
  ) {
    return this.reviews.reviewRetry(user.id, retryId, questionId, dto, user.roles.includes(Role.ADMIN));
  }
}
