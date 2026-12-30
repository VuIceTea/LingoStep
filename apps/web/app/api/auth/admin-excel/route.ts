import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const base = '/admin/tests/excel/';
export async function GET(req: NextRequest) {
  try {
    return await authenticated(
      req,
      (t) => api(base + 'template', undefined, t),
      true,
      true,
    );
  } catch {
    return json({}, 503);
  }
}
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const action = req.nextUrl.searchParams.get('action');
  if (action !== 'preview' && action !== 'import') return json({}, 400);
  const type = req.headers.get('content-type') || '';
  if (!type.startsWith('multipart/form-data;')) return json({}, 400);
  const limit = 2 * 1024 * 1024 + 65536;
  if (Number(req.headers.get('content-length')) > limit) return json({}, 413);
  try {
    const reader = req.body?.getReader();
    if (!reader) return json({}, 400);
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return json({}, 413);
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks);
    return await authenticated(
      req,
      (t) =>
        fetch(
          (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
            base +
            action,
          {
            method: 'POST',
            body,
            headers: { Authorization: 'Bearer ' + t, 'Content-Type': type },
            signal: AbortSignal.timeout(45000),
            redirect: 'error',
          },
        ),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
