import type { StructureDto } from './structure.dto.js';
export const headers = [
  'Kỳ thi',
  'Tên đề',
  'Slug',
  'Phút',
  'Part',
  'Kỹ năng',
  'Nhóm',
  'Dạng',
  'Câu hỏi',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'Đáp án',
  'Điểm',
  'Giải thích',
];
export type Upload = { originalname: string; buffer: Buffer };
export type Row = { line: number; values: string[]; errors: string[] };
export type Draft = {
  code: string;
  title: string;
  slug: string;
  structure: StructureDto;
};
export const maxSize = 2 * 1024 * 1024;
export const maxRows = 1000;
export const maxTests = 25;
