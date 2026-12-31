import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CoursesService } from "./courses.service.js";
import { Roles } from "../common/decorators/role.decorator.js";
import { Role } from "../common/enums/role.enum.js";
import { type CreateCourseDto, createCourseSchema } from "./dto/create-course.dto.js";
import { CurrentUser } from "@nestjs/authentication";
import { type CurrentAccount } from "../auth/jwt-auth.provider.js";
import { badRequest, forbidden, unauthorized } from "../common/dto/error-responses.js";
import { type UpdateCourseDto, updateCourseSchema } from "./dto/update-course.dto.js";
import { type UpdateCourseStatusDto, updateCourseStatusSchema } from "./dto/update-course-status.dto.js";
import { type QueryAdminCourseDto, queryAdminCourseSchema } from "./dto/query-course.dto.js";
import { adminCoursePage } from './dto/course.responses.js';

@ApiTags('Admin - Courses')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/courses')
export class AdminCoursesController {
    constructor(private readonly coursesService: CoursesService) { }

    @Post()
    @ApiOperation({
        summary: 'Tạo khóa học mới',
        description: 'Tạo khóa học mới với trạng thái mặc định là bản nháp.'
    })
    @ApiCreatedResponse({
        description: 'Tạo khóa học thành công.',
    })
    @ApiBadRequestResponse({
        description: 'Dữ liệu khóa học không hợp lệ.'
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy loại kỳ thi đang hoạt động.'
    })
    @ApiConflictResponse({
        description: 'Slug khóa học đã tồn tại.'
    })
    create(@Body({ schema: createCourseSchema }) dto: CreateCourseDto, @CurrentUser() user: CurrentAccount) {
        return this.coursesService.create(dto, user.id);
    }

    @Get()
    @ApiOperation({
        summary: 'Lấy danh sách khóa học dành cho Admin',
        description: 'Hỗ trợ tìm kiếm, lọc loại kỳ thi, trạng thái, người tạo và phân trang.',
    })
    @ApiOkResponse({
        description: 'Lấy danh sách khóa học thành công.',
        standardSchema: adminCoursePage,
    })
    @ApiBadRequestResponse(
        badRequest('Tham số truy vấn không hợp lệ.', [
            'page: Too small: expected number to be >=1',
        ]),
    )
    findAllForAdmin(@Query({ schema: queryAdminCourseSchema }) query: QueryAdminCourseDto, @CurrentUser() user:CurrentAccount) {
        return user.roles.includes(Role.ADMIN) ? this.coursesService.findAllForAdmin(query) : this.coursesService.findAllForAdmin(query,user.id);
    }

    @Get(':id')
    @ApiOperation({
        summary: 'Lấy chi tiết khóa học dành cho Admin'
    })
    @ApiParam({
        name: 'id',
        description: 'ID của khóa học',
        schema: {
            type: 'string',
            format: 'uuid'
        }
    })
    @ApiOkResponse({
        description: 'Lấy chi tiết khóa học thành công.'
    })
    @ApiBadRequestResponse({
        description: 'ID khóa học không hợp lệ.',
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy khóa học.',
    })
    findOneForAdmin(@Param('id', ParseUUIDPipe) id: string) {
        return this.coursesService.findOneForAdmin(id);
    }

    @Patch(':id')
    @ApiOperation({
        summary: 'Cập nhật thông tin khóa học dành cho Admin'
    })
    @ApiParam({
        name: 'id',
        description: 'ID của khóa học',
        schema: {
            type: 'string',
            format: 'uuid'
        }
    })
    @ApiOkResponse({
        description: 'Cập nhật khóa học thành công.'
    })
    @ApiBadRequestResponse({
        description: 'ID hoặc dữ liệu cập nhật không hợp lệ.'
    })
    @ApiConflictResponse({
        description: 'Slug khóa học đã tồn tại.'
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy khóa học.'
    })
    update(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateCourseSchema }) dto: UpdateCourseDto) {
        return this.coursesService.update(id, dto);
    }

    @Patch(':id/status')
    @ApiOperation({
        summary: 'Thay đổi trạng thái khóa học',
    })
    @ApiParam({
        name: 'id',
        description: 'ID của khóa học',
        schema: {
            type: 'string',
            format: 'uuid',
        },
    })
    @ApiOkResponse({
        description: 'Cập nhật trạng thái thành công.',
    })
    @ApiBadRequestResponse({
        description: 'ID hoặc trạng thái không hợp lệ.',
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy khóa học.',
    })
    @ApiConflictResponse({
        description: 'Không đủ điều kiện chuyển trạng thái.',
    })
    updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateCourseStatusSchema }) dto: UpdateCourseStatusDto,) {
        return this.coursesService.updateStatus(id, dto);
    }
}