import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export function GET(req: NextRequest) {
  return authenticated(req, (t) => api('/admin/emails', undefined, t), true);
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const body = await req.json().catch(() => null);
  if (!body) return json({}, 400);
  return authenticated(
    req,
    (t) => api(body.attempt ? '/admin/emails/retry' : '/admin/emails', body, t),
    true,
  );
}
