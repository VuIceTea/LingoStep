import { startLevelCheck } from './level.service.js';
import { unlockBadges } from './achievement.service.js';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { reviewAttempt } from '../test-attempts/review-attempt.js';
import { reviewFlashcard, flashcardReviews } from './review-flashcard.js';
import type { FlashcardReviewDto } from './dto/flashcard-review.dto.js';
import {
  createFlashcard,
  getFlashcard,
  listFlashcards,
  updateFlashcard,
  deleteFlashcard,
} from './manage-flashcards.js';
import type {
  CreateFlashcardDto,
  UpdateFlashcardDto,
  FlashcardListQuery,
} from './dto/manage-flashcards.dto.js';
import { flashcardStats } from './flashcard-stats.js';
import { cardFromQuestion } from './card-from-question.js';

@Injectable()
export class FlashcardsService {
  constructor(private readonly prisma: PrismaService) {}
  async history(userId: string) {
    const now = new Date();
    const day = 86_400_000;
    const vietnamOffset = 7 * 3_600_000;
    const today = Math.floor((now.getTime() + vietnamOffset) / day);
    const since = new Date((today - 29) * day - vietnamOffset);
    const window = { reviewed_at: { gte: since, lte: now } };
    const [reviews, cards, decks] = await this.prisma.$transaction(
      [
        this.prisma.flashCardReview.findMany({
          where: { ...window, flashcard: { user_id: userId } },
          orderBy: [{ reviewed_at: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            flashcard_id: true,
            reviewed_at: true,
            due_at: true,
            rating: true,
          },
        }),
        this.prisma.flashCard.findMany({
          where: { user_id: userId, reviews: { some: window } },
          select: {
            id: true,
            front: true,
            back: true,
            example: true,
            phonetic: true,
            deck_id: true,
          },
        }),
        this.prisma.flashcardDeck.findMany({
          where: { user_id: userId },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { now, reviews, cards, decks };
  }

  stats(userId: string, days: number) {
    return this.prisma.$transaction((tx) => flashcardStats(tx, userId, days), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  create(userId: string, dto: CreateFlashcardDto) {
    return createFlashcard(this.prisma, userId, dto);
  }
  get(userId: string, id: string) {
    return getFlashcard(this.prisma, userId, id);
  }
  list(userId: string, query: FlashcardListQuery) {
    return this.prisma.$transaction((tx) => listFlashcards(tx, userId, query), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  update(userId: string, id: string, dto: UpdateFlashcardDto) {
    return this.prisma.$transaction((tx) =>
      updateFlashcard(tx, userId, id, dto),
    );
  }
  delete(userId: string, id: string) {
    return deleteFlashcard(this.prisma, userId, id);
  }
  createFromAttempt(userId: string, attemptId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const review = await reviewAttempt(tx, userId, attemptId);
        const cards = review.sections.flatMap((s) =>
          s.groups.flatMap((g) =>
            g.questions.flatMap((q) => {
              if (q.answered && q.is_correct !== false) return [];
              const card = cardFromQuestion(q, g.prompt_md);
              return card
                ? [
                    {
                      user_id: userId,
                      source_question_id: q.id,
                      ...card,
                      due_at: new Date(),
                      interval_days: 0,
                    },
                  ]
                : [];
            }),
          ),
        );
        // Text cards cannot reproduce audio or images.
        const textQuestions = cards.length
          ? await tx.question.findMany({
              where: {
                id: { in: cards.map((c) => c.source_question_id) },
                image_id: null,
                questionGroup: { audio_id: null },
              },
              select: { id: true },
            })
          : [];
        const textIds = new Set(textQuestions.map((q) => q.id));
        const eligible = cards.filter((c) => textIds.has(c.source_question_id));
        const created = eligible.length
          ? await tx.flashCard.createMany({
              data: eligible,
              skipDuplicates: true,
            })
          : { count: 0 };
        return {
          created: created.count,
          eligible: eligible.length,
          already_exists: eligible.length - created.count,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }
  review(userId: string, id: string, dto: FlashcardReviewDto) {
    return this.prisma.$transaction(async (tx) => {
      const finish = await startLevelCheck(tx, userId);
      const review = await reviewFlashcard(tx, userId, id, dto);
      const unlocked = await unlockBadges(tx, userId, 'review');
      return { ...review, unlocked, ...await finish() };
    });
  }
  reviews(userId: string, id: string, limit: number) {
    return this.prisma.$transaction(
      (tx) => flashcardReviews(tx, userId, id, limit),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }
  due(userId: string, limit: number) {
    return this.prisma.flashCard.findMany({
      where: { user_id: userId, due_at: { lte: new Date() } },
      orderBy: [{ due_at: 'asc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        front: true,
        back: true,
        phonetic: true,
        part_of_speech: true,
        example: true,
        source_question_id: true,
        due_at: true,
        interval_days: true,
      },
    });
  }
}
