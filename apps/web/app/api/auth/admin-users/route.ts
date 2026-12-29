import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const data = await req.json().catch(() => null);
  if (!data || typeof data !== 'object') return json({}, 400);
  const { method, id, body } = data;
  let path = '/admin/users';
  if (method === 'GET') path += '?' + req.nextUrl.searchParams.toString();
  else if (
    method === 'PATCH' &&
    typeof id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(id)
  )
    path += '/' + id;
  else if (method !== 'POST' || id) return json({}, 400);
  try {
    return await authenticated(
      req,
      (token) => api(path, method === 'GET' ? undefined : body, token, method),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
