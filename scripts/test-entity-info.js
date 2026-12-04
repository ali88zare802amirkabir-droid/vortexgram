'use strict';
const path = require('path'); const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const BASE = 'http://localhost:3000'; const OUT = path.join(root, 'artifacts', 'screenshots', 'group'); fs.mkdirSync(OUT, { recursive: true });
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: 'localhost', port: 3000, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  const A = await req('POST', '/api/register', { username: 'en' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const g = await req('POST', '/api/groups', { name: 'گروه اطلاعات', type: 'group' }, A.json.token);
  const ch = await req('POST', '/api/groups', { name: 'کانال اطلاعات', type: 'channel' }, A.json.token);
  console.log('SETUP', JSON.stringify({ reg: A.status, g: g.status, gid: g.json && g.json.group && g.json.group.id, ch: ch.status, cid: ch.json && ch.json.group && ch.json.group.id }));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' });
  await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok: A.json.token, me: A.json.me });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1400);
  await p.waitForFunction(() => window.VXGroupSettings && typeof window.VXGroupSettings.openInfo === 'function', null, { timeout: 10000 }).catch(() => {});
  for (const [kind, id, expect] of [['group', g.json.group.id, 'گروه اطلاعات'], ['channel', ch.json.group.id, 'کانال اطلاعات']]) {
    const svcErr = await p.evaluate(r => { window.VXGroupSettings._S.gid = r; return window.VXGroupSettings._svc.getInfo().then(() => 'ok').catch(e => e.message); }, id);
    console.log('SVC', kind, svcErr);
    await p.evaluate(r => window.VXGroupSettings.openInfo(r), 'group:' + id); await p.waitForTimeout(800);
    const m = await p.evaluate(() => { const panel = document.querySelector('.tg-panel-new'); if (!panel) return { open: false }; const t = panel.textContent; return { open: true, title: (panel.querySelector('.vx-hero-name')||{}).textContent, edit: !!panel.querySelector('[data-act="edit"]'), labels: ['اعضا','ادمین ها','مجوزها','لینکهای دعوت','اقدامات اخیر'].filter(x => t.includes(x)), text: t.slice(0,200) }; });
    const dbg = (await p.evaluate(() => (document.querySelector('.tg-panel-new')||{}).outerHTML||'')).slice(0,300);
    rec('info-' + kind, m.open && m.title === expect && m.edit, Object.assign({}, m, { html: dbg }));
    await p.screenshot({ path: path.join(OUT, 'info-' + kind + '.png'), animations: 'disabled' }).catch(() => {});
    if (kind === 'channel') {
      const special = await p.evaluate(() => { const t = document.querySelector('.tg-panel-new').textContent; return { kept: ['مشترکین','نوع کانال','لینک'].filter(x => t.includes(x)), removed: ['امضای پیامها','محدود کردن ذخیره محتوا','گروه گفتگو','ریاکشنها','تاریخچه پستها','ترجمه خودکار'].filter(x => t.includes(x)) }; });
      rec('channel-specific-rows', special.kept.length >= 3 && special.removed.length === 0, special);
    }
  }
  rec('no-page-errors', errs.length === 0, { errs });
  fs.writeFileSync(path.join(root, 'docs', 'entity-info-results.json'), JSON.stringify(results, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await browser.close(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
