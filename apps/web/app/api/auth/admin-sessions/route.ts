import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
export function GET(req: NextRequest) {
  return authenticated(req, (t) => api('/admin/sessions', undefined, t), true);
}
const path = '/admin/sessions';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(req, (t) => api(path, input, t, 'POST'), true);
}
