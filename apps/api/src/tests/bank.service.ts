import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  PresetInput,
  BankInput,
  BankQuery,
  BankBuild,
} from './dto/bank.dto.js';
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
        timeout: 60000,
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
  presets(author_id: string) {
    return this.db.bankPreset.findMany({
      where: { author_id },
      select: { id: true, name: true, config: true },
      orderBy: { name: 'asc' },
    });
  }
  savePreset(author_id: string, { name, config }: PresetInput) {
    return this.db.bankPreset.upsert({
      where: { author_id_name: { author_id, name } },
      create: { author_id, name, config },
      update: { config },
      select: { id: true, name: true, config: true },
    });
  }
  build(
    {
      title,
      minutes,
      items,
      copies = 1,
      shuffleQuestions = false,
      shuffleAnswers = false,
    }: BankBuild,
    author: string,
  ) {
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
      const tests = [];
      const seen = new Set<string>();
      for (let i = 1; i <= copies; i++) {
        let variant = shuffleDraft(draft, shuffleQuestions, shuffleAnswers);
        if (copies > 1) {
          let tries = 0;
          while (seen.has(signature(variant)) && ++tries < 100)
            variant = shuffleDraft(draft, shuffleQuestions, shuffleAnswers);
          const key = signature(variant);
          if (seen.has(key))
            throw new BadRequestException(
              'Không đủ cách đảo khác nhau. Giảm số mã hoặc tăng số câu.',
            );
          seen.add(key);
        }
        const label =
          copies === 1 ? title : title + ' · Mã ' + String(i).padStart(3, '0');
        const test = await tx.test.create({
          data: {
            title: label,
            slug: stem + '-' + randomUUID().slice(0, 8),
            exam_type_id: rows[0].exam_type_id,
            owner_id: author,
          },
          select: { id: true },
        });
        await saveStructureTx(tx, test.id, variant);
        tests.push({ ...test, title: label });
      }
      return copies === 1 ? { id: tests[0].id } : { id: tests[0].id, tests };
    });
  }
}

function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
}
function signature(d: StructureDto) {
  return JSON.stringify(
    d.parts.map((p) =>
      p.groups.map((g) => g.qs.map((q) => [q.text, q.answers])),
    ),
  );
}
export function shuffleDraft(
  source: StructureDto,
  questions: boolean,
  answers: boolean,
) {
  const d = structuredClone(source);
  for (const p of d.parts) {
    if (questions) shuffle(p.groups);
    if (answers)
      for (const g of p.groups)
        for (const q of g.qs) {
          if (q.kind !== 'single' && q.kind !== 'multiple') continue;
          const order = q.answers.map((_, i) => i);
          shuffle(order);
          q.answers = order.map((i) => q.answers[i]);
          if (q.kind === 'single') q.correct = order.indexOf(q.correct);
          else
            q.correct = q.correct
              .map((i) => order.indexOf(i))
              .sort((a, b) => a - b);
        }
  }
  return d;
}
