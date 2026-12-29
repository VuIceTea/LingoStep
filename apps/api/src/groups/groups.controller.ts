import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';

import { GroupsService } from './groups.service.js';
import {
  create,
  send,
  history,
  command,
  type Create,
  type Send,
  type History,
  type Command,
} from './dto/groups.dto.js';
@ApiBearerAuth()
@ApiTags('Study groups')
@Roles(Role.STUDENT)
@Controller('me/groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() me: CurrentAccount) {
    return this.groups.list(me.id);
  }
  @Post() create(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: create }) data: Create,
  ) {
    return this.groups.create(me.id, data.name);
  }
  @Get(':id/resources')
  @Header('Cache-Control', 'private, no-store')
  resources(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.groups.resources(me.id, id.toLowerCase());
  }
  @Get(':id/decks/:message')
  @Header('Cache-Control', 'private, no-store')
  deck(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('message') message: string,
  ) {
    return this.groups.deck(me.id, id.toLowerCase(), message);
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  history(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: history }) data: History,
  ) {
    return this.groups.history(me.id, id.toLowerCase(), data.before, data);
  }
  @Post(':id')
  @Header('Cache-Control', 'private, no-store')
  send(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: send }) data: Send,
  ) {
    return this.groups.send(
      me.id,
      id.toLowerCase(),
      data.body,
      data.reply,
      undefined,
      data.mentions,
    );
  }
  @Put(':id')
  @Header('Cache-Control', 'private, no-store')
  command(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: command }) data: Command,
  ) {
    return this.groups.command(me.id, id.toLowerCase(), data);
  }
}
