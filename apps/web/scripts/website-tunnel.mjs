import next from 'next';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Serve guest pages only from the production build, never the development server.
const app = next({dev:false, hostname:'127.0.0.1'});
await app.prepare();
const handle = app.getRequestHandler();
const pages = new Set(['/','/courses','/tests','/flashcards','/dictionary','/icon.svg']);
const proxy = createServer(async (req,res)=>{
  const path=req.url.split('?')[0];
  if(path==='/api/auth/session' && req.method==='POST'){
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end('null');
    return;
  }
  const asset=/^\/(?:_next\/static|fonts|home)\/[\w./@+-]+\.(?:css|js|woff2?|webp|svg|png|jpg|jpeg|ico|avif)$/.test(path);
  const course=/^\/courses\/[a-zA-Z0-9_-]+$/.test(path);
  if(!['GET','HEAD'].includes(req.method)||path.includes('..')||!(pages.has(path)||asset||course)){
    res.writeHead(404).end();
    return;
  }
  req.url=path;
  req.headers={host:'127.0.0.1'};
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  try{await handle(req,res)}catch{if(!res.headersSent)res.writeHead(502);res.end()}
});
const bin = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
  .filter(Boolean).map(dir => join(dir, 'cloudflared', 'cloudflared.exe'))
  .find(file => existsSync(file)) || 'cloudflared';
proxy.listen(0,'127.0.0.1',()=>{
  const tunnel = spawn(bin,['tunnel','--no-autoupdate','--protocol','http2','--url','http://127.0.0.1:'+proxy.address().port],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  for (const stream of [tunnel.stdout,tunnel.stderr]) stream.on('data',chunk=>{
    const url=String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if(url) console.log('Website: '+url[0]);
    if(/ERR|failed|Registered tunnel connection/i.test(String(chunk))) console.error(String(chunk).trim());
  });
  tunnel.on('error',e=>console.error(e.message));
  tunnel.on('close',code=>{proxy.close();void app.close();process.exitCode=code??1});
  for(const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>tunnel.kill());
});
