import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiOkResponse,
  ApiResponse,
  ApiNoContentResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { MediaLibraryService } from './media-library.service.js';
import {
  libraryQuery,
  type LibraryQuery,
  assetDetail,
  assetPage,
  previewSchema,
} from './dto/media-library.dto.js';

@ApiTags('Admin - Media')
@ApiBearerAuth()
@ApiResponse({ status: 400, description: 'Tham số không hợp lệ' })
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Cần quyền admin' })
@Roles(Role.ADMIN)
@Controller('admin/media')
export class MediaLibraryController {
  constructor(private readonly library: MediaLibraryService) {}
  @Get()
  @ApiOperation({ summary: 'Tìm kiếm và phân trang thư viện media' })
  @ApiOkResponse({ standardSchema: assetPage })
  list(@Query({ schema: libraryQuery }) query: LibraryQuery) {
    return this.library.list(query);
  }
  @Get(':id')
  @ApiOperation({ summary: 'Xem thông tin và số nơi sử dụng media' })
  @ApiOkResponse({ standardSchema: assetDetail })
  @ApiResponse({ status: 404, description: 'Không tìm thấy media' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.library.detail(id);
  }
  @Get(':id/preview')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Tạo link xem trước trong 15 phút' })
  @ApiOkResponse({ standardSchema: previewSchema })
  @ApiResponse({ status: 404, description: 'Không tìm thấy media' })
  @ApiResponse({ status: 409, description: 'Media chưa sẵn sàng' })
  @ApiResponse({ status: 503, description: 'Không thể cấp link' })
  preview(@Param('id', ParseUUIDPipe) id: string) {
    return this.library.preview(id);
  }
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xóa vĩnh viễn media chưa được sử dụng' })
  @ApiNoContentResponse({ description: 'Đã xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy media' })
  @ApiResponse({ status: 409, description: 'Media đang được sử dụng' })
  @ApiResponse({ status: 503, description: 'Không thể xóa file' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.library.remove(id);
  }
}
