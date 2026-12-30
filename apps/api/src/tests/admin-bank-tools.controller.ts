import { Body, Query } from '@nestjs/common';
import { BankSampleService } from './bank-sample.service.js';
import {
  bankQuery,
  sampleSchema,
  type BankQuery,
  type SampleInput,
} from './dto/bank.dto.js';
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
import { BankExcelService } from './bank-excel.service.js';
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
@ApiTags('Admin - Question bank')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@UseInterceptors(UploadCapacityInterceptor)
@Controller('admin/question-bank/tools')
export class AdminBankToolsController {
  constructor(
    private readonly excel: BankExcelService,
    private readonly sampler: BankSampleService,
  ) {}
  @Post('sample')
  @ApiOperation({
    summary: 'Chọn ngẫu nhiên câu hỏi theo kỹ năng và tỷ lệ độ khó',
  })
  sample(@Body({ schema: sampleSchema }) input: SampleInput) {
    return this.sampler.sample(input);
  }
  @Get('export')
  @ApiOperation({ summary: 'Xuất câu hỏi theo bộ lọc' })
  async download(@Query({ schema: bankQuery }) input: BankQuery) {
    return new StreamableFile(await this.excel.download(input), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep-NganHang.xlsx"',
    });
  }
  @Get('template')
  @ApiOperation({ summary: 'Tải mẫu ngân hàng câu hỏi' })
  async template() {
    return new StreamableFile(await this.excel.download(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep-NganHang-Mau.xlsx"',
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
  @ApiOperation({ summary: 'Nhập ngân hàng câu hỏi từ Excel' })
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
