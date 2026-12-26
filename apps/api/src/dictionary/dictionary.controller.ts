import { Controller, Get, Post, Body, Header, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { DictionaryService } from './dictionary.service.js';
import {
  querySchema,
  wordSchema,
  type WordInput,
  type LookupQuery,
} from './dto/dictionary.dto.js';
@ApiTags('Dictionary')
@Controller('dictionary')
export class DictionaryController {
  constructor(private readonly service: DictionaryService) {}
  @Public()
  @Get('suggest')
  @ApiOperation({ summary: 'Gợi ý từ theo tiền tố' })
  suggest(@Query({ schema: querySchema }) query: LookupQuery) {
    return this.service.suggest(query.q);
  }
  @Public()
  @Get('lookup')
  @ApiOperation({ summary: 'Tra từ Anh – Việt' })
  lookup(@Query({ schema: querySchema }) query: LookupQuery) {
    return this.service.lookup(query.q);
  }
  @Get('mine')
  @ApiBearerAuth()
  @Header('Cache-Control', 'private, no-store')
  mine(@CurrentUser() user: CurrentAccount) {
    return this.service.personal(user.id);
  }
  @Post('mine')
  @ApiBearerAuth()
  @Header('Cache-Control', 'private, no-store')
  remember(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: wordSchema }) input: WordInput,
  ) {
    return this.service.remember(user.id, input);
  }
}
