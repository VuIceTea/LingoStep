import type { NextRequest } from 'next/server';
import { api, authenticated, json } from '../session';
export async function GET(req: NextRequest) {
  const path = '/payments/vnpay/offers';
  if (req.cookies.has('ls_refresh')) {
    const response = await authenticated(
      req,
      (t) => api(path + '/me', undefined, t),
      true,
    );
    if (response.status !== 401) return response;
  }
  const res = await api(path);
  return res.ok ? json(await res.json()) : json({}, res.status);
}
