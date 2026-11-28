'use strict';
const http = require('http'); const { chromium } = require('playwright');
function req(method, p, body) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: { 'Content-Type': 'application/json' } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res(JSON.parse(b))); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'sh' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: 'shb' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.me.username, B.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' });
  await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); }, { tok: A.token, me: A.me });
  const p = await c.newPage(); await p.goto('http://localhost:3000/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  await p.evaluate(r => openRoom(r), room); await p.waitForTimeout(400); await p.click('#conv-name'); await p.waitForTimeout(500);
  await p.click('.vx-action-card[data-act="more"]'); await p.waitForTimeout(800);
  const out = await p.evaluate(() => {
    const el = document.querySelector('.is-open[aria-label="بیشتر"], .tg-sheet-scrim.is-open, .vx-sheet-scrim.is-open, .action-sheet-scrim.is-open');
    if (!el) return { none: true, all: [...document.querySelectorAll('body > div')].map(e => e.className).slice(-10) };
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    const inner = el.querySelector('[role="dialog"], .tg-sheet, .vx-sheet, .action-sheet-panel');
    const ir = inner && inner.getBoundingClientRect();
    return { cls: el.className, opacity: cs.opacity, z: cs.zIndex, display: cs.display, rect: [r.x, r.y, r.width, r.height], inner: inner && { cls: inner.className, rect: [ir.x, ir.y, ir.width, ir.height], bg: getComputedStyle(inner).backgroundColor, transform: getComputedStyle(inner).transform }, atCenter: (() => { const t = document.elementFromPoint(720, 450); return t ? t.tagName + '.' + String(t.className).slice(0, 40) : null; })(), html: el.outerHTML.slice(0, 400) };
  });
  console.log(JSON.stringify(out, null, 2)); await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
