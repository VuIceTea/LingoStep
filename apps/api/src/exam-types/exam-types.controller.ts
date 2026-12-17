import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ExamTypesService } from './exam-types.service.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Exam Types')
@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách loại kỳ thi đang hoạt động'
  })
  findAll() {
    return this.examTypesService.findAll();
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Lấy chi tiết loại kỳ thi'
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.examTypesService.findOne(id)
  }
}
