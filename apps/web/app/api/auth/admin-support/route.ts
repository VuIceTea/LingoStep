import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const path = '/admin/support';
export function GET(req: NextRequest) {
  const view = req.nextUrl.searchParams.get('view');
  if (
    view === 'templates' ||
    (view && /^report\/(7|30)\/(json|xlsx)$/.test(view))
  )
    return authenticated(
      req,
      (t) => api(path + '/' + view, undefined, t),
      true,
      view.endsWith('xlsx'),
    );
  const file = req.nextUrl.searchParams.get('file');
  if (file && !/^[1-9]\d{0,9}$/.test(file)) return json({}, 400);
  const url = file
    ? path + '/files/' + file
    : req.nextUrl.searchParams.has('alerts')
      ? path + '/alerts'
      : path;
  return authenticated(req, (t) => api(url, undefined, t), true, !!file);
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const action = req.nextUrl.searchParams.get('action');
  if (action === 'live-ticket' || action === 'read')
    return authenticated(req, (t) => api(path + '/' + action, {}, t), true);
  if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
    if (Number(req.headers.get('content-length')) > 10600000)
      return json({}, 413);
    const form = await req.formData().catch(() => null);
    const file = form?.get('file'),
      payload = form?.get('payload');
    if (!(file instanceof File) || typeof payload !== 'string')
      return json({}, 400);
    if (file.size > 10485760) return json({}, 413);
    const data = new FormData();
    data.set('file', file, encodeURIComponent(file.name));
    data.set('payload', payload);
    return authenticated(
      req,
      (t) =>
        fetch(
          (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
            path +
            '/upload',
          {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + t },
            body: data,
            redirect: 'error',
            signal: AbortSignal.timeout(45000),
          },
        ),
      true,
    );
  }
  const input = await req.json().catch(() => null);
  if (!input) return json({}, 400);
  return authenticated(
    req,
    (t) =>
      api(
        action === 'templates' ? path + '/templates' : path,
        input,
        t,
        'POST',
      ),
    true,
  );
}
