import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BankInput, BankQuery, BankBuild } from './dto/bank.dto.js';
import {
  structureQuestionSchema,
  type StructureDto,
} from './dto/structure.dto.js';
import { saveStructureTx } from './structure.service.js';
const include = { exam_type: { select: { code: true, status: true } } };
const labels = {
  listening: 'Nghe',
  reading: 'Đọc',
  writing: 'Viết',
  speaking: 'Nói',
  grammar: 'Ngữ pháp',
  vocabulary: 'Từ vựng',
};
const changed = () =>
  new ConflictException('Câu hỏi hoặc kỳ thi đã thay đổi. Hãy kiểm tra lại.');
@Injectable()
export class BankService {
  constructor(private readonly db: PrismaService) {}
  static where({ search, skill, examTypeId, difficulty, kind }: BankQuery) {
    const where: Prisma.BankQuestionWhereInput = {
      skill,
      exam_type_id: examTypeId,
      difficulty,
      kind,
    };
    if (search) {
      const number = Number(search.match(/^(?:CH-)?(\d+)$/i)?.[1]);
      where.OR = [
        {
          prompt: {
            contains: search.replace(/[\\%_]/g, (c) => '\\' + c),
            mode: 'insensitive',
          },
        },
      ];
      if (number > 0 && number <= 2147483647) where.OR.push({ id: number });
    }
    return where;
  }
  async list(input: BankQuery) {
    const { page } = input,
      where = BankService.where(input);
    const [data, total, stats] = await this.db.$transaction(
      [
        this.db.bankQuestion.findMany({
          where,
          orderBy: { id: 'desc' },
          include,
          skip: (page - 1) * 6,
          take: 6,
        }),
        this.db.bankQuestion.count({ where }),
        this.db.bankQuestion.groupBy({ by: ['difficulty'], _count: true }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      data,
      total,
      stats: Object.fromEntries(stats.map((x) => [x.difficulty, x._count])),
    };
  }
  private async transaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    try {
      return await this.db.$transaction(fn, {
        isolationLevel: 'Serializable',
        timeout: 15000,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2025', 'P2034', 'P2003', 'P2002'].includes(e.code)
      )
        throw changed();
      throw e;
    }
  }
  write(
    input: BankInput,
    author: string,
    edit?: { id: number; revision: number },
  ) {
    return this.transaction(async (tx) => {
      const { examTypeId, skill, difficulty, question } = input;
      if (
        !(await tx.examType.findUnique({
          where: { id: examTypeId, status: 'active' },
          select: { id: true },
        }))
      )
        throw changed();
      const data = {
        exam_type_id: examTypeId,
        skill,
        difficulty,
        kind: question.kind,
        prompt: question.text,
        content: question,
      };
      return edit
        ? tx.bankQuestion.update({
            where: edit,
            data: { ...data, revision: { increment: 1 } },
            include,
          })
        : tx.bankQuestion.create({
            data: { ...data, author_id: author },
            include,
          });
    });
  }
  build({ title, minutes, items }: BankBuild, author: string) {
    return this.transaction(async (tx) => {
      const rows = await tx.bankQuestion.findMany({
        where: {
          id: { in: items.map((x) => x.id) },
          exam_type: { status: 'active' },
        },
      });
      const byId = new Map(rows.map((x) => [x.id, x]));
      const draft: StructureDto = {
        versionId: null,
        revision: null,
        seconds: minutes * 60,
        parts: [],
      };
      for (const item of items) {
        const row = byId.get(item.id);
        if (!row || row.revision !== item.revision) throw changed();
        if (row.exam_type_id !== rows[0].exam_type_id)
          throw new BadRequestException('Chọn các câu cùng kỳ thi.');
        const skill = row.skill as keyof typeof labels;
        const q = structureQuestionSchema.parse(row.content);
        let part = draft.parts.at(-1);
        // Keep the selected order and isolate manually graded essays.
        if (
          !part ||
          part.skill !== skill ||
          part.manual !== (q.kind === 'essay')
        ) {
          part = {
            name: labels[skill],
            skill,
            manual: q.kind === 'essay',
            groups: [],
          };
          draft.parts.push(part);
        }
        part.groups.push({ name: '', audio: null, qs: [q] });
      }
      const stem =
        title
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replaceAll('đ', 'd')
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 160)
          .replace(/^-|-$/g, '') || 'de-thi';
      const test = await tx.test.create({
        data: {
          title,
          slug: stem + '-' + randomUUID().slice(0, 8),
          exam_type_id: rows[0].exam_type_id,
          owner_id: author,
        },
        select: { id: true },
      });
      await saveStructureTx(tx, test.id, draft);
      return test;
    });
  }
}
