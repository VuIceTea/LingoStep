import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (id !== null && !uuid.test(id)) return json({}, 400);
  return authenticated(
    req,
    (t) =>
      api(
        '/admin/attempts' + (id ? '/' + id : req.nextUrl.search),
        undefined,
        t,
      ),
    true,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const { id, section, sectionScore, feedback } =
    (await req.json().catch(() => null)) ?? {};
  if (
    typeof id !== 'string' ||
    typeof section !== 'string' ||
    !uuid.test(id) ||
    !uuid.test(section)
  )
    return json({}, 400);
  return authenticated(
    req,
    (t) =>
      api(
        '/teacher/attempts/' + id + '/sections/' + section + '/review',
        { sectionScore, feedback },
        t,
      ),
    true,
  );
}
