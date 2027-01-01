import { api, json } from '../auth/session';
export async function GET() {
  const res = await api('/content-pages');
  return res.ok ? json(await res.json()) : json({}, res.status);
}
