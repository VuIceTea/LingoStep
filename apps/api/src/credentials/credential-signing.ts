import { createHash, createPrivateKey, createPublicKey, sign, verify, timingSafeEqual, type KeyObject } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';

const payloadSchema = z.strictObject({
  version: z.literal(1), credentialId: z.uuid(), publicCode: z.string().min(1),
  courseId: z.uuid(), courseTitle: z.string(), recipientName: z.string(),
  qualifyingAttemptId: z.uuid().nullable(), issuedAt: z.iso.datetime(),
});
export type CredentialPayload = z.infer<typeof payloadSchema>;
const envelopeSchema = z.strictObject({ keyId: z.string(), payload: z.string(), signature: z.string() });
export const hashContent = (bytes: Buffer) => createHash('sha256').update(bytes).digest();
function keyId(key: KeyObject) {
  return hashContent(key.export({ format: 'der', type: 'spki' })).toString('hex');
}
function privateKey() {
  const value = process.env.CREDENTIAL_SIGNING_PRIVATE_KEY;
  if (!value) return null;
  try {
    const key = createPrivateKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'pkcs8' });
    return key.asymmetricKeyType === 'ed25519' ? key : null;
  } catch { return null; }
}
export function signCredential(payload: CredentialPayload) {
  const key = privateKey();
  if (!key) throw new ServiceUnavailableException('Chưa cấu hình khóa ký chứng chỉ.');
  const publicKey = createPublicKey(key);
  const bytes = Buffer.from(JSON.stringify(payloadSchema.parse(payload)), 'utf8');
  const id = keyId(publicKey);
  const envelope = { keyId: id, payload: bytes.toString('base64url'), signature: sign(null, bytes, key).toString('base64url') };
  return { signed: Buffer.from(JSON.stringify(envelope)), hash: hashContent(bytes), keyId: id };
}
export function verifyCredential(signed: Uint8Array, expectedHash: Uint8Array, expectedKeyId: string) {
  try {
    const envelope = envelopeSchema.parse(JSON.parse(Buffer.from(signed).toString('utf8')));
    if (envelope.keyId !== expectedKeyId) return null;
    const keys: KeyObject[] = [];
    const current = privateKey();
    if (current) keys.push(createPublicKey(current));
    for (const encoded of (process.env.CREDENTIAL_TRUSTED_PUBLIC_KEYS ?? '').split(',').filter(Boolean)) {
      try {
        const key = createPublicKey({ key: Buffer.from(encoded.trim(), 'base64'), format: 'der', type: 'spki' });
        if (key.asymmetricKeyType === 'ed25519') keys.push(key);
      } catch { /* Ignore invalid historical keys. */ }
    }
    const key = keys.find(k => keyId(k) === expectedKeyId);
    if (!key) return null;
    const bytes = Buffer.from(envelope.payload, 'base64url');
    const hash = hashContent(bytes), expected = Buffer.from(expectedHash);
    if (hash.length !== expected.length || !timingSafeEqual(hash, expected) ||
      !verify(null, bytes, key, Buffer.from(envelope.signature, 'base64url'))) return null;
    const parsed = payloadSchema.safeParse(JSON.parse(bytes.toString('utf8')));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}
