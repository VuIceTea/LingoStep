import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminAttemptsService } from './admin-attempts.service.js';
import {
  attemptFilters,
  type AttemptFilters,
} from './dto/admin-attempt.dto.js';
@ApiTags('Admin - Attempts')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/attempts')
export class AdminAttemptsController {
  constructor(private readonly service: AdminAttemptsService) {}
  @Get()
  @ApiOperation({ summary: 'Danh sách lượt thi và thống kê theo phiên bản đề' })
  list(@Query({ schema: attemptFilters }) filters: AttemptFilters) {
    return this.service.list(filters);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Xem bài làm và kết quả từng phần thi' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
}
