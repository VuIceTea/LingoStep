import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Header,
  Param,
  ParseUUIDPipe,
  Ip,
} from '@nestjs/common';
import { Public, CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { checkout, type Checkout } from './dto/vnpay.dto.js';
import { VnpayService } from './vnpay.service.js';
@Controller('payments/vnpay')
export class VnpayController {
  constructor(private readonly service: VnpayService) {}
  @Public()
  @Get('offers')
  @Header('Cache-Control', 'no-store')
  offers() {
    return this.service.offers();
  }
  @Get('offers/me')
  @Header('Cache-Control', 'private, no-store')
  personalOffers(@CurrentUser() me: CurrentAccount) {
    return this.service.offers(me.id);
  }
  @Post('quote')
  @Roles(Role.STUDENT)
  quote(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: checkout }) data: Checkout,
  ) {
    return this.service.quote(me.id, data);
  }
  @Post('checkout')
  @Roles(Role.STUDENT)
  start(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: checkout }) data: Checkout,
    @Ip() ip: string,
  ) {
    return this.service.start(me.id, data, ip);
  }
  @Public()
  @Get('ipn')
  @Header('Cache-Control', 'no-store')
  notify(@Query() q: Record<string, string>) {
    return this.service.notify(q);
  }
  @Get('orders')
  @Roles(Role.STUDENT)
  @Header('Cache-Control', 'private, no-store')
  history(@CurrentUser() me: CurrentAccount) {
    return this.service.history(me.id);
  }
  @Get('orders/:id')
  @Roles(Role.STUDENT)
  @Header('Cache-Control', 'private, no-store')
  status(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.status(me.id, id);
  }
}
