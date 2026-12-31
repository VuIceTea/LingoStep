import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
const path = '/admin/vouchers';
export function GET(req: NextRequest) {
  return authenticated(
    req,
    (t) =>
      api(
        path +
          (req.nextUrl.searchParams.has('promotions') ? '/promotions' : ''),
        undefined,
        t,
      ),
    true,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(req, (t) => api(path, input, t, 'POST'), true);
}
