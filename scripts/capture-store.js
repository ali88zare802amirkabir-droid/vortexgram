'use strict';
/* Capture skin-store screenshots for pixel-diff. Args: <root> <port> <outDir> */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { spawn } = require('child_process'); const { chromium } = require('playwright');
const root = path.resolve(process.argv[2] || '.'); const PORT = Number(process.argv[3] || 3230); const OUT = path.resolve(process.argv[4]);
fs.mkdirSync(OUT, { recursive: true });
const DB = path.join(root, '.tmp-store-' + PORT, 'db.json'); fs.mkdirSync(path.dirname(DB), { recursive: true });
function req(method, p, body) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: { 'Content-Type': 'application/json' } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ status: x.statusCode, json: JSON.parse(b) })); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
function start() { const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '5000', AUTH_RATE_LIMIT_MAX: '5000' }, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((resolve, reject) => { let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 20000); c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } }); c.on('error', reject); }); }
(async () => {
  const child = await start();
  const u = await req('POST', '/api/register', { username: 'store' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [tag, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR', colorScheme: 'dark' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: u.json.token, me: u.json.me });
    const p = await c.newPage(); await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
    await p.evaluate(() => { state.nav = 'settings'; state.settingsCat = 'skins'; state.settingsSub = null; renderView('settings'); }); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, 'store-' + tag + '.png'), animations: 'disabled' });
    await c.close();
  }
  await browser.close(); child.kill();
  console.log('captured', OUT);
})().catch(e => { console.error(e); process.exit(1); });
