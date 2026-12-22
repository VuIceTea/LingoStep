import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { GradingService } from '../grading/grading.service.js';
import { saveRetryAnswer, submitRetry, retryResult } from './retry-progress.js';

function setup() {
  const session = { id: 'retry', status: 'in_progress', question_ids: ['a', 'b'], result: null, submitted_at: null };
  const question = {
    id: 'a', type: 'choice', subtype: 'single', choice_config: { choices: ['A', 'B'] },
    max_points: { toNumber: () => 10 }, answerKeys: [{ key_data: { correctIndexes: [1] } }],
    questionGroup: { testSection: { grading_mode: 'automatic' } },
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'retry' }]),
    retrySession: {
      findUnique: vi.fn().mockResolvedValue(session), update: vi.fn().mockResolvedValue({}),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    question: {
      findUnique: vi.fn().mockResolvedValue(question),
      findMany: vi.fn().mockResolvedValue([question, { ...question, id: 'b' }]),
    },
    retryAnswer: {
      upsert: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([{ question_id: 'a', answer: { type: 'choice', indexes: [1] } }]),
    },
  };
  return { tx, db: tx as unknown as Prisma.TransactionClient, session, question };
}
describe('retry progress', () => {
  it('hides sessions owned by others', async () => {
    const { tx, db } = setup(); tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(saveRetryAnswer(db, 'other', 'source', 'retry', 'a', { type: 'choice', indexes: [1] })).rejects.toThrow(NotFoundException);
    expect(tx.retryAnswer.upsert).not.toHaveBeenCalled();
  });
  it('saves only allowed questions with valid choices', async () => {
    const { tx, db } = setup();
    await expect(saveRetryAnswer(db, 'u', 's', 'r', 'other', { type: 'choice', indexes: [1] })).rejects.toThrow(NotFoundException);
    await expect(saveRetryAnswer(db, 'u', 's', 'r', 'a', { type: 'choice', indexes: [2] })).rejects.toThrow(BadRequestException);
    await saveRetryAnswer(db, 'u', 's', 'r', 'a', { type: 'choice', indexes: [1] });
    expect(tx.retryAnswer.upsert).toHaveBeenCalledOnce();
  });
  it('rejects edits after submission', async () => {
    const { db, session } = setup(); session.status = 'graded';
    await expect(saveRetryAnswer(db, 'u', 's', 'r', 'a', { type: 'choice', indexes: [1] })).rejects.toThrow(ConflictException);
  });
  it('grades answers and counts unanswered questions', async () => {
    const { tx, db } = setup();
    const result = await submitRetry(db, new GradingService(), 'u', 's', 'r');
    expect(result).toMatchObject({ status: 'graded', result: {
      total: 2, correct: 1, incorrect: 0, unanswered: 1, pending: 0, awarded_points: 10, percentage: 50,
    } });
    expect(tx.retrySession.update).toHaveBeenCalledOnce();
    expect(tx.retryAnswer.update).toHaveBeenCalledOnce();
  });
  it('marks manual answers pending', async () => {
    const { tx, db, question } = setup();
    tx.question.findMany.mockResolvedValueOnce([
      { ...question, questionGroup: { testSection: { grading_mode: 'manual' } } },
      { ...question, id: 'b' },
    ]);
    const result = await submitRetry(db, new GradingService(), 'u', 's', 'r');
    expect(result).toMatchObject({ status: 'pending_review', result: { pending: 1, percentage: null } });
  });
  it('returns the stored result on repeated submission', async () => {
    const { tx, db, session } = setup(); session.status = 'graded';
    tx.retrySession.findUnique.mockResolvedValueOnce({ ...session, result: { total: 2 } });
    expect(await submitRetry(db, new GradingService(), 'u', 's', 'r')).toMatchObject({ result: { total: 2 } });
    expect(tx.retrySession.update).not.toHaveBeenCalled();
  });
  it('rejects result requests before submission', async () => {
    const { tx, db, session } = setup(); tx.retrySession.findFirst.mockResolvedValueOnce(session);
    await expect(retryResult(db, 'u', 's', 'r')).rejects.toThrow(ConflictException);
  });
});
