import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { reviewRetryAnswer } from './retry-review.js';
import type { RetryReviewDto } from './dto/retry-review.dto.js';
import type { ReviewDto } from './dto/teacher-review.dto.js';
@Injectable()
export class TeacherReviewService {
  constructor(private readonly prisma: PrismaService) {}
  reviewRetry(reviewerId: string, retryId: string, questionId: string, dto: RetryReviewDto, admin: boolean) {
    return this.prisma.$transaction(tx => reviewRetryAnswer(tx, reviewerId, retryId, questionId, dto, admin), { timeout: 15000 });
  }
  async review(
    teacherId: string,
    id: string,
    sectionId: string,
    dto: ReviewDto,
    admin = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM attempts WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length)
        throw new NotFoundException('Không tìm thấy lượt thi.');
      const attempt = await tx.attempt.findFirst({
        where: {
          id,
          ...(!admin && { enrollment: { course: { assignments: { some: { teacher_id: teacherId,rights:{hasEvery:['course.read','grade']} } } } } }),
        },
        select: {
          status: true,
          attemptSections: {
            select: {
              section_id: true,
              grading_status: true,
              raw_points: true,
              testSection: {
                select: {
                  grading_mode: true,
                  questionGroups: {
                    select: { questions: { select: { max_points: true } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
      if (attempt.status !== 'pending_review')
        throw new ConflictException('Lượt thi không chờ chấm.');
      const section = attempt.attemptSections.find(
        (s) => s.section_id === sectionId,
      );
      if (!section) throw new NotFoundException('Không tìm thấy phần thi.');
      if (
        section.testSection.grading_mode !== 'manual' ||
        section.grading_status !== 'pending'
      )
        throw new ConflictException('Phần thi không chờ chấm thủ công.');
      const max =
        section.testSection.questionGroups
          .flatMap((g) => g.questions)
          .reduce((n, q) => n + Math.round(q.max_points.toNumber() * 100), 0) /
        100;
      if (dto.sectionScore > max)
        throw new BadRequestException('Điểm vượt điểm tối đa.');
      const last = await tx.teacherReview.findFirst({
        where: { attempt_id: id, section_id: sectionId },
        orderBy: { revision_no: 'desc' },
        select: { revision_no: true },
      });
      const review = await tx.teacherReview.create({
        data: {
          attempt_id: id,
          section_id: sectionId,
          reviewer_id: teacherId,
          revision_no: (last?.revision_no ?? 0) + 1,
          criterion_scores: dto.criterionScores,
          section_score: dto.sectionScore,
          feedback: dto.feedback,
        },
        select: { id: true, revision_no: true, created_at: true },
      });
      await tx.attemptSection.update({
        where: {
          attempt_id_section_id: { attempt_id: id, section_id: sectionId },
        },
        data: { raw_points: dto.sectionScore, grading_status: 'graded' },
      });
      const complete = attempt.attemptSections.every(
        (s) => s.section_id === sectionId || s.grading_status === 'graded',
      );
      const total =
        attempt.attemptSections.reduce(
          (n, s) =>
            n +
            Math.round(
              (s.section_id === sectionId
                ? dto.sectionScore
                : (s.raw_points?.toNumber() ?? 0)) * 100,
            ),
          0,
        ) / 100;
      await tx.attempt.update({
        where: { id },
        data: {
          status: complete ? 'graded' : 'pending_review',
          overall_score: complete ? total : null,
          graded_at: complete ? new Date() : null,
        },
      });
      return { ...review, status: complete ? 'graded' : 'pending_review' };
    });
  }
}
