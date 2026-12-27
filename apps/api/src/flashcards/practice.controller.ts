import { Body, Controller, Get, Header, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  answerSchema,
  practiceQuery,
  type PracticeQuery,
  type PracticeAnswer,
} from './dto/practice.dto.js';
import { PracticeService } from './practice.service.js';

@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards/practice')
export class PracticeController {
  constructor(private readonly service: PracticeService) {}
  @Post('answers')
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: answerSchema }) body: PracticeAnswer,
  ) {
    return this.service.save(user.id, body);
  }
  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  history(
    @CurrentUser() user: CurrentAccount,
    @Query({ schema: practiceQuery }) query: PracticeQuery,
  ) {
    return this.service.history(user.id, query.page);
  }
  @Get('accuracy')
  @Header('Cache-Control', 'private, no-store')
  accuracy(@CurrentUser() user: CurrentAccount) {
    return this.service.accuracy(user.id);
  }
}
