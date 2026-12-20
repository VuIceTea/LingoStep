import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuestionGroupDto } from './dto/create-question-group.dto.js';
import { writeDraft } from './write-draft.js';

const groupSummary = {
  id: true,
  test_version_id: true,
  section_id: true,
  position: true,
  audio_id: true,
  _count: { select: { questions: true } },
} satisfies Prisma.QuestionGroupSelect;

@Injectable()
export class QuestionGroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForAdmin(testId: string, versionId: string, sectionId: string) {
    const section = await this.prisma.testSection.findUnique({
      where: {
        id: sectionId,
        test_version_id: versionId,
        testVersion: { test_id: testId },
      },
      select: {
        questionGroups: { orderBy: { position: 'asc' }, select: groupSummary },
      },
    });
    if (!section)
      throw new NotFoundException(
        'Không tìm thấy phần thi trong phiên bản của đề thi này.',
      );
    return section.questionGroups;
  }

  async findOneForAdmin(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
  ) {
    const group = await this.prisma.questionGroup.findUnique({
      where: {
        id: groupId,
        section_id: sectionId,
        test_version_id: versionId,
        testSection: { testVersion: { test_id: testId } },
      },
      select: {
        ...groupSummary,
        prompt_md: true,
        transcript: true,
        mediaAsset: {
          select: {
            id: true,
            mime_type: true,
            duration_ms: true,
            status: true,
          },
        },
      },
    });
    if (!group)
      throw new NotFoundException(
        'Không tìm thấy nhóm câu hỏi trong phần thi này.',
      );
    const { mediaAsset, ...fields } = group;
    return { ...fields, audio: mediaAsset };
  }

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
