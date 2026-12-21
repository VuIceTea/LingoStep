import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { createdQuestion } from './dto/create-question.dto.js';
import { answerKeyResponse } from './dto/set-answer-key.dto.js';
import type { PublishIssue } from './dto/publish-check.response.js';

const mediaSelect = { kind: true, status: true, mime_type: true } as const;
const questionSelect = {
  id: true,
  type: true,
  subtype: true,
  choice_config: true,
  image_id: true,
  mediaAsset: { select: mediaSelect },
  answerKeys: { select: { key_data: true } },
} satisfies Prisma.QuestionSelect;
type Question = Prisma.QuestionGetPayload<{ select: typeof questionSelect }>;

function ready(media: Question['mediaAsset'], kind: 'audio' | 'image') {
  return (
    media?.status === 'ready' &&
    media.kind === kind &&
    media.mime_type.toLowerCase().startsWith(kind + '/')
  );
}

function questionIssue(
  q: Question,
  mode: string,
): Pick<PublishIssue, 'code' | 'message'> | undefined {
  const config = createdQuestion.shape.choice_config.safeParse(q.choice_config);
  const choices = config.success ? config.data?.choices : undefined;
  const valid =
    q.type === 'choice'
      ? choices && ['single', 'multiple'].includes(q.subtype)
      : ['fill_blank', 'essay'].includes(q.type) &&
        q.subtype === 'text' &&
        q.choice_config === null;
  if (!valid)
    return {
      code: 'INVALID_QUESTION',
      message: 'Kiểm tra loại câu hỏi và các lựa chọn.',
    };
  if (mode !== 'auto') return;
  if (q.type === 'essay')
    return {
      code: 'INVALID_GRADING_MODE',
      message: 'Câu tự luận cần chấm thủ công.',
    };
  if (!q.answerKeys.length)
    return { code: 'MISSING_ANSWER_KEY', message: 'Chưa thiết lập đáp án.' };
  const parsed = answerKeyResponse.shape.key_data.safeParse(
    q.answerKeys[0].key_data,
  );
  if (parsed.success) {
    const key = parsed.data;
    if (q.type === 'fill_blank' && 'acceptedAnswers' in key) return;
    if (choices && 'correctIndexes' in key) {
      const indexes = key.correctIndexes;
      const validCount =
        q.subtype === 'single' ? indexes.length === 1 : indexes.length >= 2;
      if (validCount && indexes.every((i) => i < choices.length)) return;
    }
  }
  return {
    code: 'INVALID_ANSWER_KEY',
    message: 'Đáp án không hợp lệ với câu hỏi hiện tại.',
  };
}

export async function checkPublication(
  tx: Prisma.TransactionClient,
  testId: string,
  versionId: string,
) {
  const version = await tx.testVersion.findUnique({
    where: { id: versionId, test_id: testId },
    select: {
      status: true,
      test: {
        select: { archived_at: true, exam_type: { select: { status: true } } },
      },
      testSections: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          grading_mode: true,
          questionGroups: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              audio_id: true,
              mediaAsset: { select: mediaSelect },
              questions: {
                orderBy: { position: 'asc' },
                select: questionSelect,
              },
            },
          },
        },
      },
    },
  });
  if (!version)
    throw new NotFoundException('Không tìm thấy phiên bản thuộc đề thi này.');
  const issues: PublishIssue[] = [];
  if (version.status !== 'draft')
    issues.push({
      code: 'NOT_DRAFT',
      message: 'Chỉ có thể xuất bản bản nháp.',
    });
  if (version.test.archived_at)
    issues.push({ code: 'TEST_ARCHIVED', message: 'Đề thi đã lưu trữ.' });
  if (version.test.exam_type.status !== ExamTypeStatus.ACTIVE)
    issues.push({
      code: 'EXAM_TYPE_INACTIVE',
      message: 'Loại kỳ thi đã ngừng hoạt động.',
    });
  if (!version.testSections.length)
    issues.push({ code: 'NO_SECTIONS', message: 'Đề thi chưa có phần thi.' });
  for (const section of version.testSections) {
    const section_id = section.id;
    if (!['auto', 'manual'].includes(section.grading_mode))
      issues.push({
        section_id,
        code: 'INVALID_GRADING_MODE',
        message: 'Chế độ chấm điểm không hợp lệ.',
      });
    if (!section.questionGroups.length)
      issues.push({
        section_id,
        code: 'NO_GROUPS',
        message: 'Phần thi chưa có nhóm câu hỏi.',
      });
    for (const group of section.questionGroups) {
      const scope = { section_id, group_id: group.id };
      if (!group.questions.length)
        issues.push({
          ...scope,
          code: 'NO_QUESTIONS',
          message: 'Nhóm chưa có câu hỏi.',
        });
      if (group.audio_id && !ready(group.mediaAsset, 'audio'))
        issues.push({
          ...scope,
          code: 'INVALID_AUDIO',
          message: 'Tệp âm thanh không hợp lệ hoặc chưa sẵn sàng.',
        });
      for (const q of group.questions) {
        const location = { ...scope, question_id: q.id };
        if (q.image_id && !ready(q.mediaAsset, 'image'))
          issues.push({
            ...location,
            code: 'INVALID_IMAGE',
            message: 'Hình ảnh không hợp lệ hoặc chưa sẵn sàng.',
          });
        const issue = questionIssue(q, section.grading_mode);
        if (issue) issues.push({ ...location, ...issue });
      }
    }
  }
  return {
    test_id: testId,
    version_id: versionId,
    can_publish: issues.length === 0,
    issues,
  };
}
