import ExcelJS from 'exceljs';
import {
  ConflictException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { bankInput, type BankQuery, type BankInput } from './dto/bank.dto.js';
import { structureQuestionSchema } from './dto/structure.dto.js';
import { maxRows, type Row, type Upload } from './dto/excel.dto.js';
import { readRows } from './excel-workbook.service.js';
import { BankService } from './bank.service.js';

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const columns = [
  'Kỳ thi',
  'Kỹ năng',
  'Độ khó',
  'Dạng',
  'Câu hỏi',
  'Đáp án',
  'Điểm',
  'Giải thích',
  ...letters,
];
const levels = ['easy', 'medium', 'hard'];
const types = ['single', 'multiple', 'fill_blank', 'essay'];
const skills = [
  'listening',
  'reading',
  'writing',
  'speaking',
  'grammar',
  'vocabulary',
];
type Entry = {
  exam_type: { code: string };
  skill: string;
  difficulty: string;
  content: unknown;
};
function encode(row: Entry) {
  const q = structureQuestionSchema.parse(row.content);
  const key =
    q.kind === 'single'
      ? letters[q.correct]
      : q.kind === 'multiple'
        ? q.correct.map((i) => letters[i]).join(',')
        : q.kind === 'fill_blank'
          ? q.answers.some((a) => a.includes('|') || a.startsWith('['))
            ? JSON.stringify(q.answers)
            : q.answers.join(' | ')
          : '';
  const values = [
    row.exam_type.code,
    row.skill,
    row.difficulty,
    q.kind,
    q.text,
    key,
    q.points,
    q.why,
    ...(q.kind === 'single' || q.kind === 'multiple' ? q.answers : []),
  ];
  if (values.some((x) => String(x).length > 32767))
    throw new PayloadTooLargeException();
  return values;
}
export async function workbook(rows: Entry[], codes: string[], sample = false) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('NganHang', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }],
  });
  sheet.addRow(columns);
  if (sample) {
    const code = codes[0] || 'TOEIC';
    sheet.addRows([
      [
        code,
        'grammar',
        'easy',
        'single',
        'She ___ to school every day.',
        'B',
        1,
        'Chủ ngữ số ít.',
        'go',
        'goes',
        'going',
        'gone',
      ],
      [
        code,
        'vocabulary',
        'medium',
        'multiple',
        'Choose two colors.',
        'A,C',
        1,
        '',
        'Red',
        'Table',
        'Blue',
      ],
      [
        code,
        'reading',
        'medium',
        'fill_blank',
        'The Statue of Liberty is in ___.',
        'New York | New York City',
        1,
        '',
      ],
      [
        code,
        'writing',
        'hard',
        'essay',
        'Describe a place you would like to visit.',
        '',
        5,
        '',
      ],
    ]);
  } else for (const r of rows) sheet.addRow(encode(r));
  sheet.columns.forEach((c, i) => {
    c.width = [18, 18, 15, 18, 48, 26, 10, 35][i] ?? 22;
  });
  sheet.eachRow((r) => {
    r.alignment = { wrapText: true, vertical: 'middle' };
    r.height = 42;
  });
  for (const [n, options] of [skills, levels, types].entries()) {
    for (let i = 2; i <= Math.max(sheet.rowCount, 5); i++)
      sheet.getCell(i, n + 2).dataValidation = {
        type: 'list',
        formulae: ['"' + options.join(',') + '"'],
        showErrorMessage: true,
        error: 'Hãy chọn trong danh sách.',
      };
  }
  const guide = book.addWorksheet('HuongDan');
  guide.columns = [{ width: 24 }, { width: 96 }];
  guide.addRows([
    ['LingoStep', 'Ngân hàng câu hỏi'],
    [
      'NganHang',
      'Giữ nguyên tiêu đề. Mỗi dòng một câu. Thay dữ liệu ví dụ trước khi nhập. Chỉ thêm câu mới, không cập nhật câu cũ.',
    ],
    ['Kỳ thi', 'Mã đang hoạt động: ' + codes.join(', ').slice(0, 30000)],
    ['Kỹ năng', skills.join(', ')],
    ['Độ khó', 'easy = Cơ bản, medium = Trung bình, hard = Nâng cao.'],
    [
      'single',
      'Nhập lựa chọn từ cột có tiêu đề A đến Z, liền nhau. Đáp án là một chữ cái.',
    ],
    ['multiple', 'Nhập ít nhất hai chữ cái khác nhau, ví dụ A,C.'],
    [
      'fill_blank',
      'Cách nhau bằng | hoặc dùng mảng JSON nếu đáp án chứa |. Để trống lựa chọn.',
    ],
    ['essay', 'Để trống đáp án, giải thích và lựa chọn. Chấm thủ công.'],
    [
      'Điểm',
      'Số dương, tối đa hai chữ số thập phân. Tệp nhập tối đa 2 MB và 1.000 câu.',
    ],
  ]);
  guide.eachRow((r) => {
    r.height = 42;
    r.alignment = { wrapText: true, vertical: 'middle' };
  });
  for (const s of [sheet, guide]) {
    const h = s.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF00856B' },
    };
    h.alignment = { vertical: 'middle', horizontal: 'center' };
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

