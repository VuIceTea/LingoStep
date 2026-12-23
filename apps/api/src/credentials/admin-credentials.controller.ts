import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { CredentialsService } from './credentials.service.js';
import { revokeCredentialSchema, type RevokeCredentialDto } from './dto/revoke-credential.dto.js';

@ApiTags('Admin credentials')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/credentials')
export class AdminCredentialsController {
  constructor(private readonly credentials: CredentialsService) {}

  @Post(':id/revoke')
  @ApiOperation({ summary: 'Thu hồi giấy xác nhận hoàn thành khóa học' })
  revoke(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: revokeCredentialSchema }) dto: RevokeCredentialDto) {
    return this.credentials.revoke(id, user.id, dto.reason);
  }
}
