'use strict';
/* Legacy SHA-256 password must log in and be upgraded to bcrypt on the server. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { spawn } = require('child_process'); const crypto = require('crypto');
const root = path.resolve(__dirname, '..'); const PORT = 3212; const DIR = path.join(root, '.tmp-pwmig'); const DB = path.join(DIR, 'db.json');
const PASS = 'LegacyPass123!';
function req(method, p, body) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json' }; const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ status: x.statusCode, body: b })); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
function start() { const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, ALLOW_DEV_OTP: '1', RATE_LIMIT_MAX: '5000', AUTH_RATE_LIMIT_MAX: '5000' }, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((resolve, reject) => { let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 20000); c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } }); c.on('error', reject); }); }
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  let child = await start();
  const username = 'legacy' + Date.now().toString(36).slice(-5);
  const reg = await req('POST', '/api/register', { username, password: PASS, displayName: 'Legacy' });
  await new Promise(r => setTimeout(r, 500)); child.kill(); await new Promise(r => setTimeout(r, 600));
  const db = JSON.parse(fs.readFileSync(DB, 'utf8')); const u = db.users.find(x => x.username === username);
  const salt = crypto.randomBytes(16).toString('hex');
  u.salt = salt; u.passHash = crypto.createHash('sha256').update(salt + ':' + PASS).digest('hex'); // legacy format
  const before = u.passHash;
  fs.writeFileSync(DB, JSON.stringify(db), 'utf8');
  child = await start();
  const login = await req('POST', '/api/login', { username, password: PASS });
  await new Promise(r => setTimeout(r, 500));
  const after = JSON.parse(fs.readFileSync(DB, 'utf8')).users.find(x => x.username === username).passHash;
  const ok = reg.status === 200 && login.status === 200 && before.startsWith('sha256') === false && /^[0-9a-f]{64}$/.test(before) && after.startsWith('bcrypt$') && after !== before;
  console.log((ok ? '[PASS] ' : '[FAIL] ') + 'legacy-password-migrates-to-bcrypt', JSON.stringify({ reg: reg.status, login: login.status, before: before.slice(0, 12), after: after.slice(0, 14) }));
  fs.writeFileSync(path.join(root, 'docs', 'password-migration-results.json'), JSON.stringify({ ok, reg: reg.status, login: login.status, before, after }, null, 2), 'utf8');
  child.kill(); if (!ok) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
