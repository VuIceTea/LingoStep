import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { followsQuery, type FollowsQuery } from './dto/follows.dto.js';
import { FollowsService } from './follows.service.js';

import { matchingSchema,type Matching, discoveryQuery,type DiscoveryQuery } from './dto/discovery.dto.js';

@ApiBearerAuth()
@ApiTags('Learning Dashboard')
@Roles(Role.STUDENT)
@Controller('me/follows')
export class FollowsController {
  constructor(private readonly service: FollowsService) {}

  @Get('matching')
  @Header('Cache-Control','private, no-store')
  @ApiOperation({summary:'Tùy chọn gợi ý bạn học'})
  preferences(@CurrentUser() user:CurrentAccount){
    return this.service.preferences(user.id)
  }

  @Put('matching')
  @ApiOperation({summary:'Lưu mục tiêu, trình độ và quyền chia sẻ'})
  savePreferences(@CurrentUser() user:CurrentAccount,@Body({schema:matchingSchema}) body:Matching){
    return this.service.preferences(user.id,body)
  }

  @Get('discover')
  @Header('Cache-Control','private, no-store')
  @ApiOperation({summary:'Tìm kiếm học viên có hồ sơ công khai'})
  discover(@CurrentUser() user:CurrentAccount,@Query({schema:discoveryQuery}) query:DiscoveryQuery){
    return this.service.discover(user.id,query)
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách theo dõi cá nhân' })
  list(@CurrentUser() user: CurrentAccount, @Query({schema: followsQuery}) query: FollowsQuery) {
    return this.service.list(user.id, query);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Theo dõi học viên' })
  follow(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.change(user.id, id.toLowerCase(), true);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Bỏ theo dõi học viên' })
  remove(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.change(user.id, id.toLowerCase(), false);
  }
}
