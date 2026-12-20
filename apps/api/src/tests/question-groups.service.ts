import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuestionGroupDto } from './dto/create-question-group.dto.js';
import { writeDraft } from './write-draft.js';

@Injectable()
export class QuestionGroupsService {
  constructor(private readonly prisma: PrismaService) {}
  create(
    testId: string,
    versionId: string,
    sectionId: string,
    dto: CreateQuestionGroupDto,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      'Vị trí nhóm câu hỏi đã tồn tại trong phần thi này.',
      async (tx) => {
        const section = await tx.testSection.findUnique({
          where: { id: sectionId, test_version_id: versionId },
          select: { id: true },
        });
        if (!section)
          throw new NotFoundException(
            'Không tìm thấy phần thi trong phiên bản này.',
          );
        if (dto.audioId) {
          const audio = await tx.mediaAsset.findUnique({
            where: { id: dto.audioId },
            select: { kind: true, mime_type: true, status: true },
          });
          if (!audio) throw new NotFoundException('Không tìm thấy tệp audio.');
          if (
            audio.kind !== 'audio' ||
            !audio.mime_type.toLowerCase().startsWith('audio/') ||
            audio.status !== 'ready'
          ) {
            throw new ConflictException(
              'Tệp phải là audio ở trạng thái sẵn sàng.',
            );
          }
        }
        return tx.questionGroup.create({
          data: {
            test_version_id: versionId,
            section_id: sectionId,
            position: dto.position,
            prompt_md: dto.promptMd ?? null,
            audio_id: dto.audioId ?? null,
            transcript: dto.transcript ?? null,
          },
          select: {
            id: true,
            test_version_id: true,
            section_id: true,
            position: true,
            prompt_md: true,
            audio_id: true,
            transcript: true,
          },
        });
      },
    );
  }
}
