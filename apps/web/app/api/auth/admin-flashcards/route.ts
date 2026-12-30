import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
import { uploadSheet } from '../excel-upload';
const path = '/admin/flashcards';
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const action = params.get('action');
  if (action && action !== 'template' && action !== 'export')
    return json({}, 400);
  const search = new URLSearchParams(params);
  search.delete('action');
  return authenticated(
    req,
    (t) =>
      api(
        path + (action ? '/' + action + '?' + search.toString() : ''),
        undefined,
        t,
      ),
    true,
    !!action,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const q = req.nextUrl.searchParams;
  if (q.has('action')) {
    const id = q.get('id') ?? '',
      rev = q.get('revision') ?? '';
    if (!/^[a-f0-9-]{36}$/i.test(id) || !/^\d+$/.test(rev))
      return json({}, 400);
    return uploadSheet(req, path + '/' + id + '/' + rev + '/');
  }
  const body = await req.json().catch(() => null);
  if (!body) return json({}, 400);
  return authenticated(req, (t) => api(path, body, t, 'POST'), true);
}
