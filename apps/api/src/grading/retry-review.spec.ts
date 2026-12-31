import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { reviewRetryAnswer } from './retry-review.js';

function setup() {
  const result = {
    total: 2, correct: 0, incorrect: 0, unanswered: 0, pending: 2,
    max_points: 20, awarded_points: null, percentage: null,
    questions: ['a', 'b'].map(question_id => ({
      question_id, state: 'pending', is_correct: null, awarded_points: null, max_points: 10,
    })),
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'r' }]),
    retrySession: { findFirst: vi.fn().mockResolvedValue({ status: 'pending_review', result }), update: vi.fn() },
    retryAnswer: { findUnique: vi.fn().mockResolvedValue({ question_id: 'a' }), update: vi.fn() },
    retryReview: { create: vi.fn().mockResolvedValue({ id: 'review', created_at: new Date() }) },
  };
  return { tx, db: tx as unknown as Prisma.TransactionClient, result };
}
describe('retry review', () => {
  it('limits teachers to their own tests', async () => {
    const { tx, db } = setup(); tx.retrySession.findFirst.mockResolvedValueOnce(null);
    await expect(reviewRetryAnswer(db, 'teacher', 'r', 'a', { awardedPoints: 5, feedback: 'Good' }, false)).rejects.toThrow(NotFoundException);
    expect(tx.retrySession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'r', sourceAttempt: { enrollment: { course: { assignments: { some: { teacher_id: 'teacher',rights:{hasEvery:['course.read','grade']} } } } } } },
    }));
    expect(tx.retryReview.create).not.toHaveBeenCalled();
  });
  it('records partial credit and leaves other answers pending', async () => {
    const { tx, db } = setup();
    const out = await reviewRetryAnswer(db, 'teacher', 'r', 'a', { awardedPoints: 5, feedback: 'Improve' }, false);
    expect(out).toMatchObject({ status: 'pending_review', result: { pending: 1, incorrect: 1, percentage: null } });
    expect(tx.retryReview.create).toHaveBeenCalledOnce();
    expect(tx.retryAnswer.update).toHaveBeenCalledWith(expect.objectContaining({ data: { awarded_points: 5, is_correct: false } }));
  });
  it('finishes the session after the last review', async () => {
    const { db, result } = setup();
    result.questions.pop(); result.total = 1; result.max_points = 10;
    const out = await reviewRetryAnswer(db, 'admin', 'r', 'a', { awardedPoints: 10, feedback: 'Good' }, true);
    expect(out).toMatchObject({ status: 'graded', result: { pending: 0, correct: 1, awarded_points: 10, percentage: 100 } });
  });
  it('rejects excessive points and repeated reviews', async () => {
    const { db, result } = setup();
    await expect(reviewRetryAnswer(db, 't', 'r', 'a', { awardedPoints: 11, feedback: 'x' }, true)).rejects.toThrow(BadRequestException);
    result.questions[0].state = 'correct';
    await expect(reviewRetryAnswer(db, 't', 'r', 'a', { awardedPoints: 10, feedback: 'x' }, true)).rejects.toThrow(ConflictException);
  });
});
