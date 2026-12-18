import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { CoursesService } from "./courses.service.js";
import { CoursesController } from "./courses.controller.js";
import { AdminCoursesController } from "./admin-courses.controller.js";

@Module({
    imports: [PrismaModule],
    controllers: [CoursesController, AdminCoursesController],
    providers: [CoursesService]
})

export class CoursesModule { }