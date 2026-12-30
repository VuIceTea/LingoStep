import { starters } from './starter-decks.js';
import type { CreateFlashcardDto } from './dto/manage-flashcards.dto.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateDeckDto,
  UpdateDeckDto,
  DeckListQuery,
} from './dto/flashcard-deck.dto.js';

async function ownedDeck(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const deck = await tx.flashcardDeck.findFirst({
    where: { id, user_id: userId },
  });
  if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ.');
  return deck;
}
async function lockDeck(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM flashcard_decks
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
  if (!rows.length) throw new NotFoundException('Không tìm thấy bộ thẻ.');
}

@Injectable()
export class FlashcardDecksService {
  constructor(private readonly prisma: PrismaService) {}
  create(userId: string, dto: CreateDeckDto) {
    const { firstCard, ...fields } = dto;
    return this.prisma.$transaction(async (tx) => {
      const deck = await tx.flashcardDeck.create({
        data: { user_id: userId, ...fields },
      });
      if (firstCard)
        await tx.flashCard.create({
          data: {
            ...firstCard,
            user_id: userId,
            deck_id: deck.id,
            due_at: new Date(),
            interval_days: 0,
          },
        });
      return deck;
    });
  }
  async library(userId: string) {
    const [decks, cards, published] = await this.prisma.$transaction(
      [
        this.prisma.flashcardDeck.findMany({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            name: true,
            description: true,
            category: true,
            topic: true,
            saved: true,
            template: true,
            cover_id: true,
          },
        }),
        this.prisma.flashCard.findMany({
          where: { user_id: userId },
          orderBy: [{ due_at: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            deck_id: true,
            front: true,
            back: true,
            phonetic: true,
            part_of_speech: true,
            image_id: true,
            audio_id: true,
            example: true,
            interval_days: true,
            created_at: true,
            due_at: true,
            last_reviewed_at: true,
          },
        }),
        this.prisma.deckTemplate.findMany({
          where: { published: true },
          select: publishedFields,
          orderBy: { updated_at: 'desc' },
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const templates = [...published.map(asStarter), ...starters].filter(
      (t) => !decks.some((d) => d.template === t.template),
    );
    return { decks, cards, templates, now: new Date() };
  }
  add(userId: string, id: string, dto: CreateFlashcardDto) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeck(tx, userId, id);
      return tx.flashCard.create({
        data: {
          ...dto,
          user_id: userId,
          deck_id: id,
          due_at: new Date(),
          interval_days: 0,
        },
      });
    });
  }
  async starter(userId: string, slug: string) {
    const custom = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(slug)
      ? await this.prisma.deckTemplate.findFirst({
          where: { id: slug, published: true },
          select: publishedFields,
        })
      : null;
    const source = custom
      ? asStarter(custom)
      : starters.find((d) => d.template === slug);
    if (!source) throw new NotFoundException('Bộ thẻ không tồn tại.');
    const { cards, ...fields } = source;
    return this.prisma.$transaction(async (tx) => {
      const inserted = await tx.flashcardDeck.createMany({
        data: [{ ...fields, user_id: userId }],
        skipDuplicates: true,
      });
      const deck = await tx.flashcardDeck.findUniqueOrThrow({
        where: { user_id_template: { user_id: userId, template: slug } },
      });
      if (inserted.count)
        await tx.flashCard.createMany({
          data: cards.map((c) => ({
            ...c,
            deck_id: deck.id,
            user_id: userId,
            interval_days: 0,
            due_at: new Date(),
          })),
        });
      return deck;
    });
  }

  get(userId: string, id: string) {
    return ownedDeck(this.prisma, userId, id);
  }
  list(userId: string, query: DeckListQuery) {
    return this.prisma.$transaction(
      async (tx) => {
        const where = { user_id: userId };
        const [items, total] = await Promise.all([
          tx.flashcardDeck.findMany({
            where,
            orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            include: { _count: { select: { cards: true } } },
          }),
          tx.flashcardDeck.count({ where }),
        ]);
        return { ...query, total, items };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  update(userId: string, id: string, dto: UpdateDeckDto) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeck(tx, userId, id);
      return tx.flashcardDeck.update({
        where: { id },
        data: { ...dto, updated_at: new Date() },
      });
    });
  }
  delete(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockDeck(tx, userId, id);
      await tx.flashCard.updateMany({
        where: { deck_id: id, user_id: userId },
        data: { deck_id: null, updated_at: new Date() },
      });
      await tx.flashcardDeck.delete({ where: { id } });
    });
  }
  moveCard(userId: string, cardId: string, deckId: string | null) {
    return this.prisma.$transaction(async (tx) => {
      if (deckId) await lockDeck(tx, userId, deckId);
      const changed = await tx.flashCard.updateMany({
        where: { id: cardId, user_id: userId },
        data: { deck_id: deckId, updated_at: new Date() },
      });
      if (!changed.count) throw new NotFoundException('Không tìm thấy thẻ.');
      return { id: cardId, deck_id: deckId };
    });
  }
  cards(userId: string, id: string, query: DeckListQuery) {
    return this.prisma.$transaction(
      async (tx) => {
        await ownedDeck(tx, userId, id);
        const where = { user_id: userId, deck_id: id };
        const [items, total] = await Promise.all([
          tx.flashCard.findMany({
            where,
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            select: {
              id: true,
              front: true,
              back: true,
              phonetic: true,
              part_of_speech: true,
              image_id: true,
              audio_id: true,
              example: true,
              due_at: true,
              interval_days: true,
              source_question_id: true,
            },
          }),
          tx.flashCard.count({ where }),
        ]);
        return { ...query, total, items };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  due(userId: string, id: string, limit: number) {
    return this.prisma.$transaction(
      async (tx) => {
        await ownedDeck(tx, userId, id);
        return tx.flashCard.findMany({
          where: { user_id: userId, deck_id: id, due_at: { lte: new Date() } },
          orderBy: [{ due_at: 'asc' }, { id: 'asc' }],
          take: limit,
          select: {
            id: true,
            front: true,
            back: true,
            phonetic: true,
            part_of_speech: true,
            image_id: true,
            audio_id: true,
            example: true,
            due_at: true,
            interval_days: true,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  progress(userId: string, id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await ownedDeck(tx, userId, id);
        const where = { user_id: userId, deck_id: id };
        const [total, due, reviewed, reviews] = await Promise.all([
          tx.flashCard.count({ where }),
          tx.flashCard.count({
            where: { ...where, due_at: { lte: new Date() } },
          }),
          tx.flashCard.count({
            where: { ...where, last_reviewed_at: { not: null } },
          }),
          tx.flashCardReview.count({ where: { flashcard: where } }),
        ]);
        return {
          deck_id: id,
          total,
          due,
          reviewed_cards: reviewed,
          new_cards: total - reviewed,
          reviews,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

const publishedFields = {
  id: true,
  name: true,
  category: true,
  cover_id: true,
  words: {
    orderBy: { normalized: 'asc' },
    select: {
      front: true,
      back: true,
      phonetic: true,
      part_of_speech: true,
      example: true,
      image_id: true,
      audio_id: true,
    },
  },
} as const;
function asStarter(
  d: Prisma.DeckTemplateGetPayload<{ select: typeof publishedFields }>,
) {
  return {
    template: d.id,
    category: d.category,
    topic: 'Khác',
    name: d.name,
    cover_id: d.cover_id,
    cards: d.words,
  };
}
