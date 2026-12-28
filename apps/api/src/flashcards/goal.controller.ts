import { Body, Controller, Get, Put, Header } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { GoalService } from './goal.service.js';
import { goalSchema, type GoalDto } from './dto/goal.dto.js';
@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards/goal')
export class GoalController {
  constructor(private readonly goals: GoalService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  read(@CurrentUser() user: CurrentAccount) {
    return this.goals.progress(user.id);
  }
  @Put()
  update(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: goalSchema }) dto: GoalDto,
  ) {
    return this.goals.progress(user.id, dto.target);
  }
}
