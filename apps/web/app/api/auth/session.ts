import { NextRequest, NextResponse } from 'next/server';
export const origin = process.env.WEB_AUTH_ORIGIN || 'http://localhost:3001';
export const cookie = {
  httpOnly: true,
  secure: origin.startsWith('https:'),
  sameSite: 'lax' as const,
  path: '/api/auth',
};
export function api(
  path: string,
  body?: unknown,
  token?: string,
  method = body ? 'POST' : 'GET',
  agent?: string, clientIp?:string, deviceToken?:string,
) {
  return fetch(
    (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') + path,
    {
      method,
      headers: {
        ...(deviceToken && /^[A-Za-z0-9_-]{43}$/.test(deviceToken)?{'x-lingostep-device':deviceToken}:{}),
        ...(clientIp?{'x-lingostep-ip':clientIp}:{}),
        ...(agent ? { 'User-Agent': agent } : {}),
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
export function session(req: NextRequest) {
  return authenticated(req, (token) =>
    api(
      '/me',
      undefined,
      token,
      'GET',
      req.headers.get('user-agent') || undefined,
    ),
  );
}
export async function authenticated(
  req: NextRequest,
  run: (token: string) => Promise<Response>,
  required = false,
  binary = false,
) {
  const access = req.cookies.get('ls_access')?.value,
    refresh = req.cookies.get('ls_refresh')?.value;
  const empty = () => json(null, required ? 401 : 200);
  if (!refresh) return empty();
  async function forward(res: Response) {
    if (!res.ok) return json({}, res.status);
    if(binary){
      const headers=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'})
      for(const key of ['content-type','content-length','content-disposition']){const value=res.headers.get(key);if(value)headers.set(key,value)}
      return new NextResponse(res.body,{headers})
    }
    const data = await res.text();
    return json(data ? JSON.parse(data) : {});
  }
  if (access) {
    const result = await run(access);
    if (result.status !== 401) return forward(result);
  }
  let pending = refreshing.get(refresh);
  if (!pending) {
    pending = renew(refresh).finally(() => refreshing.delete(refresh));
    refreshing.set(refresh, pending);
  }
  const tokens = await pending;
  if (!tokens) return clear(empty());
  const result = await run(tokens.accessToken);
  if (result.status === 401) return clear(empty());
  return save(
    await forward(result),
    tokens,
    req.cookies.get('ls_remember')?.value === '1',
  );
}
