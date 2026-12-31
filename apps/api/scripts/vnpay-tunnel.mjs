import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const path = '/api/v1/payments/vnpay/ipn';
const target = 'http://127.0.0.1:3000' + path;
const bin = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
  .filter(Boolean).map(dir => join(dir, 'cloudflared', 'cloudflared.exe'))
  .find(file => existsSync(file)) || 'cloudflared';
const proxy = createServer({maxHeaderSize:16384}, async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const [route] = req.url.split('?');
  if (req.method !== 'GET' || route !== path || req.url.length > 8192) {
    res.writeHead(404).end();
    return;
  }
  try {
    const upstream = await fetch(target + req.url.slice(path.length), {
      redirect:'error', signal: AbortSignal.timeout(8000)
    });
    if (!upstream.ok) throw Error();
    const { RspCode, Message } = await upstream.json();
    if (!/^\d{2}$/.test(RspCode) || typeof Message !== 'string') throw Error();
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({RspCode,Message}));
  } catch {
    res.writeHead(503).end();
  }
});
proxy.listen(0,'127.0.0.1',()=>{
  const tunnel = spawn(bin,['tunnel','--no-autoupdate','--protocol','http2','--url','http://127.0.0.1:'+proxy.address().port],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  for (const stream of [tunnel.stdout,tunnel.stderr]) stream.on('data',chunk=>{
    const url=String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if(url) console.log('IPN: '+url[0]+path);
    if(/ERR|failed|Registered tunnel connection/i.test(String(chunk))) console.error(String(chunk).trim());
  });
  tunnel.on('error',e=>console.error(e.message));
  tunnel.on('close',code=>{proxy.close();process.exitCode=code??1});
  for(const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>tunnel.kill());
});
