import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateExamTypeDto } from './dto/create-exam-type.dto.js';
import type { UpdateExamTypeDto } from './dto/update-exam-type.dto.js';
import type { UpdateExamTypeStatusDto } from './dto/update-exam-type-status.dto.js';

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

  async update(id: string, dto: UpdateExamTypeDto) {
    try {
      return await this.prisma.examType.update({
        where: {
          id,
        },
        data: dto,
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          created_at: true,
          updated_at: true,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Mã kỳ thi đã tồn tại.');
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('Không tìm thấy loại kỳ thi.');
        }
      }
      throw error;
    }
  }

  async updateStatus(id: string, dto: UpdateExamTypeStatusDto) {
    try {
      return await this.prisma.examType.update({
        where: { id },
        data: { status: dto.status },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          created_at: true,
          updated_at: true,
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Không tìm thấy loại kỳ thi.',);
      }
      throw error;
    }
  }
}
