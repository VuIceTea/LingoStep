import { NextRequest } from 'next/server';
import { authenticated,cookie,api, clear, json, origin, save, session } from '../session';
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
    const device=req.cookies.get('ls_trusted')?.value;
if(action==='trusted-devices'){
 const body=await req.json();
 const read=body?.action==='list';
 if(!read&&typeof body?.id!=='string')return json({},400);
 const result=await authenticated(req,t=>api('/auth/trusted-devices',read?undefined:{id:body.id},t,read?'GET':'POST',undefined,undefined,device),true);
 if(result.ok&&!read&&(body.id==='all'||body.current===true))result.cookies.set('ls_trusted','',{...cookie,maxAge:0});
 return result
}
if(action==='login-protection'){
const data=await req.json(),read=data?.action==='list';
return authenticated(req,t=>api('/admin/login-protection',read?undefined:data,t,read?'GET':'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()),true)
}
if(action==='security-policy'){
const data=await req.json();return authenticated(req,t=>api('/admin/security-policy',data?.action==='status'?undefined:data,t),true)
}
if(action==='pending'){
const pending=req.cookies.get('ls_mfa')?.value;
if(!pending)return json({},410);
const r=await api('/auth/mfa/pending',{challenge:pending.slice(1)},undefined,'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim());
return r.ok?json(await r.json()):json({},410)
}
if(action==='mfa'){
const body=await req.json();if(!body)return json({},400);
return authenticated(req,t=>api('/auth/mfa',body,t),true)
}
if(action==='verify'){
const pending=req.cookies.get('ls_mfa')?.value;
if(!pending)return json({},410);
const input=await req.json();const r=await api('/auth/mfa/verify',{challenge:pending.slice(1),code:input.code,trust:input.trust===true},undefined,'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim(),device);
if(!r.ok)return json({},r.status);
const tokens=await r.json();const response=save(json({ok:true,codes:tokens.codes}),tokens,pending.startsWith('1'));
if(tokens.deviceToken)response.cookies.set('ls_trusted',tokens.deviceToken,{...cookie,maxAge:2592000});
response.cookies.set('ls_mfa','',{...cookie,maxAge:0});return response
}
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
        : { email, password },undefined,'POST',req.headers.get('user-agent')||undefined,req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim(),device,
    );
    if (!res.ok) return json({}, res.status);
    const ok = json({ ok: true });
    if(action!=='login')return ok;
const data=await res.json();
if(!data.challenge)return save(ok,data,remember===true);
const pending=json({},202);pending.cookies.set('ls_mfa',(remember===true?'1':'0')+data.challenge,{...cookie,maxAge:300});return pending;
  } catch {
    return json({}, 503);
  }
}
