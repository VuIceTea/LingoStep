import { api, json } from '../auth/session';
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams,
    q = params.get('q')?.trim();
  if (!q || q.length > 100) return json({}, 400);
  const mode = params.get('mode') === 'suggest' ? 'suggest' : 'lookup';
  try {
    const response = await api(
      '/dictionary/' + mode + '?' + new URLSearchParams({ q }),
    );
    return json(response.ok ? await response.json() : {}, response.status);
  } catch {
    return json({}, 503);
  }
}
