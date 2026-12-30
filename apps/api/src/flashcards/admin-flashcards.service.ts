import { isReadyMedia, mediaSelect } from '../media/media-link.js';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  columns,
  normalized,
  word,
  type Mutation,
  type ExportFilter,
} from './dto/admin-flashcard.dto.js';
import { readRows } from '../tests/excel-workbook.service.js';
import type { Upload } from '../tests/dto/excel.dto.js';
const stale = () =>
  new ConflictException('Bộ thẻ đã thay đổi. Vui lòng tải lại.');
@Injectable()
export class AdminFlashcardsService {
  constructor(private db: PrismaService) {}
  list() {
    return this.db.deckTemplate.findMany({
      orderBy: { updated_at: 'desc' },
      include: { words: { orderBy: { normalized: 'asc' } } },
    });
  }
  async change(input: Mutation) {
    try {
      return await this.db.$transaction(async (tx) => {
        const media = async (id: string | null, kind: 'image' | 'audio') => {
          if (
            id &&
            !isReadyMedia(
              await tx.mediaAsset.findUnique({
                where: { id },
                select: mediaSelect,
              }),
              kind,
            )
          )
            throw new BadRequestException('Học liệu không hợp lệ.');
        };
        if (input.action === 'create') {
          if (input.deck.published)
            throw new BadRequestException('Hãy thêm từ trước khi xuất bản.');
          await media(input.deck.cover_id, 'image');
          return tx.deckTemplate.create({ data: input.deck });
        }
        const { deckId, revision } = input;
        const deck = await tx.deckTemplate.update({
          where: { id: deckId, revision },
          data: { revision: { increment: 1 } },
          include: { _count: { select: { words: true } } },
        });
        if (input.action === 'update') {
          if (input.deck.published && !deck._count.words)
            throw new BadRequestException('Không thể xuất bản bộ thẻ trống.');
          await media(input.deck.cover_id, 'image');
          return tx.deckTemplate.update({
            where: { id: deckId },
            data: input.deck,
          });
        }
        if (input.action === 'remove') {
          await tx.templateWord.delete({
            where: { id: input.id, deck_id: deckId },
          });
          if (deck._count.words === 1)
            await tx.deckTemplate.update({
              where: { id: deckId },
              data: { published: false },
            });
        } else {
          const data = {
            ...input.word,
            normalized: normalized(input.word.front),
          };
          await media(data.image_id, 'image');
          await media(data.audio_id, 'audio');
          if (input.id)
            await tx.templateWord.update({
              where: { id: input.id, deck_id: deckId },
              data,
            });
          else
            await tx.templateWord.create({
              data: { ...data, deck_id: deckId },
            });
        }
        return { id: deckId };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002')
          throw new ConflictException('Từ đã tồn tại trong bộ thẻ.');
        if (['P2025', 'P2003'].includes(e.code)) throw stale();
      }
      throw e;
    }
  }
  async excel(filter?: ExportFilter) {
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet('Flashcard');
    const multi = filter && !filter.id;
    sheet.addRow(multi ? [...columns, 'Bộ thẻ'] : columns);
    if (!filter)
      sheet.addRow([
        'improve',
        '/ɪmˈpruːv/',
        'Cải thiện',
        'Động từ',
        'Practice helps you improve.',
      ]);
    else {
      const contains = {
        contains: filter.search?.replace(/[\\%_]/g, (c) => '\\' + c),
        mode: 'insensitive' as const,
      };
      const decks = await this.db.deckTemplate.findMany({
        where: {
          id: filter.id,
          category: filter.category,
          published: filter.status ? filter.status === 'published' : undefined,
          ...(filter.search
            ? {
                OR: [
                  { name: contains },
                  {
                    words: {
                      some: { OR: [{ front: contains }, { back: contains }] },
                    },
                  },
                ],
              }
            : {}),
        },
        include: { words: { orderBy: { normalized: 'asc' } } },
      });
      for (const d of decks)
        for (const w of d.words)
          sheet.addRow([
            w.front,
            w.phonetic,
            w.back,
            w.part_of_speech,
            w.example,
            ...(multi ? [d.name] : []),
          ]);
    }
    sheet.columns.forEach((c) => (c.width = 32));
    sheet.getRow(1).eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF00836A' },
      };
    });
    return Buffer.from(await book.xlsx.writeBuffer());
  }
  async process(
    deck_id: string,
    revision: number,
    file: Upload,
    commit = false,
  ) {
    const rows = await readRows(file, 'Flashcard', columns, 'Bộ thẻ');
    for (const row of rows)
      row.errors = row.errors.map((x) =>
        x.replaceAll('câu hỏi', 'từ vựng').replaceAll('1.000 câu', '1.000 từ'),
      );
    return this.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { revision: number }[]
      >`SELECT revision FROM deck_templates WHERE id=${deck_id}::uuid FOR UPDATE`;
      if (!locked.length) throw new NotFoundException();
      if (locked[0].revision !== revision) throw stale();
      const seen = new Set(
        (
          await tx.templateWord.findMany({
            where: { deck_id },
            select: { normalized: true },
          })
        ).map((w) => w.normalized),
      );
      const data: Prisma.TemplateWordCreateManyInput[] = [];
      for (const row of rows) {
        if (row.errors.length) continue;
        const [front, phonetic, back, part_of_speech, example] = row.values;
        const parsed = word.safeParse({
          front,
          phonetic,
          back,
          part_of_speech,
          example,
          image_id: null,
          audio_id: null,
        });
        if (!parsed.success) {
          row.errors.push(
            'Thiếu hoặc quá dài: ' +
              parsed.error.issues
                .map(
                  (x) =>
                    (
                      ({
                        front: columns[0],
                        phonetic: columns[1],
                        back: columns[2],
                        part_of_speech: columns[3],
                        example: columns[4],
                      }) as Record<string, string>
                    )[String(x.path[0])],
                )
                .join(', '),
          );
          continue;
        }
        const key = normalized(front);
        if (seen.has(key)) row.errors.push('Trùng từ trong tệp hoặc bộ thẻ');
        seen.add(key);
        data.push({ ...parsed.data, normalized: key, deck_id });
      }
      if (commit && rows.every((r) => !r.errors.length) && data.length) {
        await tx.templateWord.createMany({ data });
        await tx.deckTemplate.update({
          where: { id: deck_id },
          data: { revision: { increment: 1 } },
        });
        return { created: data.length, rows: [] };
      }
      return { created: 0, rows };
    });
  }
}
