import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseInterceptors,
  UploadedFile,
  StreamableFile,
  Param,
  ParseUUIDPipe,
  ParseIntPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiConsumes,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminFlashcardsService } from './admin-flashcards.service.js';
import {
  mutation,
  exportFilter,
  type Mutation,
  type ExportFilter,
} from './dto/admin-flashcard.dto.js';
import { maxSize, type Upload } from '../tests/dto/excel.dto.js';
import { UploadCapacityInterceptor } from '../media/upload-policy.js';
const upload = FileInterceptor('file', {
  limits: { fileSize: maxSize + 1, files: 1, fields: 0 },
});
const download = (file: Buffer, name: string) =>
  new StreamableFile(file, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    disposition: 'attachment; filename="' + name + '.xlsx"',
  });
@Controller('admin/flashcards')
@ApiTags('Admin - Flashcards')
@ApiBearerAuth()
@Roles(Role.ADMIN)
export class AdminFlashcardsController {
  constructor(private service: AdminFlashcardsService) {}
  @Get()
  @ApiOperation({ summary: 'Danh sách bộ thẻ và từ vựng' })
  list() {
    return this.service.list();
  }
  @Post()
  @ApiOperation({ summary: 'Biên tập bộ thẻ và từ vựng' })
  change(@Body({ schema: mutation }) body: Mutation) {
    return this.service.change(body);
  }
  @Get('template')
  @ApiOperation({ summary: 'Tải Excel mẫu' })
  async template() {
    return download(await this.service.excel(), 'Flashcard-template');
  }
  @Get('export')
  @ApiOperation({ summary: 'Xuất từ vựng theo bộ lọc' })
  async export(@Query({ schema: exportFilter }) filter: ExportFilter) {
    return download(await this.service.excel(filter), 'Flashcards');
  }
  @Post(':id/:revision/preview')
  @ApiOperation({ summary: 'Kiểm tra từ vựng trong Excel' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(UploadCapacityInterceptor, upload)
  preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revision', ParseIntPipe) revision: number,
    @UploadedFile() file: Upload,
  ) {
    return this.service.process(id, revision, file);
  }
  @Post(':id/:revision/import')
  @ApiOperation({ summary: 'Nhập từ vựng vào bộ thẻ' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(UploadCapacityInterceptor, upload)
  importWords(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('revision', ParseIntPipe) revision: number,
    @UploadedFile() file: Upload,
  ) {
    return this.service.process(id, revision, file, true);
  }
}
