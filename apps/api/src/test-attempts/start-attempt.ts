import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { StartAttemptDto } from './dto/start-attempt.dto.js';
export const attemptFields = {
  id: true,
  test_version_id: true,
  mode: true,
  status: true,
  started_at: true,
  deadline_at: true,
  revision: true,
} as const;
export async function startAttempt(
  tx: Prisma.TransactionClient,
  userId: string,
  dto: StartAttemptDto,
) {
  const previous = await tx.attempt.findUnique({
    where: {
      user_id_client_request_id: {
        user_id: userId,
        client_request_id: dto.clientRequestId,
      },
    },
    select: {
      ...attemptFields,
      enrollment_id: true,
      testVersion: { select: { test_id: true } },
      attemptSections: { select: { section_id: true } },
    },
  });
  if (previous) {
    if (
      previous.testVersion.test_id !== dto.testId ||
      previous.mode !== dto.mode ||
      (previous.enrollment_id ?? null) !== (dto.mode === 'full' ? (dto.enrollmentId ?? null) : null) ||
      (dto.mode === 'practice' &&
        (previous.attemptSections.length !== 1 ||
          previous.attemptSections[0].section_id !== dto.sectionId))
    )
      throw new ConflictException('Mã yêu cầu đã được dùng cho lượt thi khác.');
    return {
      id: previous.id,
      test_version_id: previous.test_version_id,
      mode: previous.mode,
      status: previous.status,
      started_at: previous.started_at,
      deadline_at: previous.deadline_at,
      revision: previous.revision,
    };
  }
  if (dto.mode === 'full' && dto.enrollmentId) {
    const enrollment = await tx.enrollment.findFirst({
      where: { id: dto.enrollmentId, user_id: userId, status: { in: ['active', 'completed'] },
        course: { final_test_id: dto.testId } },
      select: { id: true },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy đăng ký có bài thi cuối khóa này.');
  }
  const version = await tx.testVersion.findFirst({
    where: {
      test_id: dto.testId,
      status: 'published',
      published_at: { not: null },
      test: { archived_at: null, exam_type: { status: 'active' } },
    },
    select: {
      id: true,
      duration_seconds: true,
      testSections: {
        select: { id: true, suggested_seconds: true },
        orderBy: { position: 'asc' },
      },
    },
  });
  if (!version)
    throw new NotFoundException('Không tìm thấy đề thi đã xuất bản.');
  const sections =
    dto.mode === 'full'
      ? version.testSections
      : version.testSections.filter((s) => s.id === dto.sectionId);
  if (!sections.length) throw new NotFoundException('Không tìm thấy phần thi.');
  const seconds =
    dto.mode === 'full'
      ? version.duration_seconds
      : (sections[0].suggested_seconds ?? version.duration_seconds);
  if (seconds <= 0)
    throw new ConflictException('Thời lượng đề thi không hợp lệ.');
  const now = new Date();
  return tx.attempt.create({
    data: {
      user_id: userId,
      enrollment_id: dto.mode === 'full' ? (dto.enrollmentId ?? null) : null,
      test_version_id: version.id,
      client_request_id: dto.clientRequestId,
      mode: dto.mode,
      status: 'in_progress',
      started_at: now,
      deadline_at: new Date(now.getTime() + seconds * 1000),
      revision: 1,
      attemptSections: {
        create: sections.map((s) => ({
          section_id: s.id,
          test_version_id: version.id,
          grading_status: 'pending',
        })),
      },
    },
    select: attemptFields,
  });
}
