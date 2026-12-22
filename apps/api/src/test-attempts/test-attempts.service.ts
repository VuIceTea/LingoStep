import { retryDashboard } from './retry-dashboard.js';
import type { RetryDashboardQuery } from './dto/retry-dashboard.dto.js';
import { retryTrend } from './retry-trend.js';
import { retryHistory } from './retry-history.js';
import type { RetryHistoryQuery } from './dto/retry-history.dto.js';
import { saveRetryAnswer, submitRetry, retryResult } from './retry-progress.js';
import { GradingService } from '../grading/grading.service.js';
import { createRetrySession, readRetrySession } from './retry-session.js';
import { reviewSummary } from './review-summary.js';
import type { ReviewQuery } from './dto/review-query.dto.js';
import { reviewAttempt } from './review-attempt.js';
import { attemptResult } from './attempt-result.js';
import { GradingRunner } from '../grading/grading-runner.service.js';
import { submitAttempt } from './submit-attempt.js';
import { attemptTime } from './attempt-time.js';
import { resumeAttempt } from './resume-attempt.js';
import { autosave } from './autosave.js';
import type { AutosaveDto } from './dto/autosave.dto.js';
import { saveAnswer } from './save-answer.js';
import type { AnswerDto } from './dto/answer.dto.js';
import { MediaStorageService } from '../media/media-storage.service.js';
import { findAttemptMedia } from './attempt-media.js';
import { readAttemptContent } from './attempt-content.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { startAttempt } from './start-attempt.js';
import type { StartAttemptDto } from './dto/start-attempt.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class TestAttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
    private readonly grading: GradingRunner,
    private readonly retryGrading: GradingService,
  ) {}
  retryDashboard(userId: string, query: RetryDashboardQuery) {
    return this.prisma.$transaction(tx => retryDashboard(tx, userId, query), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  retryTrend(userId: string, id: string, limit: number) {
    return this.prisma.$transaction(tx => retryTrend(tx, userId, id, limit), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  retryHistory(userId: string, id: string, query: RetryHistoryQuery) {
    return this.prisma.$transaction(tx => retryHistory(tx, userId, id, query), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  saveRetry(userId: string, id: string, retryId: string, questionId: string, dto: AnswerDto) {
    return this.prisma.$transaction(tx => saveRetryAnswer(tx, userId, id, retryId, questionId, dto));
  }
  submitRetry(userId: string, id: string, retryId: string) {
    return this.prisma.$transaction(tx => submitRetry(tx, this.retryGrading, userId, id, retryId), { timeout: 15000 });
  }
  retryResult(userId: string, id: string, retryId: string) {
    return retryResult(this.prisma, userId, id, retryId);
  }
  readRetry(userId: string, id: string, retryId: string) {
    return this.prisma.$transaction((tx) => readRetrySession(tx, userId, id, retryId), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  retry(userId: string, id: string, clientRequestId: string) {
    return this.prisma.$transaction(
      (tx) => createRetrySession(tx, userId, id, clientRequestId),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ).catch(async (error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
        return this.prisma.$transaction(
          (tx) => createRetrySession(tx, userId, id, clientRequestId),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      }
      throw error;
    });
  }
  reviewSummary(userId: string, id: string) {
    return this.prisma.$transaction((tx) => reviewSummary(tx, userId, id), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  review(userId: string, id: string, filter: ReviewQuery['filter'] = 'all') {
    return this.prisma.$transaction(
      (tx) => reviewAttempt(tx, userId, id, filter),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }
  result(userId: string, id: string) {
    return this.prisma.$transaction((tx) => attemptResult(tx, userId, id), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  async submit(userId: string, id: string, expiredOnly = false) {
    const result = await this.prisma.$transaction((tx) =>
      submitAttempt(tx, userId, id, expiredOnly),
    );
    if (result.status === 'submitted') await this.grading.tryGrade(id);
    return result;
  }
  time(userId: string, id: string) {
    return attemptTime(this.prisma, userId, id);
  }
  save(userId: string, id: string, questionId: string, dto: AnswerDto) {
    return this.prisma.$transaction((tx) =>
      saveAnswer(tx, userId, id, questionId, dto),
    );
  }
  autosave(userId: string, id: string, dto: AutosaveDto) {
    return this.prisma.$transaction((tx) => autosave(tx, userId, id, dto));
  }
  async mediaUrl(userId: string, id: string, mediaId: string) {
    const key = await this.prisma.$transaction(
      (tx) => findAttemptMedia(tx, userId, id, mediaId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return this.storage.signReadUrl(key);
  }

  async start(userId: string, dto: StartAttemptDto) {
    for (let retry = 0; ; retry++) {
      try {
        return await this.prisma.$transaction(
          (tx) => startAttempt(tx, userId, dto),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)
        ) {
          if (retry < 2) continue;
          throw new ConflictException(
            'Lượt thi vừa thay đổi. Vui lòng thử lại.',
          );
        }
        throw error;
      }
    }
  }

  resume(userId: string, id: string) {
    return this.prisma.$transaction((tx) => resumeAttempt(tx, userId, id), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }
  content(userId: string, id: string) {
    return this.prisma.$transaction(
      (tx) => readAttemptContent(tx, userId, id),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  async findOwned(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findUnique({
      where: { id: attemptId, user_id: userId },
      select: {
        id: true,
        test_version_id: true,
        mode: true,
        status: true,
        started_at: true,
        deadline_at: true,
        revision: true,
      },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
    return attempt;
  }
}
