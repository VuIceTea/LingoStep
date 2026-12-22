import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { FlashcardsService } from './flashcards.service.js';

describe('flashcards', () => {
  it('creates only missing text cards for incorrect or unanswered questions', async () => {
    const tx = {
      attempt: { findUnique: vi.fn().mockResolvedValue({ status: 'graded', attemptSections: [{
        section_id: 's', testSection: { title: 'Reading', position: 1, questionGroups: [{
          id: 'g', position: 1, prompt_md: null, questions: ['right', 'wrong', 'blank', 'audio'].map(id => ({
            id, position: 1, type: 'fill_blank', subtype: '', prompt_md: id, choice_config: null,
            max_points: { toNumber: () => 1 }, answerKeys: [{ key_data: { acceptedAnswers: ['yes'] } }],
          })),
        }] },
      }] }) },
      attemptAnswer: { findMany: vi.fn().mockResolvedValue([
        { question_id: 'right', answer_date: {}, is_correct: true, awarded_points: { toNumber: () => 1 } },
        { question_id: 'wrong', answer_date: {}, is_correct: false, awarded_points: { toNumber: () => 0 } },
      ]) },
      question: { findMany: vi.fn().mockResolvedValue([{ id: 'wrong' }, { id: 'blank' }]) },
      flashCard: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const prisma = { $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaService;
    const out = await new FlashcardsService(prisma).createFromAttempt('u', 'a');
    expect(out).toEqual({ created: 1, eligible: 2, already_exists: 1 });
    expect(tx.flashCard.createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true, data: expect.arrayContaining([
        expect.objectContaining({ user_id: 'u', source_question_id: 'wrong' }),
        expect.objectContaining({ user_id: 'u', source_question_id: 'blank' }),
      ]),
    }));
  });
});
