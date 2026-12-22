import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetryHistoryQuery } from './dto/retry-history.dto.js';

export async function retryHistory(tx: Prisma.TransactionClient, userId: string, sourceId: string, query: RetryHistoryQuery) {
  const attempt = await tx.attempt.findUnique({ where: { id: sourceId, user_id: userId }, select: { id: true } });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  const where = { source_attempt_id: sourceId };
  const [items, total] = await Promise.all([
    tx.retrySession.findMany({
      where, orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.limit, take: query.limit,
      select: { id: true, status: true, created_at: true, submitted_at: true, question_ids: true },
    }),
    tx.retrySession.count({ where }),
  ]);
  return { page: query.page, limit: query.limit, total,
    items: items.map(({ question_ids, ...item }) => ({ ...item, question_count: question_ids.length })) };
}
