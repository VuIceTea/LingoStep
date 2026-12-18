import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ExamTypesService } from './exam-types.service.js';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { invalidId } from '../common/swagger/error-responses.js';
import { publicExamType, notFound } from './dto/exam-type.responses.js';

@ApiTags('Exam Types')
@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách loại kỳ thi đang hoạt động',
  })
  @ApiOkResponse({
    description: 'Các loại kỳ thi đang hoạt động, sắp xếp theo tên.',
    standardSchema: publicExamType.array(),
  })
  findAll() {
    return this.examTypesService.findAll();
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Lấy chi tiết loại kỳ thi',
  })
  @ApiOkResponse({
    description: 'Thông tin loại kỳ thi đang hoạt động.',
    standardSchema: publicExamType,
  })
  @ApiBadRequestResponse(invalidId)
  @ApiNotFoundResponse({
    ...notFound,
    description: 'Loại kỳ thi không tồn tại hoặc đã ngừng hoạt động.',
  })
  @ApiParam({
    name: 'id',
    description: 'ID của loại kỳ thi',
    required: true,
    schema: {
      type: 'string',
      format: 'uuid'
    },
    example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e'
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.examTypesService.findOne(id);
  }
}
