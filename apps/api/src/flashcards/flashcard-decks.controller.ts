import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { createDeckSchema, updateDeckSchema, moveCardSchema, deckListSchema, deckDueSchema,
  type CreateDeckDto, type UpdateDeckDto, type MoveCardDto, type DeckListQuery } from './dto/flashcard-deck.dto.js';
import { FlashcardDecksService } from './flashcard-decks.service.js';

@ApiTags('Flashcard Decks')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcard-decks')
export class FlashcardDecksController {
  constructor(private readonly decks: FlashcardDecksService) {}
  @Post()
  @ApiOperation({ summary: 'Tạo bộ thẻ' })
  create(@CurrentUser() user: CurrentAccount, @Body({ schema: createDeckSchema }) dto: CreateDeckDto) {
    return this.decks.create(user.id, dto);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: CurrentAccount, @Query({ schema: deckListSchema }) query: DeckListQuery) {
    return this.decks.list(user.id, query);
  }
  @Patch('cards/:cardId/deck')
  @ApiOperation({ summary: 'Chuyển thẻ sang bộ khác hoặc bỏ khỏi bộ' })
  move(@CurrentUser() user: CurrentAccount, @Param('cardId', ParseUUIDPipe) cardId: string,
    @Body({ schema: moveCardSchema }) dto: MoveCardDto) {
    return this.decks.moveCard(user.id, cardId, dto.deckId);
  }
  @Get(':id/cards')
  @Header('Cache-Control', 'private, no-store')
  cards(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: deckListSchema }) query: DeckListQuery) {
    return this.decks.cards(user.id, id, query);
  }
  @Get(':id/due')
  @Header('Cache-Control', 'private, no-store')
  due(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: deckDueSchema }) query: z.infer<typeof deckDueSchema>) {
    return this.decks.due(user.id, id, query.limit);
  }
  @Get(':id/progress')
  @Header('Cache-Control', 'private, no-store')
  progress(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.decks.progress(user.id, id);
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.decks.get(user.id, id);
  }
  @Patch(':id')
  update(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateDeckSchema }) dto: UpdateDeckDto) {
    return this.decks.update(user.id, id, dto);
  }
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa bộ và giữ lại các thẻ' })
  delete(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.decks.delete(user.id, id);
  }
}
