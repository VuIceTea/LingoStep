import { NextRequest } from 'next/server';
import { api, clear, json, origin, save, session } from '../session';
export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/auth/[action]'>,
) {
  const { action } = await ctx.params;
  if (
    req.headers.get('origin') !== origin ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return json({}, 403);
  try {
    if (action === 'session') return await session(req);
    if (action === 'logout') {
      const refreshToken = req.cookies.get('ls_refresh')?.value;
      if (refreshToken) {
        const r = await api('/auth/logout', { refreshToken });
        if (!r.ok) return json({}, r.status);
      }
      return clear(json({ ok: true }));
    }
    if (action === 'forgot' || action === 'reset') {
      const body = await req.json().catch(() => null);
      if (!body) return json({}, 400);
      const reply = await api(
        '/auth/' + action,
        action === 'forgot'
          ? { email: body.email }
          : { password: body.password, token: body.token },
      );
      if (!reply.ok) return json({}, reply.status);
      return json({ ok: true });
    }
    if (action !== 'register' && action !== 'login') return json({}, 404);
    const body = await req.json().catch(() => null);
    if (!body) return json({}, 400);
    const { email, password, displayName, remember } = body;
    const res = await api(
      '/auth/' + action,
      action === 'register'
        ? { email, password, displayName }
        : { email, password },undefined,'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim(),
    );
    if (!res.ok) return json({}, res.status);
    const ok = json({ ok: true });
    return action === 'login'
      ? save(ok, await res.json(), remember === true)
      : ok;
  } catch {
    return json({}, 503);
  }
}
