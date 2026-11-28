'use strict';
const fs = require('fs'); const path = require('path'); const http = require('http'); const { chromium } = require('playwright');
const BASE = 'http://localhost:3000'; const OUT = path.join('screenshots', 'more-button'); fs.mkdirSync(OUT, { recursive: true });
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'more' + Date.now().toString(36).slice(-5) + 'a', password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: 'more' + Date.now().toString(36).slice(-5) + 'b', password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' });
  await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok: A.json.token, me: A.json.me });
  const p = await c.newPage(); const logs = [], errs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
  await p.evaluate(r => openRoom(r), room); await p.waitForTimeout(500);
  await p.click('#conv-name'); await p.waitForTimeout(600);
  const before = await p.evaluate(() => ({ panel: !!document.querySelector('.tg-panel-new'), more: !!document.querySelector('.vx-action-card[data-act="more"]'), vxs: !!window.VXShared, sheetFn: typeof (window.VXShared && window.VXShared.actionSheet), toast: (document.querySelector('#toast') || {}).textContent }));
  await p.screenshot({ path: path.join(OUT, 'before-click.png'), animations: 'disabled' });
  if (before.more) { await p.click('.vx-action-card[data-act="more"]'); await p.waitForTimeout(700); }
  const after = await p.evaluate(() => ({
    sheets: document.querySelectorAll('.vx-sheet, .action-sheet, [role="dialog"], .sheet, .vx-action-sheet').length,
    overlayTexts: [...document.querySelectorAll('body > div')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 100 && r.height > 80 && getComputedStyle(e).display !== 'none'; }).map(e => e.className + ':' + e.textContent.trim().slice(0, 80)).slice(-8),
    toast: (document.querySelector('#toast') || {}).textContent,
  }));
  await p.screenshot({ path: path.join(OUT, 'after-click.png'), animations: 'disabled' });
  console.log('BEFORE', JSON.stringify(before)); console.log('AFTER', JSON.stringify(after));
  console.log('CONSOLE', JSON.stringify(logs)); console.log('PAGEERROR', JSON.stringify(errs));
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ before, after, logs, errs }, null, 2), 'utf8');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