function decode(row: Row, categories: Map<string, string>) {
  const { values: v, errors } = row;
  if (errors.length) return;
  const [code, skill, difficulty, kind, text, raw, points, why] = v;
  const examTypeId = categories.get(code.toUpperCase());
  if (!examTypeId) errors.push('Mã kỳ thi không tồn tại hoặc đã tạm ngưng.');
  if (!skills.includes(skill)) errors.push('Kỹ năng không hợp lệ.');
  if (!levels.includes(difficulty))
    errors.push('Độ khó phải là easy, medium hoặc hard.');
  if (!types.includes(kind)) errors.push('Sai dạng câu hỏi.');
  if (!text) errors.push('Thiếu nội dung câu hỏi.');
  let answers = v.slice(8);
  while (answers.length && !answers.at(-1)) answers.pop();
  const ids = raw
    .toUpperCase()
    .split(',')
    .map((t) => (t.trim().length === 1 ? letters.indexOf(t.trim()) : -1));
  if ((kind === 'essay' || kind === 'fill_blank') && answers.length)
    errors.push('Để trống lựa chọn A–Z.');
  if (kind === 'essay' && (raw || why))
    errors.push('Tự luận không có đáp án và giải thích.');
  if (kind === 'single' && ids.length !== 1)
    errors.push('Chỉ chọn một đáp án.');
  if (kind === 'fill_blank') {
    try {
      answers = raw.startsWith('[') ? JSON.parse(raw) : raw.split('|');
    } catch {
      errors.push('Đáp án điền từ sai định dạng.');
    }
  }
  if (errors.length) return;
  const result = bankInput.safeParse({
    examTypeId,
    skill,
    difficulty,
    question: {
      kind,
      text,
      answers,
      correct: kind === 'single' ? ids[0] : kind === 'multiple' ? ids : null,
      points: Number(points),
      image: null,
      why,
    },
  });
  if (!result.success) {
    errors.push('Kiểm tra điểm, lựa chọn trống hoặc trùng và đáp án đúng.');
    return;
  }
  return result.data;
}
function identity(exam: string, skill: string, content: unknown) {
  const q = structureQuestionSchema.parse(content);
  return JSON.stringify([
    exam,
    skill,
    q.kind,
    q.text,
    q.answers.filter(() => q.kind !== 'fill_blank'),
  ]);
}
@Injectable()
export class BankExcelService {
  constructor(private readonly db: PrismaService) {}
  async download(query?: BankQuery) {
    const categories = await this.db.examType.findMany({
      where: { status: 'active' },
      select: { code: true },
      orderBy: { code: 'asc' },
    });
    const rows = query
      ? await this.db.bankQuestion.findMany({
          where: BankService.where(query),
          take: maxRows + 1,
          orderBy: { id: 'desc' },
          select: {
            exam_type: { select: { code: true } },
            skill: true,
            difficulty: true,
            content: true,
          },
        })
      : [];
    if (rows.length > maxRows) throw new PayloadTooLargeException();
    return workbook(
      rows,
      categories.map((x) => x.code),
      !query,
    );
  }
  async process(file: Upload, author?: string) {
    const rows = await readRows(file, 'NganHang', columns);
    try {
      return await this.db.$transaction(
        async (tx) => {
          const cats = await tx.examType.findMany({
            where: { status: 'active' },
            select: { id: true, code: true },
          });
          const categories = new Map(cats.map((x) => [x.code, x.id]));
          const parsed = rows.map((r) => decode(r, categories));
          const prompts = parsed.flatMap((x) => (x ? [x.question.text] : []));
          const existing = prompts.length
            ? await tx.bankQuestion.findMany({
                where: { prompt: { in: prompts } },
                select: { exam_type_id: true, skill: true, content: true },
              })
            : [];
          const seen = new Set(
            existing.map((r) => identity(r.exam_type_id, r.skill, r.content)),
          );
          const valid: BankInput[] = [];
          parsed.forEach((x, i) => {
            if (!x) return;
            const key = identity(x.examTypeId, x.skill, x.question);
            if (seen.has(key)) {
              rows[i].errors.push('Trùng câu trong tệp hoặc ngân hàng.');
              return;
            }
            seen.add(key);
            valid.push(x);
          });
          let created = 0;
          if (author && valid.length && valid.length === rows.length) {
            const result = await tx.bankQuestion.createMany({
              data: valid.map((x) => ({
                author_id: author,
                exam_type_id: x.examTypeId,
                skill: x.skill,
                difficulty: x.difficulty,
                kind: x.question.kind,
                prompt: x.question.text,
                content: x.question,
              })),
            });
            created = result.count;
          }
          return { rows, created };
        },
        { isolationLevel: 'Serializable', timeout: 20000 },
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2034'
      )
        throw new ConflictException();
      throw e;
    }
  }
}
