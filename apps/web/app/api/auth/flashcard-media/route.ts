import type { NextRequest } from 'next/server';
import { api, authenticated, json } from '../session';
export function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!/^[a-f0-9-]{36}$/i.test(id)) return json({}, 400);
  return authenticated(
    req,
    (t) => api('/flashcard-media/' + id, undefined, t),
    true,
    true,
  );
}
