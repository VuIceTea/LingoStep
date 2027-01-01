import type { NextRequest } from 'next/server';
import { authenticated, api } from '../session';
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const suffix =
    '?' +
    new URLSearchParams({
      days: params.get('days') || '30',
      source: params.get('source') || 'real',
    });
  const path = '/admin/dashboard/';
  if (!params.has('live'))
    return authenticated(
      req,
      (t) => api(path + 'operations' + suffix, undefined, t),
      true,
    );
  return authenticated(
    req,
    (t) =>
      fetch(
        (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
          path +
          'live' +
          suffix,
        {
          headers: {
            Authorization: 'Bearer ' + t,
            Accept: 'text/event-stream',
          },
          signal: req.signal,
          cache: 'no-store',
          redirect: 'error',
        },
      ),
    true,
    true,
  );
}
