import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestDto } from './dto/create-test.dto.js';

@Injectable()
export class TestsService {
  constructor(private readonly prisma: PrismaService) {}
  async create(dto: CreateTestDto, ownerId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const examType = await tx.examType.findUnique({
            where: { id: dto.examTypeId, status: ExamTypeStatus.ACTIVE },
            select: { id: true },
          });
          if (!examType)
            throw new NotFoundException(
              'Không tìm thấy loại kỳ thi đang hoạt động.',
            );
          return tx.test.create({
            data: {
              exam_type_id: examType.id,
              owner_id: ownerId,
              title: dto.title,
              slug: dto.slug,
            },
            select: {
              id: true,
              exam_type_id: true,
              owner_id: true,
              title: true,
              slug: true,
              archived_at: true,
              created_at: true,
              updated_at: true,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            'Slug đề thi đã tồn tại trong loại kỳ thi này.',
          );
        if (error.code === 'P2003' || error.code === 'P2034')
          throw new ConflictException(
            'Dữ liệu liên quan vừa thay đổi. Vui lòng thử lại.',
          );
      }
      throw error;
    }
  }
}
