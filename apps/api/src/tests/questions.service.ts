import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuestionDto } from './dto/create-question.dto.js';
import { writeDraft } from './write-draft.js';

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}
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
      'Vị trí câu hỏi đã tồn tại trong nhóm này.',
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
        if (dto.imageId) {
          const image = await tx.mediaAsset.findUnique({
            where: { id: dto.imageId },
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
          select: {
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
          },
        });
        return { ...question, max_points: question.max_points.toNumber() };
      },
    );
  }
}
