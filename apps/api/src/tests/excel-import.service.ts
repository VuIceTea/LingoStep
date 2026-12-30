import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { saveStructureTx } from './structure.service.js';
import { createTestSchema } from './dto/create-test.dto.js';
import { createTestSectionSchema } from './dto/create-test-section.dto.js';
import { structureQuestionSchema } from './dto/structure.dto.js';
import {
  type Draft,
  type Row,
  type Upload,
  maxTests,
} from './dto/excel.dto.js';
import { readRows, template } from './excel-workbook.service.js';

export function prepare(
  rows: Row[],
  categories: Map<string, string>,
  existing: Set<string>,
) {
  const drafts = new Map<string, Draft>();
  for (const { values: v, errors } of rows) {
    if (!v.length) continue;
    const code = v[0].toUpperCase(),
      title = v[1],
      slug = v[2].toLowerCase(),
      minutes = Number(v[3]),
      part = v[4],
      skill = v[5].toLowerCase(),
      name = v[6],
      kind = v[7].toLowerCase(),
      text = v[8],
      raw = v[15],
      points = Number(v[16]),
      why = v[17];
    const key = code + '/' + slug,
      examTypeId = categories.get(code);
    if (!examTypeId) errors.push('Kỳ thi: mã không tồn tại hoặc đã tạm ngưng.');
    if (!createTestSchema.shape.title.safeParse(title).success)
      errors.push('Tên đề: cần 1–200 ký tự.');
    if (!createTestSchema.shape.slug.safeParse(slug).success)
      errors.push(
        'Slug: dùng 3–200 ký tự chữ không dấu, số và dấu gạch ngang.',
      );
    if (existing.has(key)) errors.push('Slug đã tồn tại trong kỳ thi này.');
    if (!Number.isInteger(minutes) || minutes <= 0 || minutes * 60 > 2147483647)
      errors.push('Phút: cần số nguyên dương hợp lệ.');
    if (!createTestSectionSchema.shape.title.safeParse(part).success)
      errors.push('Part: cần 1–200 ký tự.');
    const sk = createTestSectionSchema.shape.skill.safeParse(skill);
    if (!sk.success) errors.push('Kỹ năng không hợp lệ.');
    if (!name) errors.push('Thiếu nhóm câu hỏi.');
    if (!text) errors.push('Thiếu nội dung câu hỏi.');
    if (
      !Number.isFinite(points) ||
      points <= 0 ||
      points > 999999.99 ||
      Math.abs(points * 100 - Math.round(points * 100)) > 1e-7
    )
      errors.push('Điểm: nhập số dương, tối đa 2 chữ số thập phân.');
    const choices = v.slice(9, 15);
    while (choices.length && !choices.at(-1)) choices.pop();
    const indexes = raw
      .toUpperCase()
      .split(',')
      .map((s) =>
        /^[A-F]$/.test(s.trim()) ? s.trim().charCodeAt(0) - 65 : -1,
      );
    if (kind === 'single' || kind === 'multiple') {
      if (
        choices.length < 2 ||
        choices.includes('') ||
        new Set(choices).size !== choices.length
      )
        errors.push('Cột A–F: cần 2–6 lựa chọn khác nhau, liên tiếp từ A.');
      if (
        indexes.some((i) => i < 0 || i >= choices.length) ||
        new Set(indexes).size !== indexes.length ||
        (kind === 'single' ? indexes.length !== 1 : indexes.length < 2)
      )
        errors.push(
          kind === 'single'
            ? 'Đáp án: chọn một chữ cái có lựa chọn tương ứng.'
            : 'Đáp án: chọn ít nhất hai chữ khác nhau, ví dụ A,C.',
        );
    } else if (kind === 'fill_blank' || kind === 'essay') {
      if (choices.length) errors.push('Để trống các cột A–F.');
      if (kind === 'essay' && (raw || why))
        errors.push('Tự luận: để trống đáp án và giải thích.');
      if (kind === 'fill_blank' && raw.split('|').some((x) => !x.trim()))
        errors.push(
          'Đáp án điền từ: cần ít nhất một giá trị, phân cách bằng |.',
        );
    } else errors.push('Dạng: single, multiple, fill_blank hoặc essay.');
    const q = structureQuestionSchema.safeParse({
      kind,
      text,
      image: null,
      points,
      why,
      answers: kind === 'fill_blank' ? raw.split('|') : choices,
      correct:
        kind === 'single' ? indexes[0] : kind === 'multiple' ? indexes : null,
    });
    if (!q.success && !errors.length)
      errors.push('Kiểm tra điểm và đáp án trùng.');
    if (errors.length || !sk.success || !q.success) continue;
    let draft = drafts.get(key);
    if (!draft) {
      if (drafts.size >= maxTests) {
        errors.push('Tệp vượt quá 25 đề.');
        continue;
      }
      draft = {
        code,
        title,
        slug,
        structure: {
          seconds: minutes * 60,
          versionId: null,
          revision: null,
          parts: [],
        },
      };
      drafts.set(key, draft);
    }
    if (draft.title !== title || draft.structure.seconds !== minutes * 60)
      errors.push('Tên đề hoặc thời lượng không khớp các dòng cùng slug.');
    let section = draft.structure.parts.find((s) => s.name === part);
    if (!section) {
      section = { name: part, skill: sk.data, groups: [] };
      draft.structure.parts.push(section);
    }
    if (section.skill !== skill)
      errors.push('Kỹ năng không khớp các dòng cùng Part.');
    let group = section.groups.find((g) => g.name === name);
    if (!group) {
      group = { name, audio: null, qs: [] };
      section.groups.push(group);
    }
    group.qs.push(q.data);
  }
  return [...drafts.values()];
}
@Injectable()
export class ExcelImportService {
  constructor(private readonly db: PrismaService) {}
  async sample() {
    const cat = await this.db.examType.findFirst({
      where: { status: 'active' },
      orderBy: { code: 'asc' },
      select: { code: true },
    });
    return template(cat?.code ?? 'TOEIC');
  }
  async process(file: Upload, owner?: string) {
    const rows = await readRows(file);
    const codes = [
      ...new Set(rows.map((r) => r.values[0]?.toUpperCase()).filter(Boolean)),
    ];
    try {
      return await this.db.$transaction(
        async (tx) => {
          const cats = await tx.examType.findMany({
            where: { code: { in: codes }, status: 'active' },
            select: { id: true, code: true },
          });
          const categories = new Map(cats.map((c) => [c.code, c.id]));
          const tests = await tx.test.findMany({
            where: {
              exam_type_id: { in: cats.map((c) => c.id) },
              slug: {
                in: rows.flatMap((r) =>
                  r.values[2] ? [r.values[2].toLowerCase()] : [],
                ),
              },
            },
            select: { slug: true, exam_type: { select: { code: true } } },
          });
          const drafts = prepare(
            rows,
            categories,
            new Set(tests.map((t) => t.exam_type.code + '/' + t.slug)),
          );
          const created: string[] = [];
          if (owner && !rows.some((r) => r.errors.length)) {
            for (const draft of drafts) {
              const test = await tx.test.create({
                data: {
                  title: draft.title,
                  slug: draft.slug,
                  exam_type_id: categories.get(draft.code)!,
                  owner_id: owner,
                },
                select: { id: true },
              });
              await saveStructureTx(tx, test.id, draft.structure);
              created.push(test.id);
            }
          }
          return { rows, count: drafts.length, created };
        },
        { isolationLevel: 'Serializable', timeout: 30000 },
      );
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034', 'P2003'].includes(err.code)
      )
        throw new ConflictException('Dữ liệu vừa thay đổi. Kiểm tra lại tệp.');
      throw err;
    }
  }
}
