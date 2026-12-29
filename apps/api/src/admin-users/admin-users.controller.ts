import {
  Controller,
  Get,
  Post,
  Patch,
  Query,
  Body,
  Param,
  ParseUUIDPipe,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { AdminUsersService } from './admin-users.service.js';
import {
  listSchema,
  addSchema,
  updateSchema,
  type List,
  type Add,
  type Update,
} from './dto/users.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - Users')
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private users: AdminUsersService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(
    @CurrentUser() me: CurrentAccount,
    @Query({ schema: listSchema }) q: List,
  ) {
    return this.users.list(me.id, q);
  }
  @Post() add(@Body({ schema: addSchema }) input: Add) {
    return this.users.add(input);
  }
  @Patch(':id') update(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateSchema }) input: Update,
  ) {
    return this.users.update(me.id, id.toLowerCase(), input);
  }
}
