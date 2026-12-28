import { startLevelCheck } from './level.service.js';
import { unlockBadges } from './achievement.service.js';
import { recordActivity } from './goal-progress.js';
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PracticeAnswer } from './dto/practice.dto.js';

function normalize(value: string) {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[’‘]/g, "'")
    .toLowerCase();
}

@Injectable()
export class PracticeService {
  constructor(private readonly db: PrismaService) {}

  async save(userId: string, input: PracticeAnswer) {
    const { sessionId, position, mode, total, cardId, answer } = input;
    return this.db.$transaction(async (tx) => {
      const finish = await startLevelCheck(tx, userId);
      const session = await tx.practiceSession.upsert({
        where: { user_id_token: { user_id: userId, token: sessionId } },
        create: { user_id: userId, token: sessionId, mode, total },
        update: { token: sessionId },
        select: { id: true, mode: true, total: true },
      });
      if (session.mode !== mode || session.total !== total)
        throw new ConflictException('Phiên luyện tập không khớp.');
      const previous = await tx.practiceAnswer.findUnique({
        where: { session_id_position: { session_id: session.id, position } },
      });
      if (previous) {
        if (previous.card_id !== cardId || previous.answer !== answer)
          throw new ConflictException('Câu hỏi đã được trả lời.');
        return previous;
      }
      const count = await tx.practiceAnswer.count({
        where: { session_id: session.id },
      });
      if (position !== count + 1)
        throw new ConflictException('Sai thứ tự câu hỏi.');
      const card = await tx.flashCard.findFirst({
        where: { id: cardId, user_id: userId },
        select: { front: true, back: true },
      });
      if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
      const expected = mode === 'typing' ? card.front : card.back;
      const correct = normalize(answer) === normalize(expected);
      const now = new Date();
      await recordActivity(tx, userId, cardId, correct ? 'correct' : 'attempt', now);
      const result = await tx.practiceAnswer.create({
        data: {
          session_id: session.id,
          position,
          card_id: cardId,
          front: card.front,
          back: card.back,
          answer,
          correct,
          answered_at: now,
        },
      });
      const unlocked = await unlockBadges(tx, userId, 'practice');
      return { ...result, unlocked, ...await finish() };
    });
  }

  async history(userId: string, page: number) {
    const sessions = await this.db.practiceSession.findMany({
      where: { user_id: userId },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: 11,
      skip: (page - 1) * 10,
      select: {
        id: true,
        mode: true,
        total: true,
        created_at: true,
        answers: {
          orderBy: { position: 'asc' },
          select: {
            position: true,
            front: true,
            back: true,
            correct: true,
            answer: true,
          },
        },
      },
    });
    return { items: sessions.slice(0, 10), more: sessions.length > 10 };
  }

  accuracy(userId: string) {
    return this.db.$queryRaw<
      Array<{
        word: string;
        attempts: number;
        correct: number;
        accuracy: number;
      }>
    >`
 SELECT lower(trim(a.front)) AS word, count(*)::int AS attempts,
 count(*) FILTER (WHERE a.correct)::int AS correct,
 round(100 * avg(a.correct::int),1)::float8 AS accuracy
 FROM practice_answers a JOIN practice_sessions s ON s.id=a.session_id
 WHERE s.user_id=${userId}::uuid
 GROUP BY lower(trim(a.front)) ORDER BY accuracy, attempts DESC, word`;
  }
}
