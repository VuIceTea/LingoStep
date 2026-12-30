import type { NextRequest } from 'next/server';
import { origin, authenticated, json, api } from '../session';
const uuid = /^[a-f0-9-]{36}$/i;
const base = '/admin/media';
const files = { images: 5, audio: 50, videos: 500, documents: 10 };
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!uuid.test(id)) return json({}, 400);
  try {
    return await authenticated(
      req,
      (t) => api(base + '/' + id + '/download', undefined, t),
      true,
      true,
    );
  } catch {
    return json({}, 503);
  }
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const params = req.nextUrl.searchParams,
    id = params.get('id') || '',
    action = params.get('action') || '';
  try {
    if (Object.hasOwn(files, action)) {
      const type = req.headers.get('content-type') || '';
      if (!type.startsWith('multipart/form-data;')) return json({}, 400);
      if (
        Number(req.headers.get('content-length')) >
        files[action as keyof typeof files] * 1048576 + 65536
      )
        return json({}, 413);
      return await authenticated(
        req,
        async (token) => {
          const check = await api(base + '?limit=1', undefined, token);
          if (!check.ok) return check;
          await check.body?.cancel();
          return fetch(
            (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
              base +
              '/' +
              action,
            {
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': type,
              },
              body: req.body,
              duplex: 'half',
              redirect: 'error',
              signal: AbortSignal.timeout(900000),
            } as RequestInit,
          );
        },
        true,
      );
    }
    if (action === 'list' && /^\d+$/.test(id))
      return await authenticated(
        req,
        (t) => api(base + '?limit=100&page=' + id, undefined, t),
        true,
      );
    if (action === 'reuse') {
      const body = await req.json();
      return await authenticated(
        req,
        (t) => api(base + '/reuse', body, t, 'POST'),
        true,
      );
    }
    if (!uuid.test(id)) return json({}, 400);
    if (action === 'remove')
      return await authenticated(
        req,
        (t) => api(base + '/' + id, undefined, t, 'DELETE'),
        true,
      );
    if (action === 'preview' || action === 'references')
      return await authenticated(
        req,
        (t) => api(base + '/' + id + '/' + action, undefined, t),
        true,
      );
    return json({}, 400);
  } catch {
    return json({}, 503);
  }
}
