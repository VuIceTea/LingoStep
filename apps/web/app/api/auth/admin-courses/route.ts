import type { NextRequest } from 'next/server';
import { authenticated, api, json, origin } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  try {
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      if (Number(req.headers.get('content-length')) > 5300000)
        return json({}, 413);
      const file = (await req.formData()).get('file');
      if (!(file instanceof File)) return json({}, 400);
      if (file.size > 5242880) return json({}, 413);
      const form = new FormData();
      form.set('file', file);
      return authenticated(
        req,
        (token) =>
          fetch(
            (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
              '/admin/media/course-covers',
            {
              method: 'POST',
              headers: { Authorization: 'Bearer ' + token },
              body: form,
              redirect: 'error',
              signal: AbortSignal.timeout(45000),
            },
          ),
        true,
      );
    }
    const { action, id, body, page } = await req.json();
    let path = '/admin/courses',
      method = 'GET';
    if (action === 'list' && Number.isSafeInteger(page) && page > 0)
      path += '?limit=100&page=' + page;
    else if (action === 'types') path = '/exam-types';
    else if (action === 'create') method = 'POST';
    else if (
      (action === 'edit' || action === 'state') &&
      typeof id === 'string' &&
      /^[a-f0-9-]{36}$/i.test(id)
    ) {
      method = 'PATCH';
      path += '/' + id + (action === 'state' ? '/status' : '');
    } else return json({}, 400);
    return await authenticated(
      req,
      (t) => api(path, method === 'GET' ? undefined : body, t, method),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
