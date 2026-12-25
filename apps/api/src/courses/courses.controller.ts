import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import { CoursesService } from "./courses.service.js";
import { Public } from "@nestjs/authentication";
import { type QueryCourseDto, queryCourseSchema } from "./dto/query-course.dto.js";
import { courseDetails, catalogPage, publicCoursePage } from './dto/course.responses.js';
import { badRequest } from '../common/dto/error-responses.js';

@ApiTags('Courses')
@Controller('courses')
export class CoursesController {
    constructor(private readonly coursesService: CoursesService) { }

    @Public()
    @Get()
    @ApiOperation({
        summary: 'Lấy danh sách khóa học đã xuất bản',
        description: 'Hỗ trợ tìm kiếm, lọc loại kỳ thi và phân trang.',
    })
    @ApiOkResponse({
        description: 'Lấy danh sách khóa học thành công.',
        standardSchema: publicCoursePage,
    })
    @ApiBadRequestResponse(
        badRequest('Tham số truy vấn không hợp lệ.', [
            'page: Too small: expected number to be >=1',
        ]),
    )
    findAll(
        @Query({ schema: queryCourseSchema }) query: QueryCourseDto,
    ) {
        return this.coursesService.findAll(query);
    }

    @Public()
    @Get('catalog/cards')
    @ApiOperation({ summary: 'Danh sách khóa học kèm học phí (VND), trình độ và số bài học' })
    @ApiOkResponse({ standardSchema: catalogPage })
    cards(@Query({ schema: queryCourseSchema }) query: QueryCourseDto) {
        return this.coursesService.findAll(query, true);
    }

    @Public()
    @Get(':slug')
    @ApiOperation({
        summary: 'Lấy chi tiết khóa học theo slug'
    })
    @ApiParam({
        name: 'slug',
        description: 'Slug của khóa học',
        example: 'khoa-hoc-toeic-650-plus'
    })
    @ApiOkResponse({
        standardSchema: courseDetails,
        description: 'Lấy chi tiết khóa học thành công.'
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy khóa học'
    })
    findOne(@Param('slug') slug: string) {
        return this.coursesService.findOne(slug);
    }
}