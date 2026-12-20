import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuestionGroupDto } from './dto/create-question-group.dto.js';
import type { UpdateQuestionGroupDto } from './dto/update-question-group.dto.js';
import { writeDraft } from './write-draft.js';

const groupSummary = {
  id: true,
  test_version_id: true,
  section_id: true,
  position: true,
  audio_id: true,
  _count: { select: { questions: true } },
} satisfies Prisma.QuestionGroupSelect;

const groupDetail = {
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
      select: groupDetail,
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
    return this.writeSection(testId, versionId, sectionId, async (tx) => {
      await this.validateAudio(tx, dto.audioId);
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
    });
  }

  update(
    testId: string,
    versionId: string,
    sectionId: string,
    groupId: string,
    dto: UpdateQuestionGroupDto,
  ) {
    return this.writeSection(testId, versionId, sectionId, async (tx) => {
      await this.validateAudio(tx, dto.audioId);
      try {
        const { mediaAsset, ...fields } = await tx.questionGroup.update({
          where: {
            id: groupId,
            section_id: sectionId,
            test_version_id: versionId,
          },
          data: {
            prompt_md: dto.promptMd,
            audio_id: dto.audioId,
            transcript: dto.transcript,
          },
          select: groupDetail,
        });
        return { ...fields, audio: mediaAsset };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        )
          throw new NotFoundException(
            'Không tìm thấy nhóm câu hỏi trong phần thi này.',
          );
        throw error;
      }
    });
  }

  reorder(
    testId: string,
    versionId: string,
    sectionId: string,
    groupIds: string[],
  ) {
    return this.writeSection(testId, versionId, sectionId, async (tx) => {
      const where = { section_id: sectionId, test_version_id: versionId };
      const list = () =>
        tx.questionGroup.findMany({
          where,
          orderBy: { position: 'asc' },
          select: groupSummary,
        });
      const rows = await list();
      const positions = new Map(rows.map((row) => [row.id, row.position]));
      if (
        rows.length !== groupIds.length ||
        groupIds.some((id) => !positions.has(id))
      ) {
        throw new BadRequestException(
          'Danh sách phải chứa đầy đủ nhóm câu hỏi trong phần thi này.',
        );
      }
      const moves = groupIds
        .map((id, i) => ({ id, position: i + 1 }))
        .filter(({ id, position }) => positions.get(id) !== position);
      if (!moves.length) return rows;
      // Temporarily free occupied slots before swapping unique positions.
      await tx.questionGroup.updateMany({
        where: { ...where, id: { in: moves.map((move) => move.id) } },
        data: { position: { multiply: -1 } },
      });
      for (const { id, position } of moves) {
        await tx.questionGroup.update({
          where: { id, ...where },
          data: { position },
          select: { id: true },
        });
      }
      return list();
    });
  }

  private async validateAudio(
    tx: Prisma.TransactionClient,
    audioId: string | null | undefined,
  ) {
    if (audioId) {
      const audio = await tx.mediaAsset.findUnique({
        where: { id: audioId },
        select: { kind: true, mime_type: true, status: true },
      });
      if (!audio) throw new NotFoundException('Không tìm thấy tệp audio.');
      if (
        audio.kind !== 'audio' ||
        !audio.mime_type.toLowerCase().startsWith('audio/') ||
        audio.status !== 'ready'
      ) {
        throw new ConflictException('Tệp phải là audio ở trạng thái sẵn sàng.');
      }
    }
  }

  private writeSection<T>(
    testId: string,
    versionId: string,
    sectionId: string,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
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

        return write(tx);
      },
    );
  }
}
