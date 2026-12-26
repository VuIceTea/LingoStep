import { parseScoringConfig, convertScore } from '../grading/scoring-scale.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
export async function attemptResult(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      id: true,
      status: true,
      started_at: true,
      submitted_at: true,
      graded_at: true,
      overall_score: true,
      testVersion: {
        select: {
          scoring_config: true,
          title_snapshot: true,
          test_id: true,
          test: { select: { exam_type: { select: { code: true } } } },
        },
      },
      completion_reason: true,
      attemptSections: {
        select: {
          section_id: true,
          grading_status: true,
          raw_points: true,
          scaled_points: true,
          testSection: {
            select: {
              code: true,
              title: true,
              position: true,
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
  if (!['submitted', 'pending_review', 'graded'].includes(attempt.status))
    throw new ConflictException('Lượt thi chưa được nộp.');
  const config = parseScoringConfig(attempt.testVersion?.scoring_config ?? {});
  const sections = attempt.attemptSections
    .map((s) => ({
      section_id: s.section_id,
      title: s.testSection.title,
      position: s.testSection.position,
      grading_status: s.grading_status,
      raw_points: s.raw_points?.toNumber() ?? null,
      scaled_points:
        s.grading_status === 'graded' &&
        s.raw_points &&
        config?.sections[s.testSection.code]
          ? convertScore(
              s.raw_points.toNumber(),
              config.sections[s.testSection.code],
            )
          : (s.scaled_points?.toNumber() ?? null),
      max_points:
        s.testSection.questionGroups
          .flatMap((g) => g.questions)
          .reduce(
            (sum, q) => sum + Math.round(q.max_points.toNumber() * 100),
            0,
          ) / 100,
    }))
    .sort((a, b) => a.position - b.position);
  return {
    id: attempt.id,
    status: attempt.status,
    title: attempt.testVersion?.title_snapshot,
    test_id: attempt.testVersion?.test_id,
    exam_code: attempt.testVersion?.test?.exam_type.code,
    started_at: attempt.started_at,
    submitted_at: attempt.submitted_at,
    graded_at: attempt.graded_at,
    completion_reason: attempt.completion_reason,
    overall_score: attempt.overall_score?.toNumber() ?? null,
    scale: config?.scale ?? null,
    scaled_score:
      attempt.overall_score && config?.overall
        ? convertScore(attempt.overall_score.toNumber(), config.overall)
        : null,
    sections,
  };
}
