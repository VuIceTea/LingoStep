import { describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { createRetrySession, readRetrySession } from './retry-session.js';

const session = {
  id: 'retry', source_attempt_id: 'attempt', client_request_id: 'request',
  question_ids: ['wrong', 'blank'], created_at: new Date('2026-01-01'),
};
function setup() {
  const tx = {
    attempt: { findUnique: vi.fn().mockResolvedValue({
      status: 'graded',
      attemptSections: [{ testSection: { questionGroups: [{ questions:
        ['right', 'wrong', 'blank', 'unknown'].map(id => ({ id })),
      }] } }],
    }) },
    attemptAnswer: { findMany: vi.fn().mockResolvedValue([
      { question_id: 'right', answer_date: { text: 'a' }, is_correct: true },
      { question_id: 'wrong', answer_date: { text: 'b' }, is_correct: false },
      { question_id: 'unknown', answer_date: { text: 'c' }, is_correct: null },
    ]) },
    retrySession: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(session),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    question: { findMany: vi.fn() },
    retryAnswer: { findMany: vi.fn().mockResolvedValue([]) },
  };
  return { tx, db: tx as unknown as Prisma.TransactionClient };
}
describe('retry sessions', () => {
  it('stores only incorrect and unanswered questions in order', async () => {
    const { tx, db } = setup();
    const result = await createRetrySession(db, 'user', 'attempt', 'request');
    expect(tx.attempt.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'attempt', user_id: 'user' },
    }));
    expect(tx.retrySession.create).toHaveBeenCalledWith({ data: {
      source_attempt_id: 'attempt', client_request_id: 'request', question_ids: ['wrong', 'blank'],
    } });
    expect(result.question_count).toBe(2);
  });
  it('rejects missing or ungraded attempts', async () => {
    const { tx, db } = setup();
    tx.attempt.findUnique.mockResolvedValueOnce(null);
    await expect(createRetrySession(db, 'user', 'attempt', 'request')).rejects.toThrow(NotFoundException);
    tx.attempt.findUnique.mockResolvedValueOnce({ status: 'submitted' });
    await expect(createRetrySession(db, 'user', 'attempt', 'request')).rejects.toThrow(ConflictException);
    expect(tx.retrySession.create).not.toHaveBeenCalled();
  });
  it('returns the existing session for a repeated request', async () => {
    const { tx, db } = setup();
    tx.retrySession.findUnique.mockResolvedValueOnce(session);
    expect((await createRetrySession(db, 'user', 'attempt', 'request')).id).toBe('retry');
    expect(tx.retrySession.create).not.toHaveBeenCalled();
  });
  it('rejects attempts without questions to retry', async () => {
    const { tx, db } = setup();
    tx.attemptAnswer.findMany.mockResolvedValueOnce(
      ['right', 'wrong', 'blank', 'unknown'].map(question_id => ({ question_id, answer_date: {}, is_correct: true })),
    );
    await expect(createRetrySession(db, 'user', 'attempt', 'request')).rejects.toThrow(ConflictException);
  });
  it('checks ownership when reading a session', async () => {
    const { tx, db } = setup();
    await expect(readRetrySession(db, 'user', 'attempt', 'retry')).rejects.toThrow(NotFoundException);
    expect(tx.retrySession.findFirst).toHaveBeenCalledWith({
      where: { id: 'retry', source_attempt_id: 'attempt', sourceAttempt: { user_id: 'user' } },
    });
  });
  it('returns only public question fields in stored order', async () => {
    const { tx, db } = setup();
    tx.retrySession.findFirst.mockResolvedValueOnce(session);
    tx.question.findMany.mockResolvedValueOnce([
      { id: 'blank', type: 'fill_blank', choice_config: null, questionGroup: {} },
      { id: 'wrong', type: 'choice', choice_config: { choices: ['A', 'B'], correctIndexes: [1] }, questionGroup: {} },
    ]);
    const result = await readRetrySession(db, 'user', 'attempt', 'retry');
    expect(result.questions.map(q => q.id)).toEqual(['wrong', 'blank']);
    expect(result.questions[0].choices).toEqual(['A', 'B']);
    expect(JSON.stringify(result)).not.toContain('correctIndexes');
  });
});
