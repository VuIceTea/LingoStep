import { Body, Delete, HttpCode, Patch, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { flashcardDueQuerySchema, type FlashcardDueQuery } from './dto/flashcard-due-query.dto.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { flashcardReviewSchema, type FlashcardReviewDto } from './dto/flashcard-review.dto.js';
import { createFlashcardSchema, updateFlashcardSchema, flashcardListSchema, type CreateFlashcardDto, type UpdateFlashcardDto, type FlashcardListQuery } from './dto/manage-flashcards.dto.js';
import { flashcardStatsQuerySchema, type FlashcardStatsQuery } from './dto/flashcard-stats.dto.js';
import { FlashcardsService } from './flashcards.service.js';

@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards')
export class FlashcardsController {
  constructor(private readonly cards: FlashcardsService) {}
  @Post()
  @ApiOperation({ summary: 'Tạo flashcard cá nhân' })
  createPersonal(@CurrentUser() user: CurrentAccount, @Body({ schema: createFlashcardSchema }) dto: CreateFlashcardDto) {
    return this.cards.create(user.id, dto);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách flashcard cá nhân' })
  list(@CurrentUser() user: CurrentAccount, @Query({ schema: flashcardListSchema }) query: FlashcardListQuery) {
    return this.cards.list(user.id, query);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Sửa nội dung flashcard' })
  update(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateFlashcardSchema }) dto: UpdateFlashcardDto) {
    return this.cards.update(user.id, id, dto);
  }
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa flashcard cá nhân' })
  delete(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.cards.delete(user.id, id);
  }
  @Post('from-attempt/:id')
  @ApiOperation({ summary: 'Tạo thẻ từ câu sai hoặc bỏ trống của lượt thi đã chấm' })
  create(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.cards.createFromAttempt(user.id, id);
  }
  @Post(':id/review')
  @ApiOperation({ summary: 'Đánh giá mức độ nhớ và lên lịch ôn tiếp' })
  review(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: flashcardReviewSchema }) dto: FlashcardReviewDto,
  ) {
    return this.cards.review(user.id, id, dto);
  }
  @Get(':id/reviews')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Lịch sử ôn thẻ' })
  reviews(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: flashcardDueQuerySchema }) query: FlashcardDueQuery,
  ) {
    return this.cards.reviews(user.id, id, query.limit);
  }
  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Lịch sử ôn tập trong 30 ngày theo giờ Việt Nam' })
  history(@CurrentUser() user: CurrentAccount) {
    return this.cards.history(user.id);
  }

  @Get('stats')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Thống kê thẻ và lịch ôn theo ngày UTC' })
  stats(@CurrentUser() user: CurrentAccount, @Query({ schema: flashcardStatsQuerySchema }) query: FlashcardStatsQuery) {
    return this.cards.stats(user.id, query.days);
  }
  @Get('due')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách thẻ đến hạn ôn' })
  due(@CurrentUser() user: CurrentAccount, @Query({ schema: flashcardDueQuerySchema }) query: FlashcardDueQuery) {
    return this.cards.due(user.id, query.limit);
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem flashcard cá nhân' })
  get(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.cards.get(user.id, id);
  }
}
