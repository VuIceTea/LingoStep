import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { normalizeImage, type MediaFile } from '../../media/media.service.js';
import { inspectAudio } from '../../media/audio.js';
export type ChatUpload = MediaFile & { originalname: string };
export const fileLimit = 10 * 1024 * 1024;
export async function validateAttachment(file?: ChatUpload) {
  if (!file?.buffer.length) throw new BadRequestException('Thiếu tệp');
  const { buffer, mimetype } = file;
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
  if (['image/png', 'image/jpeg', 'image/webp'].includes(mimetype)) {
    const { body, extension } = await normalizeImage(file);
    if (body.length > fileLimit) throw new PayloadTooLargeException();
    return { body, name: 'Anh.' + extension, type: mimetype, duration: null };
  }
  if (
    [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
    ].includes(mimetype)
  ) {
    const a = await inspectAudio(buffer, mimetype);
    return {
      body: buffer,
      name: 'Audio.' + a.extension,
      type: a.mimeType,
      duration: a.durationMs,
    };
  }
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
