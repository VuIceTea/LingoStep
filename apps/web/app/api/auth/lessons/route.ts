import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const base = process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const p = req.nextUrl.searchParams,
    course = p.get('course') || '',
    id = p.get('id') || '',
    doc = p.get('doc') || '',
    action = p.get('action');
  if (!uuid.test(course)) return json({}, 400);
  const path = '/courses/' + course + '/content';
  try {
    if (action === 'save' || action === 'video') {
      const video = action === 'video',
        type = req.headers.get('content-type') || '';
      if (!type.startsWith('multipart/form-data;')) return json({}, 400);
      if (
        Number(req.headers.get('content-length')) >
        (video ? 500 : 51) * 1048576 + 65536
      )
        return json({}, 413);
      return await authenticated(
        req,
        async (token) => {
          // Check the session before consuming the single-use upload stream.
          const check = await api('/admin/courses/' + course, undefined, token);
          if (!check.ok) return check;
          return fetch(base + (video ? '/admin/media/videos?course='+course : path), {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': type },
            body: req.body,
            duplex: 'half',
            redirect: 'error',
            signal: AbortSignal.timeout(900000),
          } as RequestInit);
        },
        true,
      );
    }
    if (action === 'list')
      return await authenticated(req, (t) => api(path, undefined, t), true);
    if (action === 'order') {
      const body = await req.json();
      return await authenticated(
        req,
        (t) =>
          api(
            '/admin/courses/' + course + '/lessons/reorder',
            body,
            t,
            'PATCH',
          ),
        true,
      );
    }
    if (!uuid.test(id)) return json({}, 400);
    if (action === 'download' && uuid.test(doc))
      return await authenticated(
        req,
        (t) => api(path + '/' + id + '/documents/' + doc, undefined, t),
        true,
        true,
      );
    if (action === 'preview')
      return await authenticated(
        req,
        (t) => api(path + '/' + id + '/preview', undefined, t),
        true,
      );
    if (action === 'remove')
      return await authenticated(
        req,
        (t) => api(path + '/' + id, undefined, t, 'DELETE'),
        true,
      );
    return json({}, 400);
  } catch {
    return json({}, 503);
  }
}
