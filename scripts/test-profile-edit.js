'use strict';
const path = require('path'); const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000'; const OUT = path.join(root, 'artifacts', 'screenshots', 'user'); fs.mkdirSync(OUT, { recursive: true });
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 260) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'pf' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [tag, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, locale: 'fa-IR' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: A.json.token, me: A.json.me });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1400);
    await p.waitForFunction(() => window.VXUserInfo && typeof window.VXUserInfo.open === 'function', null, { timeout: 10000 }).catch(() => {});
    await p.evaluate(u => window.VXUserInfo.open(u), A.json.me.username); await p.waitForTimeout(700);
    await p.screenshot({ path: path.join(OUT, 'user-info-' + tag + '.png'), animations: 'disabled' }).catch(() => {});
    const hasEdit = await p.evaluate(() => !!document.querySelector('.vx-action-card[data-act="edit"]'));
    rec('profile-edit-button-' + tag, hasEdit, { hasEdit });
    if (!hasEdit) { await c.close(); continue; }
    await p.click('.vx-action-card[data-act="edit"]'); await p.waitForTimeout(400);
    const opened = await p.evaluate(() => !!document.querySelector('.gm-sheet.is-open #pf-name'));
    rec('profile-editor-open-' + tag, opened, { opened });
    if (!opened) { await c.close(); continue; }
    await p.screenshot({ path: path.join(OUT, 'user-edit-' + tag + '.png'), animations: 'disabled' }).catch(() => {});
    await p.fill('#pf-name', 'آلیس ویرایش‌شده');
    await p.fill('#pf-bio', 'درباره‌ی جدید من');
    await p.click('[data-act="save"]'); await p.waitForTimeout(900);
    const me = await req('GET', '/api/me', null, A.json.token);
    rec('profile-saved-' + tag, me.json.me && me.json.me.displayName === 'آلیس ویرایش‌شده' && me.json.me.bio === 'درباره‌ی جدید من', { name: me.json.me && me.json.me.displayName, bio: me.json.me && me.json.me.bio });
    rec('no-page-errors-' + tag, errs.length === 0, { errs });
    await c.close();
  }
  fs.writeFileSync(path.join(root, 'docs', 'profile-edit-results.json'), JSON.stringify(results, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await browser.close(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
