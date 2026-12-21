import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { parseBuffer } from 'music-metadata';

export const maxAudioBytes = 50 * 1024 * 1024;

export async function inspectAudio(body: Buffer, mime: string) {
  if (body.length > maxAudioBytes) throw new PayloadTooLargeException();
  const invalid = new BadRequestException(
    'Cần tệp MP3 hoặc WAV PCM hợp lệ có thời lượng.',
  );
  const wave = ['audio/wav', 'audio/x-wav', 'audio/wave'].includes(mime);
  if (wave) {
    if (
      body.length < 44 ||
      body.toString('latin1', 0, 4) !== 'RIFF' ||
      body.toString('latin1', 8, 12) !== 'WAVE' ||
      body.readUInt32LE(4) + 8 !== body.length
    )
      throw invalid;
  } else if (
    !['audio/mpeg', 'audio/mp3'].includes(mime) ||
    !(
      body.toString('latin1', 0, 3) === 'ID3' ||
      (body[0] === 255 && (body[1] & 0xe0) === 0xe0)
    )
  )
    throw invalid;

  const { format } = await parseBuffer(body, undefined, {
    duration: true,
    skipCovers: true,
  }).catch(() => {
    throw invalid;
  });
  const durationMs = Math.round((format.duration ?? 0) * 1000);
  if (
    !format.hasAudio ||
    format.hasVideo ||
    !Number.isSafeInteger(durationMs) ||
    durationMs < 1 ||
    durationMs > 2147483647
  )
    throw invalid;
  if (wave && format.container === 'WAVE' && format.codec === 'PCM')
    return { extension: 'wav', mimeType: 'audio/wav', durationMs };
  if (!wave && format.container === 'MPEG' && format.codec?.endsWith('Layer 3'))
    return { extension: 'mp3', mimeType: 'audio/mpeg', durationMs };
  throw invalid;
}
