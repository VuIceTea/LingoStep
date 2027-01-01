import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export function GET(req: NextRequest) {
  return authenticated(req, (t) => api('/admin/contacts', undefined, t), true);
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const body = await req.json().catch(() => null);
  if (!body) return json({}, 400);
  if (req.nextUrl.searchParams.has('public')) {
    const r = await api('/contacts', body);
    return json({ ok: r.ok }, r.status);
  }
  return authenticated(req, (t) => api('/admin/contacts', body, t), true);
}
