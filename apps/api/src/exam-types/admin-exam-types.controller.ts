import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { createExamTypeSchema, type CreateExamTypeDto } from './dto/create-exam-type.dto.js';
import { ExamTypesService } from './exam-types.service.js';
import { type UpdateExamTypeDto, updateExamTypeSchema } from './dto/update-exam-type.dto.js';
import { type UpdateExamTypeStatusDto, updateExamTypeStatusSchema } from './dto/update-exam-type-status.dto.js';
import { type QueryExamTypeDto, queryExamTypeSchema } from './dto/query-exam-type.dto.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Admin - Exam Types')
@Roles(Role.ADMIN)
@Controller('admin/exam-types')
export class AdminExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Post()
  @ApiOperation({
    summary: 'Tạo loại kỳ thi mới'
  })
  create(@Body({ schema: createExamTypeSchema }) dto: CreateExamTypeDto) {
    return this.examTypesService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách loại kỳ thi có phân trang'
  })
  findAllForAdmin(@Query({ schema: queryExamTypeSchema }) query: QueryExamTypeDto) {
    return this.examTypesService.findAllForAdmin(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Xem chi tiết loại kỳ thi dành cho quản trị viên'
  })
  findOneForAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.examTypesService.findOneForAdmin(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Cập nhật thông tin loại kỳ thi'
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateExamTypeSchema }) dto: UpdateExamTypeDto) {
    return this.examTypesService.update(id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Cập nhật trạng thái loại kỳ thi'
  })
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateExamTypeStatusSchema }) dto: UpdateExamTypeStatusDto) {
    return this.examTypesService.updateStatus(id, dto)
  }
}
