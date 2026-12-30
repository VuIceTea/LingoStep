import {
  Controller,
  Get,
  Post,
  UploadedFile,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiTags,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { UploadCapacityInterceptor } from '../media/upload-policy.js';
import { type Upload, maxSize } from './dto/excel.dto.js';
import { ExcelImportService } from './excel-import.service.js';
const upload = FileInterceptor('file', {
  limits: { fileSize: maxSize + 1, files: 1, fields: 0 },
});
const fileBody = ApiBody({
  schema: {
    type: 'object',
    required: ['file'],
    properties: { file: { type: 'string', format: 'binary' } },
  },
});
@ApiTags('Admin - Tests')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@UseInterceptors(UploadCapacityInterceptor)
@Controller('admin/tests/excel')
export class AdminExcelController {
  constructor(private readonly excel: ExcelImportService) {}
  @Get('template')
  @ApiOperation({ summary: 'Tải mẫu đề thi Excel' })
  async template() {
    return new StreamableFile(await this.excel.sample(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep-DeThi.xlsx"',
    });
  }
  @Post('preview')
  @ApiOperation({ summary: 'Kiểm tra dữ liệu Excel theo dòng' })
  @ApiConsumes('multipart/form-data')
  @fileBody
  @UseInterceptors(upload)
  preview(@UploadedFile() file: Upload) {
    return this.excel.process(file);
  }
  @Post('import')
  @ApiOperation({ summary: 'Kiểm tra lại và nhập các đề dưới dạng bản nháp' })
  @ApiConsumes('multipart/form-data')
  @fileBody
  @UseInterceptors(upload)
  importFile(
    @UploadedFile() file: Upload,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.excel.process(file, user.id);
  }
}
