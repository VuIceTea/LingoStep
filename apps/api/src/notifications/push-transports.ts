import { sendNotification } from 'web-push';
import { z } from 'zod';
import { allowedPushEndpoint, vapidConfig } from './push-config.js';

export class PushFailure extends Error {
  constructor(public readonly kind: 'retry' | 'invalid' | 'permanent' | 'deferred', public readonly code: string) { super(code); }
}
const expoDestination = z.object({ token: z.string().regex(/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/) });
const webDestination = z.object({ endpoint: z.string(), keys: z.object({ p256dh: z.string(), auth: z.string() }) });
const ticket = z.object({ status: z.enum(['ok', 'error']), id: z.string().optional(),
  details: z.object({ error: z.string().optional() }).optional() });
const expoResponse = z.object({ data: z.unknown().optional(), errors: z.unknown().optional() });
function expoFailure(code?: string): never {
  if (code === 'DeviceNotRegistered') throw new PushFailure('invalid', code);
  if (code === 'MessageRateExceeded') throw new PushFailure('retry', code);
  throw new PushFailure('permanent', code || 'expo_error');
}
async function expoPost(path: string, body: unknown) {
  let response: Response;
  try {
    response = await fetch('https://exp.host/--/api/v2/push/' + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json',
        ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: 'Bearer ' + process.env.EXPO_ACCESS_TOKEN }) },
      body: JSON.stringify(body),
    });
  } catch { throw new PushFailure('retry', 'expo_network'); }
  if (!response.ok) throw new PushFailure(response.status === 429 || response.status >= 500 ? 'retry' : 'permanent', 'expo_http_' + response.status);
  let json: unknown;
  try { json = await response.json(); } catch { throw new PushFailure('retry', 'expo_invalid_response'); }
  const parsed = expoResponse.safeParse(json);
  if (!parsed.success || parsed.data.errors) throw new PushFailure('retry', 'expo_invalid_response');
  return parsed.data.data;
}
export async function sendPush(provider: string, destination: unknown, payload: { title: string; body: string; notificationId: string; type: string }) {
  const data = { notificationId: payload.notificationId, type: payload.type };
  if (provider === 'expo') {
    const dest = expoDestination.safeParse(destination);
    if (!dest.success) throw new PushFailure('invalid', 'invalid_destination');
    const raw = await expoPost('send', { to: dest.data.token, title: payload.title, body: payload.body, data });
    const t = ticket.safeParse(raw);
    if (!t.success) throw new PushFailure('retry', 'expo_invalid_ticket');
    if (t.data.status === 'error') expoFailure(t.data.details?.error);
    if (!t.data.id) throw new PushFailure('retry', 'expo_missing_receipt');
    return { receiptId: t.data.id };
  }
  if (provider !== 'web_push') throw new PushFailure('permanent', 'unknown_provider');
  const dest = webDestination.safeParse(destination);
  if (!dest.success || !allowedPushEndpoint(dest.data.endpoint)) throw new PushFailure('invalid', 'invalid_destination');
  const vapid = vapidConfig();
  if (!vapid) throw new PushFailure('deferred', 'vapid_not_configured');
  try {
    await sendNotification(dest.data, JSON.stringify({ title: payload.title, body: payload.body, data }), {
      vapidDetails: vapid, TTL: 3600, timeout: 15000,
    });
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) throw new PushFailure('invalid', 'web_expired');
    if (!status || status === 429 || status >= 500) throw new PushFailure('retry', 'web_network');
    throw new PushFailure('permanent', 'web_http_' + status);
  }
  return { receiptId: null };
}
export async function checkExpoReceipt(id: string) {
  const raw = await expoPost('getReceipts', { ids: [id] });
  const parsed = z.record(z.string(), ticket).safeParse(raw);
  if (!parsed.success) throw new PushFailure('retry', 'expo_invalid_receipt');
  const receipt = parsed.data[id];
  if (!receipt) throw new PushFailure('retry', 'expo_receipt_pending');
  if (receipt.status === 'error') expoFailure(receipt.details?.error);
}
