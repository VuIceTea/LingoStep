import { Controller, Get, Header } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AchievementService } from './achievement.service.js';
@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards/achievements')
export class AchievementController {
  constructor(private readonly achievements: AchievementService) {}
  @Get()
  @ApiOperation({ summary: 'Thành tích và huy hiệu Flashcard cá nhân' })
  @Header('Cache-Control', 'private, no-store')
  read(@CurrentUser() user: CurrentAccount) {
    return this.achievements.list(user.id);
  }
}
