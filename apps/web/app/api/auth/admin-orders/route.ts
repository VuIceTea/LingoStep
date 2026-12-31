import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
export function GET(req: NextRequest) {
  const params = new URLSearchParams(req.nextUrl.searchParams);
  const excel = params.get('excel') === '1';
  params.delete('excel');
  return authenticated(
    req,
    (t) =>
      api(
        '/admin/orders' + (excel ? '/excel' : '') + '?' + params,
        undefined,
        t,
      ),
    true,
    excel,
  );
}
const path = '/admin/orders';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(req, (t) => api(path, input, t, 'POST'), true);
}
