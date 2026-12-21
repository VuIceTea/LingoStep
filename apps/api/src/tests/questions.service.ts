import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuestionDto } from './dto/create-question.dto.js';
import type { UpdateQuestionDto } from './dto/update-question.dto.js';
import { writeDraft } from './write-draft.js';

const questionFields = {
  id: true,
  test_version_id: true,
  section_id: true,
  group_id: true,
  position: true,
  type: true,
  subtype: true,
  prompt_md: true,
  image_id: true,
  choice_config: true,
  max_points: true,
} satisfies Prisma.QuestionSelect;
const adminFields = {
  ...questionFields,
  _count: { select: { answerKeys: true } },
} satisfies Prisma.QuestionSelect;

const detailFields = {
  ...adminFields,
  mediaAsset: { select: { id: true, mime_type: true, status: true } },
} satisfies Prisma.QuestionSelect;
const duplicatePosition = 'Vị trí câu hỏi đã tồn tại trong nhóm này.';

function formatQuestion({
  _count,
  max_points,
  ...fields
}: Prisma.QuestionGetPayload<{ select: typeof adminFields }>) {
  return {
    ...fields,
    max_points: max_points.toNumber(),
    has_answer_key: _count.answerKeys > 0,
  };
}

function groupWhere(
  testId: string,
  versionId: string,
  sectionId: string,
  groupId: string,
) {
  return {
    id: groupId,
    section_id: sectionId,
    test_version_id: versionId,
    testSection: { testVersion: { test_id: testId } },
  };
}

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForAdmin(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
  ) {
    return this.listQuestions(
      this.prisma,
      groupWhere(testId, versionId, sectionId, groupId),
    );
  }

  private async listQuestions(
    db: Pick<Prisma.TransactionClient, 'questionGroup'>,
    where: ReturnType<typeof groupWhere>,
  ) {
    const group = await db.questionGroup.findUnique({
      where,
      select: {
        questions: { orderBy: { position: 'asc' }, select: adminFields },
      },
    });
    if (!group)
      throw new NotFoundException(
        'Không tìm thấy nhóm câu hỏi trong phần thi này.',
      );
    return group.questions.map(formatQuestion);
  }

  async findOneForAdmin(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionId: string,
  ) {
    const question = await this.prisma.question.findUnique({
      where: {
        id: questionId,
        questionGroup: groupWhere(testId, versionId, sectionId, groupId),
      },
      select: detailFields,
    });
    if (!question)
      throw new NotFoundException('Không tìm thấy câu hỏi trong nhóm này.');
    const { mediaAsset, ...row } = question;
    return { ...formatQuestion(row), image: mediaAsset };
  }

  private async validateImage(
    tx: Prisma.TransactionClient,
    imageId: string | null | undefined,
  ) {
    if (imageId) {
      const image = await tx.mediaAsset.findUnique({
        where: { id: imageId },
        select: { kind: true, mime_type: true, status: true },
      });
      if (!image) throw new NotFoundException('Không tìm thấy hình ảnh.');
      if (
        image.kind !== 'image' ||
        !image.mime_type.toLowerCase().startsWith('image/') ||
        image.status !== 'ready'
      ) {
        throw new ConflictException(
          'Tệp phải là hình ảnh ở trạng thái sẵn sàng.',
        );
      }
    }
  }

  update(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionId: string,
    dto: UpdateQuestionDto,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      duplicatePosition,
      async (tx) => {
        const where = {
          id: questionId,
          questionGroup: groupWhere(testId, versionId, sectionId, groupId),
        };
        const current = await tx.question.findUnique({
          where,
          select: { type: true, _count: adminFields._count },
        });
        if (!current)
          throw new NotFoundException('Không tìm thấy câu hỏi trong nhóm này.');
        if (dto.choices) {
          if (current.type !== 'choice')
            throw new BadRequestException(
              'Chỉ câu trắc nghiệm được có lựa chọn.',
            );
          if (current._count.answerKeys > 0)
            throw new ConflictException(
              'Câu hỏi đã có đáp án. Hãy gỡ đáp án trước khi đổi lựa chọn.',
            );
        }
        await this.validateImage(tx, dto.imageId);
        const { mediaAsset, ...row } = await tx.question.update({
          where,
          data: {
            ...(dto.promptMd !== undefined && { prompt_md: dto.promptMd }),
            ...(dto.imageId !== undefined && { image_id: dto.imageId }),
            ...(dto.maxPoints !== undefined && { max_points: dto.maxPoints }),
            ...(dto.choices && { choice_config: { choices: dto.choices } }),
          },
          select: detailFields,
        });
        return { ...formatQuestion(row), image: mediaAsset };
      },
    );
  }

  reorder(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    questionIds: string[],
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      duplicatePosition,
      async (tx) => {
        const scope = groupWhere(testId, versionId, sectionId, groupId);
        const rows = await this.listQuestions(tx, scope);
        const positions = new Map(rows.map((row) => [row.id, row.position]));
        if (
          rows.length !== questionIds.length ||
          questionIds.some((id) => !positions.has(id))
        )
          throw new BadRequestException(
            'Danh sách phải chứa đầy đủ câu hỏi của nhóm này.',
          );
        const moves = questionIds
          .map((id, index) => ({ id, position: index + 1 }))
          .filter((move) => positions.get(move.id) !== move.position);
        if (!moves.length) return rows;
        const where = {
          group_id: groupId,
          section_id: sectionId,
          test_version_id: versionId,
        };
        // Temporarily free the positive slots to avoid collisions during swaps.
        await tx.question.updateMany({
          where: { ...where, id: { in: moves.map((move) => move.id) } },
          data: { position: { multiply: -1 } },
        });
        for (const { id, position } of moves) {
          await tx.question.update({
            where: { ...where, id },
            data: { position },
            select: { id: true },
          });
        }
        return this.listQuestions(tx, scope);
      },
    );
  }

  create(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    dto: CreateQuestionDto,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      duplicatePosition,
      async (tx) => {
        const group = await tx.questionGroup.findUnique({
          where: {
            id: groupId,
            section_id: sectionId,
            test_version_id: versionId,
          },
          select: { testSection: { select: { grading_mode: true } } },
        });
        if (!group)
          throw new NotFoundException(
            'Không tìm thấy nhóm câu hỏi trong phần thi này.',
          );
        if (
          dto.type === 'essay' &&
          group.testSection.grading_mode !== 'manual'
        ) {
          throw new ConflictException(
            'Câu tự luận cần phần thi chấm thủ công.',
          );
        }
        await this.validateImage(tx, dto.imageId);
        const question = await tx.question.create({
          data: {
            test_version_id: versionId,
            section_id: sectionId,
            group_id: groupId,
            position: dto.position,
            type: dto.type,
            subtype: dto.subtype ?? (dto.type === 'choice' ? 'single' : 'text'),
            prompt_md: dto.promptMd,
            image_id: dto.imageId ?? null,
            ...(dto.choices ? { choice_config: { choices: dto.choices } } : {}),
            max_points: dto.maxPoints,
          },
          select: questionFields,
        });
        return { ...question, max_points: question.max_points.toNumber() };
      },
    );
  }
}
