import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { retryHistory } from './retry-history.js';
describe('retry history', () => {
  it('requires ownership', async () => {
    const tx = { attempt: { findUnique: vi.fn().mockResolvedValue(null) } };
    await expect(retryHistory(tx as unknown as Prisma.TransactionClient, 'u', 's', { page: 1, limit: 20 })).rejects.toThrow(NotFoundException);
  });
  it('paginates sessions and returns question counts', async () => {
    const tx = {
      attempt: { findUnique: vi.fn().mockResolvedValue({ id: 's' }) },
      retrySession: { findMany: vi.fn().mockResolvedValue([{ id: 'r', question_ids: ['a', 'b'] }]), count: vi.fn().mockResolvedValue(3) },
    };
    const out = await retryHistory(tx as unknown as Prisma.TransactionClient, 'u', 's', { page: 2, limit: 2 });
    expect(out).toEqual({ page: 2, limit: 2, total: 3, items: [{ id: 'r', question_count: 2 }] });
    expect(tx.retrySession.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 2, take: 2 }));
  });
});
