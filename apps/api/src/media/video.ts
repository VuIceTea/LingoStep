import { openAsBlob } from 'node:fs';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { BlobSource, EncodedPacketSink, Input, MP4 } from 'mediabunny';

export const maxVideoBytes = 500 * 1024 * 1024;
export type VideoFile = { path: string; size: number; mimetype: string };

export async function inspectVideo(file: VideoFile) {
  if (file.size > maxVideoBytes) throw new PayloadTooLargeException();
  const invalid = new BadRequestException(
    'Cần video MP4 H.264 hợp lệ có thời lượng.',
  );
  if (!file.size || file.mimetype !== 'video/mp4') throw invalid;
  const blob = await openAsBlob(file.path);
  if (blob.size !== file.size) throw invalid;
  const input = new Input({
    source: new BlobSource(blob, { maxCacheSize: 4 * 1024 * 1024 }),
    formats: [MP4],
  });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || (await track.getCodec()) !== 'avc') throw invalid;
    const sink = new EncodedPacketSink(track);
    const info = await sink.getFirstPacket({ metadataOnly: true });
    if (!info || !info.byteLength || info.byteLength > 32 * 1024 * 1024)
      throw invalid;
    const first = await sink.getFirstPacket({ verifyKeyPackets: true });
    if (first?.type !== 'key') throw invalid;
    const durationMs = Math.round((await track.computeDuration()) * 1000);
    if (
      !Number.isSafeInteger(durationMs) ||
      durationMs < 1 ||
      durationMs > 2147483647
    )
      throw invalid;
    return durationMs;
  } catch {
    throw invalid;
  } finally {
    input.dispose();
  }
}
