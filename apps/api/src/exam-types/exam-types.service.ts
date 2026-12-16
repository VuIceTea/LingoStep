import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateExamTypeDto } from './dto/create-exam-type.dto.js';
import type { UpdateExamTypeDto } from './dto/update-exam-type.dto.js';
import type { UpdateExamTypeStatusDto } from './dto/update-exam-type-status.dto.js';
import { QueryExamTypeDto } from './dto/query-exam-type.dto.js';
import { meta } from 'zod/v4/core';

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

  async findAllForAdmin(query: QueryExamTypeDto) {
    const { search, status, page, limit } = query;
    const skip = (page - 1) * limit;
    const where: Prisma.ExamTypeWhereInput = {};
    if (status) {
      where.status = status;
    }
    if (search) {
      const keyword = search.replace(/[\\%_]/g, '\\$&');
      where.OR = [
        {
          code: {
            contains: keyword,
            mode: 'insensitive'
          }
        },
        {
          name: {
            contains: keyword,
            mode: 'insensitive'
          }
        }
      ]
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.examType.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          created_at: true,
          updated_at: true
        },
        orderBy: [
          { name: 'asc' },
          { id: 'asc' }
        ]
      }),
      this.prisma.examType.count({ where }),
    ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, })

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      }
    }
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
