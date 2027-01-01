import { NextRequest, NextResponse } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { api, cookie, origin, save, authenticated } from '../../session';
const random = () => randomBytes(32).toString('base64url');
type Context = RouteContext<'/api/auth/[action]/[step]'>;
export async function POST(req: NextRequest, ctx: Context) {
  if (
    req.headers.get('origin') !== origin ||
    (await ctx.params).step !== 'start' ||
    !req.cookies.has('ls_refresh')
  )
    return new Response(null, { status: 403 });
  return flow(req, ctx, true);
}
export async function GET(req: NextRequest, ctx: Context) {
  return flow(req, ctx, false);
}
async function flow(req: NextRequest, ctx: Context, linking: boolean) {
  const { action: provider, step } = await ctx.params;
  if (
    !['google', 'facebook'].includes(provider) ||
    !['start', 'callback'].includes(step)
  )
    return new Response(null, { status: 404 });
  const name = 'ls_oauth_' + provider;
  const binding = createHash('sha256')
    .update(req.cookies.get('ls_refresh')?.value || '')
    .digest('base64url');
  const [expected, verifier, owner] = (
    req.cookies.get(name)?.value || ''
  ).split('.');
  if (step === 'callback') linking = !!owner;
  function redirect(url: string) {
    const result = NextResponse.redirect(new URL(url, origin), 303);
    result.headers.set('Cache-Control', 'no-store');
    result.headers.set('Referrer-Policy', 'no-referrer');
    result.cookies.set(name, '', { ...cookie, maxAge: 0 });
    return result;
  }
  const fail = (reason: string) =>
    redirect((linking ? '/settings?tab=2&error=' : '/login?error=') + reason);
  try {
    if (step === 'start') {
      const state = random(),
        verifier = random();
      const challenge = createHash('sha256')
        .update(verifier)
        .digest('base64url');
      const config = await api('/auth/social/' + provider);
      if (!config.ok)
        return fail(config.status === 503 ? 'config' : 'provider');
      const { clientId } = await config.json();
      const google = provider === 'google';
      const url = new URL(
        google
          ? 'https://accounts.google.com/o/oauth2/v2/auth'
          : 'https://www.facebook.com/v24.0/dialog/oauth',
      );
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: origin + '/api/auth/' + provider + '/callback',
        state,
        response_type: 'code',
        scope: google ? 'openid email profile' : 'email,public_profile',
        ...(google
          ? { code_challenge_method: 'S256', code_challenge: challenge }
          : {}),
      }).toString();
      const res = redirect(url.href);
      res.cookies.set(
        name,
        state + '.' + verifier + (linking ? '.' + binding : ''),
        { ...cookie, maxAge: 600 },
      );
      return res;
    }
    const params = req.nextUrl.searchParams;

    if (!expected || !verifier || params.get('state') !== expected)
      return fail('state');
    const code = params.get('code');
    if (!code) return fail('cancel');
    if (linking) {
      if (!owner || binding !== owner) return fail('state');
      const result = await authenticated(
        req,
        (t) => api('/me/settings/link', { provider, code, verifier }, t),
        true,
      );
      const response = result.ok
        ? redirect('/settings?tab=2&linked=1')
        : fail(result.status === 409 ? 'exists' : 'provider');
      for (const c of result.cookies.getAll()) response.cookies.set(c);
      return response;
    }
    const r = await api('/auth/social', { provider, code, verifier },undefined,'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim(),req.cookies.get('ls_trusted')?.value);
    if (!r.ok)
      return fail(
        r.status===423?'locked':r.status===403?'blocked':r.status === 409 ? 'exists' : r.status === 401 ? 'email' : 'provider',
      );
    const data=await r.json();
if(!data.challenge)return save(redirect('/'),data,false);
const pending=redirect('/login/verify');pending.cookies.set('ls_mfa','0'+data.challenge,{...cookie,maxAge:300});return pending;
  } catch {
    return fail('provider');
  }
}
