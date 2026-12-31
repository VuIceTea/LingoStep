import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AnalyticsService } from './analytics.service.js';
import { analyticsQuery, type AnalyticsQuery } from './dto/analytics.dto.js';
@ApiTags('Admin - Analytics')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private service: AnalyticsService) {}
  @Get()
  @ApiQuery({ name: 'period', enum: ['7', '30', '12m'], required: false })
  @Header('Cache-Control', 'private, no-store')
  report(@Query({ schema: analyticsQuery }) query: AnalyticsQuery) {
    return this.service.report(query);
  }
  @Get('excel')
  @ApiQuery({ name: 'period', enum: ['7', '30', '12m'], required: false })
  @ApiQuery({ name: 'q', required: false })
  @Header('Cache-Control', 'private, no-store')
  async excel(@Query({ schema: analyticsQuery }) query: AnalyticsQuery) {
    return new StreamableFile(await this.service.excel(query), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep.xlsx"',
    });
  }
}
