import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateExamTypeDto } from './dto/create-exam-type.dto.js';

@Injectable()
export class ExamTypesService {
  constructor(private readonly prisma: PrismaService) { }

  findAll() {
    return this.prisma.examType.findMany({
      where: { status: ExamTypeStatus.ACTIVE },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateExamTypeDto) {
    try {
      return await this.prisma.examType.create({
        data: { code: dto.code, name: dto.name, status: dto.status },
        select: { id: true, code: true, name: true, status: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Mã kỳ thi đã tồn tại.');
      }
      throw error;
    }
  }

  async findOne(id: string) {
    const examType = await this.prisma.examType.findUnique({
      where: {
        id,
        status: ExamTypeStatus.ACTIVE
      },
      select: {
        id: true,
        code: true,
        name: true,
      }
    })

    if (!examType) {
      throw new NotFoundException('Không tìm thấy loại kỳ thi.',);
    }
    return examType;
  }

  findAllForAdmin() {
    return this.prisma.examType.findMany({
      select: { id: true, code: true, name: true, status: true, created_at: true, updated_at: true },
      orderBy: { name: 'asc', }
    });
  }

  async findOneForAdmin(id: string) {
    const examType = await this.prisma.examType.findUnique({
      where: {
        id
      },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        created_at: true,
        updated_at: true,
      }
    })
    if (!examType) {
      throw new NotFoundException('Không tìm thấy loại kỳ thi.',);
    }
    return examType;
  }
}
