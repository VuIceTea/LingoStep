import { Controller } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CoursesService } from "./courses.service.js";
import { Roles } from "../common/decorators/role.decorator.js";
import { Role } from "../common/enums/role.enum.js";

@ApiTags('Admin - Courses')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/courses')
export class AdminCoursesController {
    constructor(private readonly coursesService: CoursesService) { }
}