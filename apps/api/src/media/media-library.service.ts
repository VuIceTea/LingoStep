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
    questionGroups: true,
    questions: true,
    attemptAnswers: true,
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
        { object_key: { contains, mode: 'insensitive' } },
        { mime_type: { contains, mode: 'insensitive' } },
      ];
    }
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.mediaAsset.findMany({
          where,
          select: fields,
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
      data: rows.map(serialize),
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
