import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
const path = '/admin/enrollments';
export function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (id && !/^[a-f0-9-]{36}$/i.test(id)) return json({}, 400);
  return authenticated(
    req,
    (t) => api(id ? path + '/' + id : path, undefined, t),
    true,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(req, (t) => api(path, input, t, 'POST'), true);
}
