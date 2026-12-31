import type { NextRequest } from 'next/server';
import { authenticated, api, json } from '../session';
export function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('course') || '';
  if (!/^[a-f0-9-]{36}$/i.test(id)) return json({}, 400);
  return authenticated(
    req,
    (t) => api('/admin/assignments/' + id + '/progress', undefined, t),
    true,
  );
}
