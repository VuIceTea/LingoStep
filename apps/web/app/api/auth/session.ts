import { NextRequest, NextResponse } from 'next/server';
export const origin = process.env.WEB_AUTH_ORIGIN || 'http://localhost:3001';
export const cookie = {
  httpOnly: true,
  secure: origin.startsWith('https:'),
  sameSite: 'lax' as const,
  path: '/api/auth',
};
export function api(path: string, body?: unknown, token?: string) {
  return fetch(
    (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') + path,
    {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    },
  );
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };
export function save(res: NextResponse, tokens: Tokens, remember: boolean) {
  const options = { ...cookie, ...(remember ? { maxAge: 604800 } : {}) };
  res.cookies.set('ls_access', tokens.accessToken, {
    ...cookie,
    maxAge: tokens.expiresIn,
  });
  res.cookies.set('ls_refresh', tokens.refreshToken, options);
  res.cookies.set('ls_remember', remember ? '1' : '0', options);
  return res;
}
export function clear(res: NextResponse) {
  for (const name of ['ls_access', 'ls_refresh', 'ls_remember'])
    res.cookies.set(name, '', { ...cookie, maxAge: 0 });
  return res;
}
// Concurrent tabs can request a refresh for the same rotating token.
const refreshing = new Map<string, Promise<Tokens | null>>();
async function renew(token: string): Promise<Tokens | null> {
  const result = await api('/auth/refresh', { refreshToken: token });
  if (result.status === 401) return null;
  if (!result.ok) throw new Error('Refresh unavailable');
  return result.json();
}
export async function session(req: NextRequest) {
  const access = req.cookies.get('ls_access')?.value,
    refresh = req.cookies.get('ls_refresh')?.value;
  if (!refresh) return json(null);
  if (access) {
    const me = await api('/me', undefined, access);
    if (me.ok) return json(await me.json());
    if (me.status !== 401) return json(null, me.status);
  }
  let pending = refreshing.get(refresh);
  if (!pending) {
    pending = renew(refresh).finally(() => refreshing.delete(refresh));
    refreshing.set(refresh, pending);
  }
  const tokens = await pending;
  if (!tokens) return clear(json(null));
  const me = await api('/me', undefined, tokens.accessToken);
  return save(
    me.ok ? json(await me.json()) : json(null, me.status),
    tokens,
    req.cookies.get('ls_remember')?.value === '1',
  );
}
