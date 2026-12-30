import { AdminCredentialsService } from './admin-credentials.service.js';
import {
  credentialFilters,
  type CredentialFilters,
} from './dto/admin-credential.dto.js';
import { credentialCodeSchema } from './dto/verify-credential.dto.js';
import {
  Body,
  Get,
  Query,
  Header,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { CredentialsService } from './credentials.service.js';
import {
  revokeCredentialSchema,
  type RevokeCredentialDto,
} from './dto/revoke-credential.dto.js';

@ApiTags('Admin credentials')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/credentials')
export class AdminCredentialsController {
  constructor(
    private readonly credentials: CredentialsService,
    private admin: AdminCredentialsService,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Thống kê và lọc chứng chỉ' })
  list(@Query({ schema: credentialFilters }) query: CredentialFilters) {
    return this.admin.list(query);
  }
  @Get('eligible')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Học viên đủ điều kiện cấp chứng chỉ' })
  eligible() {
    return this.admin.eligible();
  }
  @Get('lookup/:code')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Đối chiếu chứng chỉ và trạng thái Blockchain' })
  lookup(@Param('code', { schema: credentialCodeSchema }) code: string) {
    return this.admin.lookup(code);
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Chi tiết chứng chỉ' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.detail(id);
  }
  @Post(':id/issue')
  @ApiOperation({ summary: 'Cấp chứng chỉ theo mã ghi danh' })
  issue(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.issue(id);
  }

  @Post(':id/revoke')
  @ApiOperation({ summary: 'Thu hồi giấy xác nhận hoàn thành khóa học' })
  revoke(
    @CurrentUser() user: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: revokeCredentialSchema }) dto: RevokeCredentialDto,
  ) {
    return this.credentials.revoke(id, user.id, dto.reason);
  }
}
