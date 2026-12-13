import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ExamTypesService {
    constructor(private readonly prisma: PrismaService) { }
    findAll() {
        return this.prisma.examType.findMany({
            select: { id: true, code: true, name: true },
            orderBy: { name: 'asc' }
        })
    }
}