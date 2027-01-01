import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
const path = '/admin/monitor';
export function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('events') === '1')
    return authenticated(
      req,
      (token) =>
        fetch(
          (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
            path +
            '/events',
          {
            headers: {
              Authorization: 'Bearer ' + token,
              Accept: 'text/event-stream',
            },
            signal: req.signal,
            cache: 'no-store',
            redirect: 'error',
          },
        ),
      true,
      true,
    );
  const range = req.nextUrl.searchParams.get('range') || '24';
  return authenticated(
    req,
    (t) => api(path + '?range=' + encodeURIComponent(range), undefined, t),
    true,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(
    req,
    (t) => api(path + (input.id ? '/ack' : '/check'), input, t),
    true,
  );
}
