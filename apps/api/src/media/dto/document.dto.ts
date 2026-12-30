import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
export type DocumentUpload = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
};
export const fileLimit = 10 * 1024 * 1024;
export function parseUpload(file?: DocumentUpload) {
  if (!file?.buffer.length) throw new BadRequestException('Thiếu tệp');
  const { buffer } = file;
  if (buffer.length > fileLimit) throw new PayloadTooLargeException();
  let decoded = file.originalname;
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  const name = decoded
    .normalize('NFC')
    .replace(/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
  const ext = name.split('.').pop()?.toLowerCase();
  const invalid = new BadRequestException('Tệp không hợp lệ');
  if (!name || name.length > 180 || !name.includes('.')) throw invalid;

  return { buffer, name, ext, invalid };
}
export function documentBody(input: ReturnType<typeof parseUpload>) {
  const { buffer, name, ext, invalid } = input;
  if (
    ext === 'pdf' &&
    buffer.subarray(0, 5).toString() === '%PDF-' &&
    buffer.subarray(-1024).includes('%%EOF')
  )
    return { body: buffer, name, type: 'application/pdf', duration: null };
  if (ext === 'txt' && !buffer.includes(0)) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      throw invalid;
    }
    return { body: buffer, name, type: 'text/plain', duration: null };
  }
  const office = new Map([
    ['docx', 'word/document.xml'],
    ['xlsx', 'xl/workbook.xml'],
    ['pptx', 'ppt/presentation.xml'],
  ]);
  if (
    ext &&
    office.has(ext) &&
    buffer.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])) &&
    buffer.includes('[Content_Types].xml') &&
    buffer.includes(office.get(ext)!) &&
    !buffer.includes('vbaProject.bin')
  ) {
    return {
      body: buffer,
      name,
      type: 'application/octet-stream',
      duration: null,
    };
  }
  throw invalid;
}

export function validateDocument(file?: DocumentUpload) {
  const f = documentBody(parseUpload(file));
  if (f.type === 'text/plain')
    throw new BadRequestException('Tài liệu không hợp lệ.');
  return f;
}
