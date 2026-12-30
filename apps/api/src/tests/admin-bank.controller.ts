import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { BankService } from './bank.service.js';
import {
  presetSchema,
  type PresetInput,
  bankInput,
  bankEdit,
  bankBuild,
  bankQuery,
  type BankInput,
  type BankEdit,
  type BankBuild,
  type BankQuery,
} from './dto/bank.dto.js';
@ApiTags('Admin - Question bank')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/question-bank')
export class AdminBankController {
  constructor(private readonly bank: BankService) {}
  @Get()
  @ApiOperation({ summary: 'Tìm và lọc câu hỏi trong ngân hàng' })
  list(@Query({ schema: bankQuery }) query: BankQuery) {
    return this.bank.list(query);
  }
  @Post()
  @ApiOperation({ summary: 'Thêm câu hỏi vào ngân hàng' })
  create(
    @Body({ schema: bankInput }) body: BankInput,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.bank.write(body, user.id);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật câu hỏi trong ngân hàng' })
  edit(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: bankEdit }) body: BankEdit,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.bank.write(body, user.id, { id, revision: body.revision });
  }
  @Get('presets')
  @ApiOperation({ summary: 'Danh sách cấu hình tạo đề cá nhân' })
  presets(@CurrentUser() user: CurrentAccount) {
    return this.bank.presets(user.id);
  }
  @Post('presets')
  @ApiOperation({ summary: 'Lưu cấu hình tạo đề theo tên' })
  savePreset(
    @Body({ schema: presetSchema }) input: PresetInput,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.bank.savePreset(user.id, input);
  }
  @Post('draft')
  @ApiOperation({ summary: 'Tạo đề nháp từ các câu đã chọn' })
  draft(
    @Body({ schema: bankBuild }) body: BankBuild,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.bank.build(body, user.id);
  }
}
