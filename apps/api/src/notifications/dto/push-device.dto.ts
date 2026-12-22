import { z } from 'zod';
import { allowedPushEndpoint } from '../push-config.js';
const endpoint = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash && (!url.port || url.port === '443');
  } catch { return false; }
}, 'Endpoint phải là HTTPS hợp lệ.');
const supportedEndpoint = endpoint.refine(allowedPushEndpoint, 'Dịch vụ Web Push chưa được hỗ trợ.');
const key = (bytes: number) => z.string().regex(/^[A-Za-z0-9_-]+$/).max(200).refine(value => {
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length === bytes && decoded.toString('base64url') === value && (bytes !== 65 || decoded[0] === 4);
});
const installationId = z.uuid();
export const registerPushDeviceSchema = z.discriminatedUnion('platform', [
  z.strictObject({ platform: z.enum(['ios', 'android']), installationId,
    token: z.string().max(300).regex(/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/) }),
  z.strictObject({ platform: z.literal('web'), installationId,
    subscription: z.strictObject({ endpoint: supportedEndpoint, keys: z.strictObject({ p256dh: key(65), auth: key(16) }) }) }),
]);
export type RegisterPushDeviceDto = z.infer<typeof registerPushDeviceSchema>;
