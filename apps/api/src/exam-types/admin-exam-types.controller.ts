import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  createExamTypeSchema,
  type CreateExamTypeDto,
} from './dto/create-exam-type.dto.js';
import { ExamTypesService } from './exam-types.service.js';
import {
  type UpdateExamTypeDto,
  updateExamTypeSchema,
} from './dto/update-exam-type.dto.js';
import {
  type UpdateExamTypeStatusDto,
  updateExamTypeStatusSchema,
} from './dto/update-exam-type-status.dto.js';
import {
  type QueryExamTypeDto,
  queryExamTypeSchema,
} from './dto/query-exam-type.dto.js';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  invalidId,
  badRequest,
  unauthorized,
  forbidden,
} from '../common/swagger/error-responses.js';
import {
  createdExamType,
  adminExamType,
  examTypePage,
  notFound,
  duplicateCode,
} from './dto/exam-type.responses.js';

@ApiTags('Admin - Exam Types')
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/exam-types')
export class AdminExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Post()
  @ApiOperation({
    summary: 'Tạo loại kỳ thi mới',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo loại kỳ thi.',
    standardSchema: createdExamType,
  })
  @ApiBadRequestResponse(
    badRequest('Mã, tên hoặc trạng thái không hợp lệ.', [
      'name: Too small: expected string to have >=1 characters',
    ]),
  )
  @ApiConflictResponse(duplicateCode)
  create(@Body({ schema: createExamTypeSchema }) dto: CreateExamTypeDto) {
    return this.examTypesService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách loại kỳ thi có phân trang',
  })
  @ApiOkResponse({
    description: 'Danh sách loại kỳ thi và thông tin phân trang.',
    standardSchema: examTypePage,
  })
  @ApiBadRequestResponse(
    badRequest('Bộ lọc hoặc tham số phân trang không hợp lệ.', [
      'page: Too small: expected number to be >=1',
    ]),
  )
  findAllForAdmin(
    @Query({ schema: queryExamTypeSchema }) query: QueryExamTypeDto,
  ) {
    return this.examTypesService.findAllForAdmin(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Xem chi tiết loại kỳ thi dành cho quản trị viên',
  })
  @ApiOkResponse({
    description: 'Chi tiết loại kỳ thi, kể cả khi đã ngừng hoạt động.',
    standardSchema: adminExamType,
  })
  @ApiBadRequestResponse(invalidId)
  @ApiNotFoundResponse(notFound)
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
  findOneForAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.examTypesService.findOneForAdmin(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Cập nhật thông tin loại kỳ thi',
  })
  @ApiOkResponse({
    description: 'Thông tin loại kỳ thi sau khi cập nhật.',
    standardSchema: adminExamType,
  })
  @ApiBadRequestResponse(
    badRequest('UUID không hợp lệ hoặc cần cung cấp mã hay tên hợp lệ.', [
      'Cần cung cấp mã hoặc tên kỳ thi.',
    ]),
  )
  @ApiNotFoundResponse(notFound)
  @ApiConflictResponse(duplicateCode)
  @ApiParam({
    name: 'id',
    description: 'ID của loại kỳ thi',
    schema: {
      type: 'string',
      format: 'uuid'
    },
    example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e'
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateExamTypeSchema }) dto: UpdateExamTypeDto,
  ) {
    return this.examTypesService.update(id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Cập nhật trạng thái loại kỳ thi',
  })
  @ApiOkResponse({
    description: 'Loại kỳ thi sau khi đổi trạng thái.',
    standardSchema: adminExamType,
  })
  @ApiBadRequestResponse(
    badRequest(
      'UUID không hợp lệ hoặc trạng thái khác active và inactive.',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiNotFoundResponse(notFound)
  @ApiParam({
    name: 'id',
    description: 'ID của loại kỳ thi',
    schema: {
      type: 'string',
      format: 'uuid'
    },
    example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e'
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateExamTypeStatusSchema }) dto: UpdateExamTypeStatusDto,
  ) {
    return this.examTypesService.updateStatus(id, dto);
  }
}
