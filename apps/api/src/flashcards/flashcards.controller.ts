import { Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { FlashcardsService } from './flashcards.service.js';

const dueQuery = z.strictObject({ limit: z.coerce.number().int().min(1).max(100).default(20) });
@ApiTags('Flashcards')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('flashcards')
export class FlashcardsController {
  constructor(private readonly cards: FlashcardsService) {}
  @Post('from-attempt/:id')
  @ApiOperation({ summary: 'Tạo thẻ từ câu sai hoặc bỏ trống của lượt thi đã chấm' })
  create(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.cards.createFromAttempt(user.id, id);
  }
  @Get('due')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách thẻ đến hạn ôn' })
  due(@CurrentUser() user: CurrentAccount, @Query({ schema: dueQuery }) query: z.infer<typeof dueQuery>) {
    return this.cards.due(user.id, query.limit);
  }
}
