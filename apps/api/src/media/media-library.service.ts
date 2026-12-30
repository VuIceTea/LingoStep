import { isReadyMedia } from './media-link.js';
import type { ReuseInput } from './dto/media-library.dto.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaStorageService } from './media-storage.service.js';
import type { LibraryQuery } from './dto/media-library.dto.js';

const fields = {
  id: true,
  uploader_id: true,
  object_key: true,
  filename: true,
  kind: true,
  status: true,
  mime_type: true,
  size_bytes: true,
  duration_ms: true,
  created_at: true,
  updated_at: true,
} satisfies Prisma.MediaAssetSelect;
const usage = {
  select: {
    lessons: true,
    documents: true,
    questionGroups: true,
    questions: true,
    attemptAnswers: true,
    templateCovers: true,
    templateImages: true,
    templateAudio: true,
    deckCovers: true,
    cardImages: true,
    cardAudio: true,
  },
} as const;
function serialize(
  row: Prisma.MediaAssetGetPayload<{ select: typeof fields }>,
) {
  return { ...row, size_bytes: Number(row.size_bytes) };
}

@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
  ) {}
  async list({ search, kind, status, uploaderId, page, limit }: LibraryQuery) {
    const where: Prisma.MediaAssetWhereInput = {
      kind,
      status,
      uploader_id: uploaderId,
    };
    if (search) {
      const contains = search.replace(/[\\%_]/g, '\\$&');
      where.OR = [
        { filename: { contains, mode: 'insensitive' } },
        { object_key: { contains, mode: 'insensitive' } },
        { mime_type: { contains, mode: 'insensitive' } },
      ];
    }
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.mediaAsset.findMany({
          where,
          select: { ...fields, _count: usage },
          orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.mediaAsset.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const totalPages = Math.ceil(total / limit);
    return {
      data: rows.map(({ _count, ...row }) => ({
        ...serialize(row),
        usage: _count,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }
  async detail(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: { ...fields, _count: usage },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media.');
    const { _count, ...row } = asset;
    return { ...serialize(row), usage: _count };
  }
  async preview(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: { status: true, object_key: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy media.');
    if (asset.status !== 'ready' || !asset.object_key)
      throw new ConflictException('Media chưa sẵn sàng.');
    return this.storage.signReadUrl(asset.object_key);
  }

  async references(id: string) {
    const lesson = {
      id: true,
      title: true,
      course_id: true,
      course: { select: { title: true } },
    } as const;
    const row = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        lessons: { select: lesson },
        documents: { select: { lesson: { select: lesson } } },
      },
    });
    if (!row) throw new NotFoundException();
    return [...row.lessons, ...row.documents.map((d) => d.lesson)];
  }
  async download(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id, status: 'ready' },
      select: { object_key: true, filename: true },
    });
    if (!asset) throw new NotFoundException();
    return {
      name: asset.filename || asset.object_key.split('/').pop() || id,
      stream: await this.storage.readPrivate(asset.object_key),
    };
  }
  async reuse(input: ReuseInput) {
    return this.prisma
      .$transaction(
        async (tx) => {
          const lesson = await tx.lesson.findUnique({
            where: { id: input.lessonId, course_id: input.courseId },
            select: {
              id: true,
              media_id: true,
              documents: { select: { object_key: true } },
            },
          });
          if (!lesson) throw new NotFoundException();
          const rows = await tx.mediaAsset.findMany({
            where: {
              id: { in: input.ids },
              status: 'ready',
              attemptAnswers: { none: {} },
            },
            select: {
              id: true,
              kind: true,
              status: true,
              mime_type: true,
              filename: true,
              size_bytes: true,
              object_key: true,
            },
          });
          const main = rows.filter((r) => r.kind !== 'document');
          const docs = rows.filter(
            (r) =>
              r.kind === 'document' &&
              !lesson.documents.some((d) => d.object_key === r.object_key),
          );
          if (
            rows.length !== input.ids.length ||
            main.length > 1 ||
            main.some((r) => !isReadyMedia(r)) ||
            lesson.documents.length + docs.length > 20 ||
            lesson.media_id !== input.previous
          )
            throw new ConflictException();
          await tx.lesson.update({
            where: { id: lesson.id },
            data: { media_id: main[0]?.id, updated_at: new Date() },
          });
          if (docs.length)
            await tx.lessonDocument.createMany({
              data: docs.map((d) => ({
                lesson_id: lesson.id,
                name: d.filename || d.id,
                object_key: d.object_key,
                size: Number(d.size_bytes),
              })),
            });
          return { id: lesson.id };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch((e) => {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2003', 'P2034'].includes(e.code)
        )
          throw new ConflictException();
        throw e;
      });
  }
  async remove(id: string) {
    await this.prisma.$transaction(
      async (tx) => {
        // Block new FK references before counting. READ COMMITTED sees links committed while waiting.
        const locked = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM media_assets WHERE id = ${id}::uuid FOR UPDATE`;
        if (!locked.length)
          throw new NotFoundException('Không tìm thấy media.');
        const asset = await tx.mediaAsset.findUnique({
          where: { id },
          select: { object_key: true, _count: usage },
        });
        if (!asset) throw new NotFoundException('Không tìm thấy media.');
        if (Object.values(asset._count).some((count) => count > 0))
          throw new ConflictException('Media đang được sử dụng.');
        await tx.mediaAsset.delete({ where: { id } });
        try {
          await this.storage.deleteObject(asset.object_key);
        } catch {
          throw new ServiceUnavailableException(
            'Không thể xóa file trong kho media.',
          );
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }
}
