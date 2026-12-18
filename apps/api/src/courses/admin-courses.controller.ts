import { Body, Controller, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CoursesService } from "./courses.service.js";
import { Roles } from "../common/decorators/role.decorator.js";
import { Role } from "../common/enums/role.enum.js";
import { type CreateCourseDto, createCourseSchema } from "./dto/create-course.dto.js";
import { CurrentUser } from "@nestjs/authentication";
import { type CurrentAccount } from "../auth/jwt-auth.provider.js";
import { forbidden, unauthorized } from "../common/swagger/error-responses.js";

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

}