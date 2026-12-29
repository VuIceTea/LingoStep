import type { NextRequest } from 'next/server';
import { authenticated, json, origin } from '../session';
const base =
  (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
  '/me/messages/';
function target(req: NextRequest) {
  return req.nextUrl.searchParams.get('group') === '1'
    ? base.replace(/messages\/$/, 'groups/')
    : base;
}
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!/^[1-9]\d{0,18}$/.test(id)) return json({}, 400);
  return authenticated(
    req,
    (token) =>
      fetch(target(req) + 'files/' + id, {
        headers: { Authorization: 'Bearer ' + token },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(45000),
      }),
    true,
    true,
  );
}
export async function POST(req: NextRequest) {
  const reply = req.nextUrl.searchParams.get('reply');
  if (reply && !/^[1-9]\d{0,18}$/.test(reply)) return json({}, 400);
  const peer = req.nextUrl.searchParams.get('peer') || '';
  if (
    req.headers.get('origin') !== origin ||
    !req.headers.get('content-type')?.startsWith('multipart/form-data;')
  )
    return json({}, 403);
  if (!/^[a-f0-9-]{36}$/i.test(peer)) return json({}, 400);
  const size = Number(req.headers.get('content-length'));
  if (!size || size > 10 * 1024 * 1024 + 4096) return json({}, 413);
  const body = await req.arrayBuffer();
  return authenticated(
    req,
    (token) =>
      fetch(target(req) + peer + '/files' + (reply ? '?reply=' + reply : ''), {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': req.headers.get('content-type')!,
        },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(45000),
      }),
    true,
  );
}
