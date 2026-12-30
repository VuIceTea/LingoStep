import { PayloadTooLargeException } from '@nestjs/common';
import { normalizeImage } from '../../media/media.service.js';
import { inspectAudio } from '../../media/audio.js';
import {
  fileLimit,
  parseUpload,
  documentBody,
  type DocumentUpload,
} from '../../media/dto/document.dto.js';
export { fileLimit };
export type ChatUpload = DocumentUpload;
export async function validateAttachment(file?: ChatUpload) {
  const parsed = parseUpload(file);
  const { buffer } = parsed,
    mimetype = file!.mimetype;
  if (['image/png', 'image/jpeg', 'image/webp'].includes(mimetype)) {
    const { body, extension } = await normalizeImage(file!);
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
  return documentBody(parsed);
}
