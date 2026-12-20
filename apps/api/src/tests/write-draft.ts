import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export async function writeDraft<T>(
  prisma: PrismaService,
  testId: string,
  versionId: string,
  duplicateMessage: string,
  write: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  const key = { id: versionId, test_id: testId };
  try {
    return await prisma.$transaction(async (tx) => {
      // Lock the editable draft until all changes are committed.
      await tx.testVersion.update({
        where: { ...key, status: 'draft', test: { archived_at: null } },
        data: { updated_at: new Date() },
        select: { id: true },
      });
      return write(tx);
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
    if (error.code === 'P2002') throw new ConflictException(duplicateMessage);
    if (error.code === 'P2025') {
      const existing = await prisma.testVersion.findUnique({
        where: key,
        select: { id: true },
      });
      if (!existing)
        throw new NotFoundException(
          'Không tìm thấy phiên bản thuộc đề thi này.',
        );
      throw new ConflictException(
        'Chỉ có thể ghi thay đổi vào bản nháp của đề thi chưa lưu trữ.',
      );
    }
    if (error.code === 'P2034' || error.code === 'P2003')
      throw new ConflictException('Dữ liệu vừa thay đổi. Vui lòng thử lại.');
    throw error;
  }
}
