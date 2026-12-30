import type { NextRequest } from 'next/server';
import { origin, api, authenticated, json } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const { id, action, versionId, body } =
    (await req.json().catch(() => null)) ?? {};
  const valid = (s: unknown) =>
    typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
  if (!valid(id) || (versionId != null && !valid(versionId)))
    return json({}, 400);
  const base = '/admin/tests/' + id;
  let path = base + '/structure',
    method = 'GET';
  if (action === 'load') {
    if (versionId) path += '?versionId=' + versionId;
  } else if (action === 'save' && body) method = 'PATCH';
  else if (action === 'publish' && versionId) {
    path = base + '/versions/' + versionId + '/publish';
    method = 'PATCH';
  } else return json({}, 400);
  try {
    return await authenticated(
      req,
      (t) => api(path, action === 'save' ? body : undefined, t, method),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
