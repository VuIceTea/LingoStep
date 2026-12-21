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
