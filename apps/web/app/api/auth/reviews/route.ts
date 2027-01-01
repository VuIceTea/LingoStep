import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('course');
  if (id === null)
    return authenticated(req, (t) => api('/admin/reviews', undefined, t), true);
  if (!/^[a-f0-9-]{36}$/i.test(id)) return json({}, 400);
  const res = await api('/course-reviews/' + id);
  return json(res.ok ? await res.json() : {}, res.status);
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const data = await req.json().catch(() => null);
  if (!data) return json({}, 400);
  const path = req.nextUrl.searchParams.has('student')
    ? '/course-reviews'
    : '/admin/reviews';
  return authenticated(req, (t) => api(path, data, t, 'POST'), true);
}
