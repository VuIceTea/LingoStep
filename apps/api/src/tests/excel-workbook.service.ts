import ExcelJS from 'exceljs';
import { fromBufferPromise } from 'yauzl';
import {
  headers,
  maxRows,
  maxSize,
  type Row,
  type Upload,
} from './dto/excel.dto.js';
export async function template(code: string) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('DeThi', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }],
  });
  const guide = book.addWorksheet('HuongDan');
  const common = [
    code,
    'English Practice 01',
    'english-practice-01',
    45,
    'Reading',
    'reading',
    'Vocabulary',
  ];
  sheet.addRows([
    headers,
    [
      ...common,
      'single',
      'She ___ to work every day.',
      'go',
      'goes',
      'going',
      'gone',
      '',
      '',
      'B',
      1,
      'She đi với goes.',
    ],
    [
      ...common,
      'multiple',
      'Choose two colors.',
      'Red',
      'Pen',
      'Blue',
      'Book',
      '',
      '',
      'A,C',
      1,
      'Red và Blue là màu sắc.',
    ],
    [
      ...common,
      'fill_blank',
      'I live in ___.',
      '',
      '',
      '',
      '',
      '',
      '',
      'New York | NYC',
      1,
      'Chấp nhận hai cách viết.',
    ],
    [
      ...common.slice(0, 4),
      'Writing',
      'writing',
      'Task 1',
      'essay',
      'Describe your hometown in 100 words.',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      5,
      '',
    ],
  ]);
  sheet.columns.forEach((c, i) => {
    c.width = [
      16, 30, 28, 10, 22, 18, 24, 18, 48, 16, 16, 16, 16, 16, 16, 26, 10, 38,
    ][i];
  });
  sheet.autoFilter = 'A1:R5';
  for (let i = 2; i <= 5; i++) {
    sheet.getRow(i).height = 40;
    sheet.getRow(i).alignment = { vertical: 'middle', wrapText: true };
    for (const [key, values] of [
      ['H', 'single,multiple,fill_blank,essay'],
      ['F', 'listening,reading,writing,speaking,grammar,vocabulary'],
    ]) {
      sheet.getCell(key + i).dataValidation = {
        type: 'list',
        formulae: ['"' + values + '"'],
        showErrorMessage: true,
        error: 'Chọn một giá trị trong danh sách.',
      };
    }
  }
  guide.columns = [{ width: 26 }, { width: 100 }];
  guide.addRows([
    ['LingoStep', 'Cách nhập đề thi'],
    [
      'DeThi',
      'Chỉ nhập dữ liệu vào trang DeThi. Giữ nguyên hàng tiêu đề, thay các dòng ví dụ. Mỗi câu một dòng, không dùng công thức.',
    ],
    ['Giới hạn', 'Tối đa 2 MB, 1.000 câu và 25 đề. Chỉ tạo bản nháp mới.'],
    [
      'Kỳ thi',
      'Nhập mã danh mục đang hoạt động. Lặp lại thông tin đề ở từng dòng.',
    ],
    [
      'Slug',
      'Dùng chữ thường không dấu, số và dấu gạch ngang, dài 3–200 ký tự. Mỗi cặp kỳ thi và slug là một đề.',
    ],
    ['Phút', 'Thời lượng cả đề, số nguyên dương.'],
    [
      'Part và Nhóm',
      'Cùng tên Part và nhóm sẽ được gom theo thứ tự xuất hiện. Nội dung nhóm hiển thị cho học viên.',
    ],
    [
      'Kỹ năng',
      'listening, reading, writing, speaking, grammar hoặc vocabulary.',
    ],
    [
      'single',
      'Nhập 2–6 lựa chọn liên tiếp từ A. Đáp án là một chữ cái, ví dụ B.',
    ],
    [
      'multiple',
      'Ít nhất hai đáp án đúng khác nhau, cách nhau bằng dấu phẩy, ví dụ A,C.',
    ],
    [
      'fill_blank',
      'Để trống A–F. Nhập các đáp án được chấp nhận cách nhau bằng dấu |.',
    ],
    [
      'essay',
      'Để trống A–F, đáp án và giải thích. Toàn bộ Part có tự luận được chấm thủ công.',
    ],
    [
      'Điểm',
      'Số dương, tối đa 2 chữ số thập phân. Thêm ảnh và audio trong trình biên soạn sau khi nhập.',
    ],
  ]);
  guide.eachRow((r) => {
    r.height = 42;
    r.alignment = { wrapText: true, vertical: 'middle' };
  });
  for (const s of [sheet, guide]) {
    const h = s.getRow(1);
    h.height = 32;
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
async function checkArchive(buffer: Buffer) {
  const zip = await fromBufferPromise(buffer);
  try {
    if (zip.entryCount > 150) throw Error();
    let bytes = 0;
    for await (const entry of zip.eachEntry()) {
      bytes += entry.uncompressedSize;
      if (
        bytes > 12 * 1024 * 1024 ||
        entry.isEncrypted() ||
        /vbaProject|^xl\/media\//i.test(entry.fileName)
      )
        throw Error();
      if (entry.fileName.endsWith('/')) continue;
      const stream = await zip.openReadStreamPromise(entry);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(chunk as Buffer);
      if (entry.fileName.endsWith('.xml')) {
        const xml = Buffer.concat(chunks).toString('utf8');
        if (
          /<!DOCTYPE|<!ENTITY|<mergeCell\b/i.test(xml) ||
          (xml.match(/<row\b/g)?.length ?? 0) > maxRows + 1
        )
          throw Error();
      }
    }
  } finally {
    zip.close();
  }
}
export async function readRows(
  file?: Upload,
  sheetName = 'DeThi',
  columns = headers,
  optionalLastColumn?: string,
): Promise<Row[]> {
  const issue = (message: string) => [
    { line: 0, values: [], errors: [message] },
  ];
  if (
    !file?.buffer?.length ||
    file.buffer.length > maxSize ||
    !file.originalname.toLowerCase().endsWith('.xlsx')
  )
    return issue('Chọn tệp .xlsx tối đa 2 MB.');
  try {
    await checkArchive(file.buffer);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Uint8Array.from(file.buffer).buffer, {
      ignoreNodes: [
        'dataValidations',
        'conditionalFormatting',
        'hyperlinks',
        'drawing',
        'mergeCells',
      ],
    });
    const sheet = book.getWorksheet(sheetName);
    if (!sheet) return issue('Thiếu trang ' + sheetName + '. Hãy tải mẫu mới.');
    if (
      optionalLastColumn &&
      sheet.getRow(1).getCell(columns.length + 1).value === optionalLastColumn
    )
      columns = [...columns, optionalLastColumn];
    if (sheet.rowCount > maxRows + 1)
      return issue('Chỉ nhập tối đa 1.000 câu.');
    const rows: Row[] = [];
    sheet.eachRow((row, line) => {
      const errors: string[] = [],
        values = columns.map(() => '');
      row.eachCell((cell, col) => {
        if (cell.value === null) return;
        if (col > columns.length) {
          errors.push('Thừa cột ' + col);
          return;
        }
        if (
          typeof cell.value !== 'string' &&
          typeof cell.value !== 'number' &&
          cell.type !== ExcelJS.ValueType.RichText
        ) {
          errors.push(
            columns[col - 1] + ': chỉ nhận chữ hoặc số, không dùng công thức.',
          );
          return;
        }
        values[col - 1] = cell.text.trim();
      });
      if (errors.length || values.some(Boolean))
        rows.push({ line, values, errors });
    });
    const header = rows.shift();
    if (
      header?.line !== 1 ||
      header.errors.length ||
      columns.some((h, i) => h !== header.values[i])
    )
      return [
        {
          line: 1,
          values: [],
          errors: ['Tiêu đề cột sai. Hãy giữ nguyên dòng 1 của mẫu.'],
        },
      ];
    return rows.length
      ? rows
      : issue('Chưa có câu hỏi trong trang ' + sheetName + '.');
  } catch {
    return issue(
      'Không đọc được tệp. Dùng mẫu .xlsx, không gộp ô, nhúng ảnh hoặc đặt mật khẩu. Giới hạn 1.000 câu.',
    );
  }
}
