'use strict';
/* Regression: "بیشتر" action-sheet must be visible and usable in user + group info panels. */
const fs = require('fs'); const path = require('path'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000'; const OUT = path.join(root, 'screenshots', 'more-button');
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 260) : '')); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'mr' + Date.now().toString(36).slice(-5) + 'a', password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: 'mr' + Date.now().toString(36).slice(-5) + 'b', password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const grp = await req('POST', '/api/groups', { name: 'گروه تست بیشتر', type: 'group' }, A.json.token);
  const gid = grp.json && grp.json.group && grp.json.group.id;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' });
  await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: A.json.token, me: A.json.me });
  const p = await c.newPage(); const logs = [], errs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
  const sheetState = () => p.evaluate(() => {
    const s = document.querySelector('.tg-sheet-scrim.is-open, .vx-sheet-scrim.is-open');
    if (!s) return { open: false };
    const cs = getComputedStyle(s); const r = s.getBoundingClientRect();
    const inner = s.querySelector('[role="dialog"], .tg-sheet'); const ir = inner && inner.getBoundingClientRect();
    const hit = document.elementFromPoint(720, Math.max(0, ir ? Math.round(ir.y + ir.height / 2) : 450));
    return { open: true, z: Number(cs.zIndex), opacity: cs.opacity, rect: [Math.round(r.y), Math.round(r.height)], innerY: ir && Math.round(ir.y), innerH: ir && Math.round(ir.height), items: s.querySelectorAll('.tg-sheet-item').length, hit: hit ? hit.className.toString().slice(0, 40) : '', title: (s.querySelector('.tg-sheet-title') || {}).textContent };
  });
  for (const [label, rid] of [['user', room], ['group', 'group:' + gid].filter(x => x[1] !== 'group:undefined')]) {
    await p.evaluate(r => openRoom(r), rid); await p.waitForTimeout(450);
    await p.click('#conv-name'); await p.waitForTimeout(550);
    const hasMore = await p.evaluate(() => !!document.querySelector('.vx-action-card[data-act="more"]'));
    if (!hasMore) { rec('more-present-' + label, false, { hasMore }); continue; }
    await p.click('.vx-action-card[data-act="more"]'); await p.waitForTimeout(500);
    const s = await sheetState();
    const ok = s.open && s.z >= 1500 && s.opacity === '1' && s.rect[0] === 0 && s.rect[1] === 900 && s.innerY + s.innerH <= 900 && s.items >= 2 && /tg-sheet/.test(s.hit) && s.title === 'بیشتر';
    rec('more-sheet-visible-' + label, ok, s);
    await p.screenshot({ path: path.join(OUT, 'fixed-' + label + '.png'), animations: 'disabled' }).catch(() => {});
    // close sheet
    await p.evaluate(() => {
      const s = document.querySelector('.tg-sheet-scrim.is-open'); if (s) s.remove();
      document.querySelectorAll('.tg-panel-new, .tg-scrim-new.is-open').forEach(e => e.remove());
    });
    await p.waitForTimeout(300);
  }
  rec('no-console-page-errors', logs.length === 0 && errs.length === 0, { logs, errs });
  fs.writeFileSync(path.join(root, 'docs', 'more-button-results.json'), JSON.stringify(results, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await browser.close(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
