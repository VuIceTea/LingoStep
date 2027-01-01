import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
const path = '/admin/monitor';
export function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('events') === '1')
    return authenticated(
      req,
      (token) =>
        fetch(
          (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
            path +
            '/events',
          {
            headers: {
              Authorization: 'Bearer ' + token,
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
  const view = req.nextUrl.searchParams.get('view');
  if(view==='security'){
const params=new URLSearchParams();
for(const k of ['days','date','page','q']){const value=req.nextUrl.searchParams.get(k);if(value)params.set(k,value)}
return authenticated(req,t=>api(path+'/security?'+params.toString(),undefined,t),true)
}
  if (view === 'preferences' || view === 'inbox')
    return authenticated(
      req,
      (t) => api(path + '/' + view, undefined, t),
      true,
    );
  const range = req.nextUrl.searchParams.get('range') || '24';
  return authenticated(
    req,
    (t) => api(path + '?range=' + encodeURIComponent(range), undefined, t),
    true,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  const action = req.nextUrl.searchParams.get('action');
  if (action === 'preferences' || action === 'read')
    return authenticated(req, (t) => api(path + '/' + action, input, t), true);
  return authenticated(
    req,
    (t) => api(path + (input.id ? '/ack' : '/check'), input, t),
    true,
  );
}
