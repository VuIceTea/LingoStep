import { Body, Controller, Get, Header, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { StorageService } from './storage.service.js';
import { driveInput } from './dto/storage.dto.js';
@Roles(Role.ADMIN)
@Controller('admin/storage')
export class StorageController {
  constructor(private storage: StorageService) {}
  @Get() @Header('Cache-Control', 'private, no-store') read() {
    return this.storage.read();
  }
  @Post() save(@Body({ schema: driveInput }) data: { drive: string }) {
    return this.storage.select(data.drive);
  }
}
