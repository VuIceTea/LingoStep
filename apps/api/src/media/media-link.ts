import type { Prisma } from '../generated/prisma/client.js';

export const mediaSelect = { kind: true, status: true, mime_type: true } as const;
type LinkedMedia = Prisma.MediaAssetGetPayload<{ select: typeof mediaSelect }>;

const allowed = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  audio: ['audio/mpeg', 'audio/wav'],
  video: ['video/mp4'],
};

export function isReadyMedia(
  media: LinkedMedia | null,
  expected?: keyof typeof allowed,
) {
  if (!media || media.status !== 'ready') return false;
  const { kind, mime_type } = media;
  if (expected && kind !== expected) return false;
  if (kind !== 'image' && kind !== 'audio' && kind !== 'video') return false;
  return allowed[kind].includes(mime_type.toLowerCase());
}
