import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== origin) return json({}, 403);
  const view = req.nextUrl.searchParams.get('view');
  const days = req.nextUrl.searchParams.get('days') ?? '7';
  if (!['7', '30', '90'].includes(days)) return json({}, 400);
  try {
    return await authenticated(
      req,
      async (token) => {
        const res = await api(
          view === 'navigation' || view === 'search'
            ? '/admin/dashboard/navigation?search=' + (view === 'search' ? '1' : '0')
            : '/admin/dashboard?days=' + days,
          undefined,
          token,
        );
        if (res.status !== 403) return res;
        const workspace = await api(
          '/admin/permissions/workspace',
          undefined,
          token,
        );
        if (!workspace.ok) return res;
        const limited = await workspace.json();
        if (!limited.sections.length) return res;
        return json({
          ...limited,
          students: 0,
          courses: 0,
          pending: 0,
          media: 0,
          decks: 0,
          daily: [],
          previous: [],
          distribution: [],
          top: [],
          events: [],
        });
      },
      true,
    );
  } catch {
    return json({}, 503);
  }
}
