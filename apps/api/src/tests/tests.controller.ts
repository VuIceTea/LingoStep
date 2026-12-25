import { Body, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  bookmarkSchema,
  type BookmarkDto,
  libraryPage,
  libraryState,
} from './dto/library.dto.js';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  personalTest,
  publicTestQuery,
  type PublicTestQuery,
  publicTestPage,
  publicTestDetail,
} from './dto/public-test.dto.js';
import { TestLibraryService } from './test-library.service.js';

@ApiTags('Tests')
@Controller('tests')
export class TestsController {
  constructor(private readonly library: TestLibraryService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Xem thư viện đề thi',
    description:
      'Tìm theo tên phiên bản đã xuất bản. Lọc theo mã hoặc ID loại kỳ thi và phân trang từ đề mới nhất.',
  })
  @ApiOkResponse({
    description: 'Danh sách đề thi đã xuất bản.',
    standardSchema: publicTestPage,
  })
  @ApiBadRequestResponse({
    description: 'Tham số tìm kiếm hoặc phân trang không hợp lệ.',
  })
  findAll(@Query({ schema: publicTestQuery }) query: PublicTestQuery) {
    return this.library.findAll(query);
  }

  @Public()
  @Get('library/cards')
  @ApiOkResponse({ standardSchema: libraryPage })
  cards(@Query({ schema: publicTestQuery }) query: PublicTestQuery) {
    return this.library.findAll(query, true);
  }

  @Get('library/mine')
  @Roles(Role.STUDENT)
  @ApiBearerAuth()
  @ApiOkResponse({ standardSchema: libraryState })
  mine(@CurrentUser() user: CurrentAccount) {
    return this.library.mine(user.id);
  }

  @Get(':id/personal')
  @Roles(Role.STUDENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lịch sử của học viên với phiên bản đề hiện tại' })
  @ApiOkResponse({ standardSchema: personalTest })
  personal(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.library.personal(user.id, id);
  }

  @Put(':id/bookmark')
  @Roles(Role.STUDENT)
  @ApiBearerAuth()
  @ApiOkResponse({ standardSchema: bookmarkSchema })
  bookmark(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: bookmarkSchema }) body: BookmarkDto,
  ) {
    return this.library.bookmark(user.id, id, body.saved);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Xem cấu trúc đề thi đã xuất bản' })
  @ApiParam({
    name: 'id',
    description: 'ID đề thi trong thư viện',
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOkResponse({
    description: 'Thông tin đề thi và số câu hỏi theo từng phần.',
    standardSchema: publicTestDetail,
  })
  @ApiBadRequestResponse({ description: 'ID đề thi không hợp lệ.' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi đã xuất bản.' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.library.findOne(id);
  }
}
