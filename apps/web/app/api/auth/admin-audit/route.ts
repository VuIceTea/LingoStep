import type { NextRequest } from 'next/server';
import { authenticated, api } from '../session';
export function GET(req: NextRequest) {
  const params = new URLSearchParams(req.nextUrl.searchParams);
  const excel = params.get('excel') === '1';
  params.delete('excel');
  return authenticated(
    req,
    (t) =>
      api(
        '/admin/audit' + (excel ? '/excel' : '') + '?' + params,
        undefined,
        t,
      ),
    true,
    excel,
  );
}
