'use strict';
const path = require('path'); const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000'; const OUT = path.join(root, 'screenshots', 'group-management'); fs.mkdirSync(OUT, { recursive: true });
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'gm' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const g = await req('POST', '/api/groups', { name: 'گروه تست مدیریت', type: 'group' }, A.json.token);
  const gid = g.json && g.json.group && g.json.group.id;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [tag, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, locale: 'fa-IR' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: A.json.token, me: A.json.me });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1400);
    await p.waitForFunction(() => typeof openRoom === 'function', null, { timeout: 10000 }).catch(() => {});
    await p.evaluate(r => openRoom(r), 'group:' + gid); await p.waitForTimeout(500);
    await p.click('#conv-name'); await p.waitForTimeout(700);
    const hasEdit = await p.evaluate(() => !!document.querySelector('.vx-info-topbar [data-act="edit"]'));
    rec('edit-button-' + tag, hasEdit, { hasEdit });
    if (!hasEdit) { await c.close(); continue; }
    await p.click('.vx-info-topbar [data-act="edit"]'); await p.waitForTimeout(300);
    await p.waitForFunction(() => !!document.querySelector('.gm-panel.is-open #gm-name'), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(500);
    const m = await p.evaluate(() => {
      const panel = document.querySelector('.gm-panel.is-open'); if (!panel) return { open: false };
      const name = panel.querySelector('#gm-name'); const sections = [...panel.querySelectorAll('.gm-section-title, .vx-form-sec')].map(x => x.textContent.trim());
      return { open: true, title: panel.querySelector('.gm-topbar-title').textContent.trim(), name: name && name.value, sections, rows: panel.querySelectorAll('.gm-row, .vx-form-row').length, fits: panel.getBoundingClientRect().bottom <= innerHeight + 1 };
    });
    rec('panel-open-' + tag, m.open && m.name === 'گروه تست مدیریت' && m.sections.length >= 5 && m.rows >= 10 && m.fits, m);
    await p.screenshot({ path: path.join(OUT, 'main-' + tag + '.png'), animations: 'disabled' }).catch(() => {});
    await p.evaluate(() => { const b = document.querySelector('.gm-panel [data-act="permissions"]'); if (b) b.click(); }); await p.waitForTimeout(350);
    const sub = await p.evaluate(() => { const s = document.querySelector('.gm-sub.is-open'); return s ? { open: true, items: s.querySelectorAll('.gm-perm-item').length, title: s.querySelector('.gm-topbar-title').textContent.trim() } : { open: false }; });
    rec('permission-matrix-' + tag, sub.open && sub.items === 8 && sub.title === 'مجوزها', sub);
    await p.screenshot({ path: path.join(OUT, 'panel-' + tag + '.png'), animations: 'disabled' }).catch(() => {});
    rec('no-page-errors-' + tag, errs.length === 0, { errs });
    await c.close();
  }
  fs.writeFileSync(path.join(root, 'docs', 'group-management-results.json'), JSON.stringify(results, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await browser.close(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
