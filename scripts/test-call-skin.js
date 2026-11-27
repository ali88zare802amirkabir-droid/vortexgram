'use strict';
const path = require('path'); const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000';
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 260) : '')); }
function req(method, p, body) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: { 'Content-Type': 'application/json' } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res(JSON.parse(b))); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const measure = () => {
  document.getElementById('call-active').classList.remove('hidden');
  const card = document.querySelector('#call-active .call-card'); const av = document.querySelector('#call-active .call-avatar');
  const wave = document.getElementById('call-wave'); const btn = document.querySelector('#call-active .call-btn');
  return { cardRadius: getComputedStyle(card).borderRadius, avatarSize: Math.round(av.getBoundingClientRect().width), badge: !!document.querySelector('#call-active .call-badge'), quality: !!document.querySelector('#call-active .call-quality'), waveBars: wave ? wave.children.length : 0, orbit: !!document.querySelector('#call-active .call-orbit'), btnSize: Math.round(btn.getBoundingClientRect().width), cardFits: card.getBoundingClientRect().bottom <= innerHeight + 1 };
};
(async () => {
  const u = await req('POST', '/api/register', { username: 'cskin' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [tag, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); }, { tok: u.token, me: u.me });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
    await p.evaluate(() => document.getElementById('call-active').classList.remove('hidden'));
    await p.waitForTimeout(700);
    let m; for (let i = 0; i < 4; i++) { try { m = await p.evaluate(measure); break; } catch (e) { await p.waitForTimeout(500); } }
    rec('call-skin-' + tag, m && m.badge && m.quality && m.orbit && m.waveBars === 28 && m.avatarSize >= 89 && m.btnSize >= 56 && m.cardFits && errs.length === 0, m);
    await c.close();
  }
  fs.writeFileSync(path.join(root, 'docs', 'call-skin-results.json'), JSON.stringify(results, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await browser.close(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
