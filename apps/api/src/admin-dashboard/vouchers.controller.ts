import { Controller, Get, Post, Body } from '@nestjs/common';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { VouchersService } from './vouchers.service.js';
import { voucherSchema, type VoucherInput } from './dto/voucher.dto.js';
@Controller('admin/vouchers')
@Roles(Role.ADMIN)
export class VouchersController {
  constructor(private service: VouchersService) {}
  @Get() list() {
    return this.service.list();
  }
  @Get('promotions') promotions() {
    return this.service.list(true);
  }
  @Post() save(@Body({ schema: voucherSchema }) data: VoucherInput) {
    return this.service.save(data);
  }
}
