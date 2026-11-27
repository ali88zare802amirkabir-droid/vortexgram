'use strict';
/* Force the three real call overlays visible and capture them (before/after evidence). */
const path = require('path'); const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000';
const TAG = process.argv[2] || 'before'; const OUT = path.join(root, 'screenshots', 'calls-' + TAG); fs.mkdirSync(OUT, { recursive: true });
function req(method, p, body) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: { 'Content-Type': 'application/json' } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res(JSON.parse(b))); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const u = await req('POST', '/api/register', { username: 'call' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [tag, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, locale: 'fa-IR', colorScheme: 'dark' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: u.token, me: u.me });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1400);
    for (const id of ['call-incoming', 'call-outgoing', 'call-active']) {
      await p.evaluate(i => {
        document.querySelectorAll('.call-overlay').forEach(o => o.classList.add('hidden'));
        const o = document.getElementById(i); o.classList.remove('hidden');
        o.querySelectorAll('.call-name,.call-minibar-name').forEach(e => e.textContent = i === 'call-active' ? 'محمد · Mic Check' : 'محمد');
        o.querySelectorAll('.call-sub').forEach(e => e.textContent = i === 'call-incoming' ? 'تماس صوتی ورودی' : i === 'call-outgoing' ? 'در انتظار پذیرش…' : 'تماس صوتی · Valorant');
        const t = o.querySelector('.call-timer'); if (t) t.textContent = '02:47';
        const a = o.querySelector('.call-avatar'); if (a) { a.textContent = 'م'; }
      }, id);
      await p.waitForTimeout(700);
      await p.locator('#' + id + ' .call-card').screenshot({ path: path.join(OUT, id + '-' + tag + '.png'), animations: 'disabled' });
      console.log('[OK]', id, tag);
    }
    // minibar
    await p.evaluate(() => { document.querySelectorAll('.call-overlay').forEach(o => o.classList.add('hidden')); const b = document.getElementById('call-minibar'); b.classList.remove('hidden'); b.querySelector('.call-minibar-name').textContent = 'محمد · Mic Check'; b.querySelector('.call-minibar-timer').textContent = '02:47'; });
    await p.waitForTimeout(250);
    await p.locator('#call-minibar').screenshot({ path: path.join(OUT, 'call-minibar-' + tag + '.png'), animations: 'disabled' });
    console.log('[OK] minibar', tag, errs.length ? errs : '');
    await c.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
