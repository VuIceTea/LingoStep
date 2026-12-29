import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const days = req.nextUrl.searchParams.get('days') ?? '7';
  if (!['7', '30', '90'].includes(days)) return json({}, 400);
  try {
    return await authenticated(
      req,
      (token) => api('/admin/dashboard?days=' + days, undefined, token),
      true,
    );
  } catch {
    return json({}, 503);
  }
}
