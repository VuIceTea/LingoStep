import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import { CoursesService } from "./courses.service.js";
import { Public } from "@nestjs/authentication";
import { type QueryCourseDto, queryCourseSchema } from "./dto/query-course.dto.js";

@ApiTags('Courses')
@Controller('courses')
export class CoursesController {
    constructor(private readonly coursesService: CoursesService) { }

    @Public()
    @Get()
    @ApiOperation({
        summary: 'Lấy danh sách khóa học đã xuất bản',
    })
    @ApiOkResponse({
        description: 'Lấy danh sách khóa học thành công.'
    })
    findAll(
        @Query({ schema: queryCourseSchema }) query: QueryCourseDto,
    ) {
        return this.coursesService.findAll(query);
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
        description: 'Lấy chi tiết khóa học thành công.'
    })
    @ApiNotFoundResponse({
        description: 'Không tìm thấy khóa học'
    })
    findOne(@Param('slug') slug: string) {
        return this.coursesService.findOne(slug);
    }
}