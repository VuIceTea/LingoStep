import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input || typeof input !== 'object') return json({}, 400);
  const { action, id, body, page } = input;
  let path = '/admin/tests',
    method = 'GET';
  if (action === 'list' && Number.isSafeInteger(page) && page > 0)
    path += '?page=' + page + '&limit=100';
  else if (action === 'create') method = 'POST';
  else if (
    (action === 'edit' || action === 'archive' || action === 'restore') &&
    typeof id === 'string' &&
    /^[a-f0-9-]{36}$/i.test(id)
  ) {
    path += '/' + id + (action === 'edit' ? '' : '/' + action);
    method = 'PATCH';
  } else return json({}, 400);
  try {
    return await authenticated(
      req,
      (t) => api(path, method === 'GET' ? undefined : (body ?? {}), t, method),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
