'use strict';
const cp = require('child_process'); const path = require('path'); const http = require('http');
const root = path.resolve(__dirname, '..');
function get(port, p) { return new Promise((res, rej) => { const r = http.get({ host: '127.0.0.1', port, path: p }, x => { let b=''; x.on('data',c=>b+=c); x.on('end',()=>{try{res({status:x.statusCode,json:JSON.parse(b)})}catch{res({status:x.statusCode,body:b})}}) }); r.on('error', rej); r.setTimeout(3000,()=>{r.destroy();rej(new Error('timeout'))}); }); }
async function waitPort(port, ms) { const t=Date.now(); while(Date.now()-t<ms){ try{ await get(port,'/api/health'); return true; }catch(e){ await new Promise(r=>setTimeout(r,150)); } } return false; }
(async () => {
  const base = { ...process.env, NODE_ENV: 'production', PUBLIC_ORIGIN: 'https://example.com', ALLOWED_ORIGINS: 'https://example.com', DATABASE_URL: '', R2_ACCOUNT_ID: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', R2_BUCKET: '', ALLOW_EPHEMERAL: '' };
  // case 1: must fail fast
  const p1 = cp.spawn(process.execPath, ['server.js'], { cwd: root, env: { ...base, PORT: '39101' }, stdio: ['ignore','pipe','pipe'] });
  let out1 = ''; p1.stderr.on('data', d => out1 += d); p1.stdout.on('data', d => out1 += d);
  const code1 = await new Promise(r => p1.on('exit', r));
  console.log('FAILFAST', JSON.stringify({ exitCode: code1, fatal: /FATAL: production without durable storage/.test(out1), msg: out1.split('\n').filter(x=>/FATAL|RENDER|ALLOW_EPHEMERAL/.test(x)).slice(0,3) }));
  // case 2: degraded with explicit opt-in
  const p2 = cp.spawn(process.execPath, ['server.js'], { cwd: root, env: { ...base, PORT: '39102', ALLOW_EPHEMERAL: '1' }, stdio: ['ignore','pipe','pipe'] });
  let out2 = ''; p2.stderr.on('data', d => out2 += d); p2.stdout.on('data', d => out2 += d);
  const up = await waitPort(39102, 12000);
  let health = null; try { health = (await get(39102, '/api/health')).json; } catch(e) {}
  console.log('DEGRADED', JSON.stringify({ up, health: health && { status: health.status, degraded: health.degraded }, loud: /DEGRADED MODE/.test(out2) }));
  p2.kill('SIGKILL');
  const ok = code1 === 1 && /FATAL/.test(out1) && up && health && health.status === 'degraded' && health.degraded === true && /DEGRADED MODE/.test(out2);
  console.log(ok ? 'PASS failfast-degraded' : 'FAIL failfast-degraded');
  process.exitCode = ok ? 0 : 1;
})().catch(e => { console.error(e); process.exit(1); });
