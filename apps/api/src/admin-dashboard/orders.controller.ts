import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import {
  Controller,
  Get,
  Header,
  Query,
  StreamableFile,
  Body,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { OrdersService } from './orders.service.js';
import {
  orderQuery,
  orderAction,
  type Action,
  type QueryInput,
} from './dto/orders.dto.js';
@ApiTags('Admin - Orders')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/orders')
export class OrdersController {
  constructor(private service: OrdersService) {}
  @Post()
  save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: orderAction }) data: Action,
  ) {
    return this.service.save(me.id, data);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  report(@Query({ schema: orderQuery }) query: QueryInput) {
    return this.service.report(query);
  }
  @Get('excel')
  @Header('Cache-Control', 'private, no-store')
  async excel(@Query({ schema: orderQuery }) query: QueryInput) {
    return new StreamableFile(await this.service.excel(query), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep.xlsx"',
    });
  }
}
