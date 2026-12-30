import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const base = '/admin/credentials';
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const code = params.get('code');
  if (code !== null && !/^[A-Za-z0-9_-]{32}$/.test(code)) return json({}, 400);
  const path = code
    ? '/lookup/' + code
    : params.has('eligible')
      ? '/eligible'
      : req.nextUrl.search;
  return authenticated(req, (t) => api(base + path, undefined, t), true);
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const { action, id, reason } = (await req.json().catch(() => null)) ?? {};
  if (
    !['issue', 'revoke'].includes(action) ||
    typeof id !== 'string' ||
    !/^[a-f0-9-]{36}$/i.test(id)
  )
    return json({}, 400);
  return authenticated(
    req,
    (t) =>
      api(
        base + '/' + id + '/' + action,
        action === 'issue' ? {} : { reason },
        t,
        'POST',
      ),
    true,
  );
}
