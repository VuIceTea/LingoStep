import { NextRequest, NextResponse } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { api, cookie, origin, save } from '../../session';
const random = () => randomBytes(32).toString('base64url');
export async function GET(
  req: NextRequest,
  ctx: RouteContext<'/api/auth/[action]/[step]'>,
) {
  const { action: provider, step } = await ctx.params;
  if (
    !['google', 'facebook'].includes(provider) ||
    !['start', 'callback'].includes(step)
  )
    return new Response(null, { status: 404 });
  const name = 'ls_oauth_' + provider;
  function redirect(url: string) {
    const result = NextResponse.redirect(new URL(url, origin));
    result.headers.set('Cache-Control', 'no-store');
    result.headers.set('Referrer-Policy', 'no-referrer');
    result.cookies.set(name, '', { ...cookie, maxAge: 0 });
    return result;
  }
  const fail = (reason: string) => redirect('/login?error=' + reason);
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
      res.cookies.set(name, state + '.' + verifier, { ...cookie, maxAge: 600 });
      return res;
    }
    const params = req.nextUrl.searchParams;
    const [expected, verifier] = (req.cookies.get(name)?.value || '').split(
      '.',
    );
    if (!expected || !verifier || params.get('state') !== expected)
      return fail('state');
    const code = params.get('code');
    if (!code) return fail('cancel');
    const r = await api('/auth/social', { provider, code, verifier });
    if (!r.ok)
      return fail(
        r.status === 409 ? 'exists' : r.status === 401 ? 'email' : 'provider',
      );
    return save(redirect('/'), await r.json(), false);
  } catch {
    return fail('provider');
  }
}
