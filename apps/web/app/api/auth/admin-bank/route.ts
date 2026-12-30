import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const path = '/admin/question-bank';
export async function GET(req: NextRequest) {
  try {
    return await authenticated(
      req,
      (t) =>
        api(
          path +
            (req.nextUrl.searchParams.has('presets')
              ? '/presets'
              : req.nextUrl.search),
          undefined,
          t,
        ),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const { action, id, body } = (await req.json().catch(() => null)) ?? {};
  if (
    !body ||
    !['create', 'edit', 'draft', 'sample', 'presets'].includes(action) ||
    (action === 'edit' && (!Number.isSafeInteger(id) || id < 1))
  )
    return json({}, 400);
  const target =
    path +
    (action === 'presets'
      ? '/presets'
      : action === 'sample'
        ? '/tools/sample'
        : action === 'draft'
          ? '/draft'
          : action === 'edit'
            ? '/' + id
            : '');
  try {
    return await authenticated(
      req,
      (t) => api(target, body, t, action === 'edit' ? 'PATCH' : 'POST'),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
