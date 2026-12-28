import { Controller, Get, Header, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { LeaderboardService } from './leaderboard.service.js';
import { boardQuery, type BoardQuery } from './dto/leaderboard.dto.js';
@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards/leaderboard')
export class LeaderboardController {
  constructor(private readonly board: LeaderboardService) {}
  @Get('history')
  @ApiOperation({ summary: 'Lịch sử XP cá nhân theo ngày và nguồn điểm' })
  @Header('Cache-Control', 'private, no-store')
  history(@CurrentUser() user: CurrentAccount) {
    return this.board.history(user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Bảng xếp hạng XP Flashcard' })
  @ApiQuery({ name: 'period', enum: ['week', 'month', 'all'], required: false })
  @Header('Cache-Control', 'private, no-store')
  read(
    @CurrentUser() user: CurrentAccount,
    @Query({ schema: boardQuery }) query: BoardQuery,
  ) {
    return this.board.list(user.id, query.period);
  }
}
