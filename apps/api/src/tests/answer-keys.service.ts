import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { createdQuestion } from './dto/create-question.dto.js';
import type { SetAnswerKeyDto } from './dto/set-answer-key.dto.js';
import { writeDraft } from './write-draft.js';

const answerKeyFields = {
  question_id: true,
  key_data: true,
  explanation_md: true,
} as const;
const missingKey = 'Không tìm thấy đáp án của câu hỏi trong nhóm này.';

function keyWhere(
  testId: string,
  versionId: string,
  sectionId: string,
  groupId: string,
  questionId: string,
) {
  return {
    question_id: questionId,
    question: {
      group_id: groupId,
      section_id: sectionId,
      test_version_id: versionId,
      questionGroup: { testSection: { testVersion: { test_id: testId } } },
    },
  };
}

@Injectable()
export class AnswerKeysService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionId: string,
  ) {
    const key = await this.prisma.answerKey.findUnique({
      where: keyWhere(testId, versionId, sectionId, groupId, questionId),
      select: answerKeyFields,
    });
    if (!key) throw new NotFoundException(missingKey);
    return key;
  }

  remove(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionId: string,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      'Đáp án vừa thay đổi. Vui lòng thử lại.',
      async (tx) => {
        // question_id is unique. A zero count distinguishes a missing key from a locked draft.
        const { count } = await tx.answerKey.deleteMany({
          where: keyWhere(testId, versionId, sectionId, groupId, questionId),
        });
        if (!count) throw new NotFoundException(missingKey);
      },
    );
  }

  set(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionId: string,
    dto: SetAnswerKeyDto,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      'Đáp án vừa thay đổi. Vui lòng thử lại.',
      async (tx) => {
        const question = await tx.question.findUnique({
          where: {
            id: questionId,
            group_id: groupId,
            section_id: sectionId,
            test_version_id: versionId,
          },
          select: { type: true, subtype: true, choice_config: true },
        });
        if (!question)
          throw new NotFoundException('Không tìm thấy câu hỏi trong nhóm này.');
        const data = {
          key_data: this.validateKey(question, dto.keyData),
          explanation_md: dto.explanationMd ?? null,
        };
        return tx.answerKey.upsert({
          where: { question_id: questionId },
          create: { question_id: questionId, ...data },
          update: data,
          select: answerKeyFields,
        });
      },
    );
  }

  private validateKey(
    question: { type: string; subtype: string; choice_config: unknown },
    key: SetAnswerKeyDto['keyData'],
  ) {
    if (question.type === 'fill_blank') {
      if (!('acceptedAnswers' in key))
        throw new BadRequestException(
          'Câu điền từ cần danh sách acceptedAnswers.',
        );
      return key;
    }
    if (question.type !== 'choice')
      throw new ConflictException(
        'Câu hỏi này không hỗ trợ đáp án chấm tự động.',
      );
    if (!('correctIndexes' in key))
      throw new BadRequestException(
        'Câu trắc nghiệm cần danh sách correctIndexes.',
      );
    const config = createdQuestion.shape.choice_config.safeParse(
      question.choice_config,
    );
    if (
      !config.success ||
      !config.data ||
      !['single', 'multiple'].includes(question.subtype)
    )
      throw new ConflictException('Cấu hình trắc nghiệm không hợp lệ.');
    const indexes = key.correctIndexes;
    const count = config.data.choices.length;
    if (indexes.some((i) => i >= count))
      throw new BadRequestException('Chỉ số đáp án vượt quá số lựa chọn.');
    if (question.subtype === 'single' && indexes.length !== 1)
      throw new BadRequestException('Câu chọn một đáp án cần đúng một chỉ số.');
    if (question.subtype === 'multiple' && indexes.length < 2)
      throw new BadRequestException(
        'Câu chọn nhiều đáp án cần ít nhất hai chỉ số.',
      );
    return { correctIndexes: [...indexes].sort((a, b) => a - b) };
  }
}
