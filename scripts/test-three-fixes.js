'use strict';
/* Regression: skin apply (free/owned/unowned), 4-pref switch, layout contact, RTL link preview. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { spawn } = require('child_process'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const PORT = 3211; const BASE = 'http://127.0.0.1:' + PORT;
const TMP = path.join(root, '.tmp-three'); const DB_FILE = path.join(TMP, 'db.json');
const SHOTS = path.join(root, 'screenshots', 'three-fixes'); fs.mkdirSync(SHOTS, { recursive: true });
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
function startServer(extra) {
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE, ALLOW_DEV_OTP: '1', GROQ_API_KEYS_STR: '', RATE_LIMIT_MAX: '5000', AUTH_RATE_LIMIT_MAX: '5000', ...extra };
  const child = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => { let acc = ''; const to = setTimeout(() => reject(new Error('boot timeout')), 20000); child.stdout.on('data', d => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(to); resolve(child); } }); child.stderr.on('data', d => { if (process.env.DEBUG_TEST) process.stderr.write('[srv] ' + d); }); child.on('error', reject); });
}
const metrics = () => { const cs = getComputedStyle(document.documentElement); return { theme: document.documentElement.getAttribute('data-theme'), pref: document.documentElement.getAttribute('data-theme-pref'), accent: document.documentElement.getAttribute('data-accent'), bg0: cs.getPropertyValue('--bg-0').trim(), primary: cs.getPropertyValue('--primary').trim(), bodyBg: getComputedStyle(document.body).backgroundColor, bubble: (() => { const b = document.querySelector('.bubble.out,.bubble.mine,.bubble'); return b ? getComputedStyle(b).backgroundColor : null; })() }; };
async function mk(browser, tok, me, w, h) { const c = await browser.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR', colorScheme: 'dark' }); await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw disabled in test')); } catch (e) {} }, { tok, me }); const p = await c.newPage(); const logs = [], errs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e))); return { c, p, logs, errs }; }
async function ev(page, fn, arg) { for (let i = 0; i < 6; i++) { try { return await page.evaluate(fn, arg); } catch (e) { if (/Execution context was destroyed|state is not defined|Cannot read properties of undefined/.test(String(e))) { await page.waitForTimeout(600); try { await waitApp(page); } catch (_) {} continue; } throw e; } } }
async function waitApp(p) { try { await p.waitForFunction(() => typeof state !== 'undefined' && !!window.VXDesign && !!document.querySelector('#app'), null, { timeout: 15000 }); } catch (e) {} }
async function openAppearance(p) { await waitApp(p); await ev(p, () => { state.nav = 'settings'; state.settingsCat = 'appearance'; state.settingsSub = null; renderView('settings'); }); await p.waitForTimeout(400); }
async function openSkins(p) { await waitApp(p); await p.evaluate(() => { state.nav = 'settings'; state.settingsCat = 'skins'; state.settingsSub = null; renderView('settings'); }); await p.waitForTimeout(400); }
async function clickSkin(p, id) { await p.evaluate(i => { const b = document.querySelector('.skin-act[data-id="' + i + '"]'); if (b) b.click(); }, id); await p.waitForTimeout(500); }
(async () => {
  fs.mkdirSync(TMP, { recursive: true });
  let child = await startServer();
  const A = await req('POST', '/api/register', { username: 'fixa' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: 'fixb' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'باب' });
  await new Promise(r => setTimeout(r, 600));
  console.log('REGISTERED', A.status, B.status, 'dbExists', fs.existsSync(DB_FILE), 'files', fs.readdirSync(TMP).slice(0, 5));
  child.kill(); await new Promise(r => setTimeout(r, 800));
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const bu = db.users.find(u => u.username === B.json.me.username); bu.ownedSkins = ['dark-rose'];
  B.json.me.ownedSkins = ['dark-rose'];
  fs.writeFileSync(DB_FILE, JSON.stringify(db), 'utf8');
  child = await startServer();
  const A2 = await req('POST', '/api/login', { username: A.json.me.username, password: 'Test12345!' });
  console.log('RELOGIN', A2.status);
  A.json.token = A2.json.token || A.json.token;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', colorScheme: 'dark' });
  await ctx.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok: A.json.token, me: A.json.me });
  const p1 = await ctx.newPage(); const logs = [], errs = []; p1.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p1.on('pageerror', e => errs.push(String(e)));
  await p1.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p1.waitForTimeout(1200);
  const p2 = await ctx.newPage(); await p2.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1000);
  console.log('EARLY', JSON.stringify({ url: p1.url(), hasD: await ev(p1, () => !!window.VXDesign), logs, errs }));
  // reference values for ios and dark-rose via authoritative API
  const ref = await ev(p1, () => { const D = window.VXDesign; const out = {}; for (const [th, ac] of [['day', 'ios'], ['dark', 'pink']]) { D.setTheme(th); D.setAccent(ac, ''); const cs = getComputedStyle(document.documentElement); out[th + ':' + ac] = { bg0: cs.getPropertyValue('--bg-0').trim(), primary: cs.getPropertyValue('--primary').trim(), bodyBg: getComputedStyle(document.body).backgroundColor }; } return out; });
  // free skin — instrument the existing circular-reveal machinery
  await ev(p1, () => { window.__vtCalls = 0; document.startViewTransition = function (cb) { window.__vtCalls++; try { cb(); } catch (e) {} return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: Promise.resolve() }; }; });
  await openSkins(p1); await clickSkin(p1, 'ios');
  const vtCalls = await ev(p1, () => window.__vtCalls);
  rec('skin-reveal-effect', vtCalls > 0, { vtCalls });
  const ios = await ev(p1, metrics);
  rec('free-ios-theme', ios.theme === 'day' && ios.accent === 'ios' && ios.bg0 === ref['day:ios'].bg0 && ios.primary === ref['day:ios'].primary && ios.bodyBg === ref['day:ios'].bodyBg, ios);
  await p1.screenshot({ path: path.join(SHOTS, 'free-ios.png'), animations: 'disabled' }).catch(() => {});
  // reload persistence
  await p1.reload({ waitUntil: 'domcontentloaded' }); await p1.waitForTimeout(1800);
  let iosReload; for (let i = 0; i < 3; i++) { try { iosReload = await ev(p1, metrics); break; } catch (e) { await p1.waitForTimeout(600); } }
  rec('free-ios-persist-reload', iosReload.theme === 'day' && iosReload.accent === 'ios' && iosReload.bg0 === ref['day:ios'].bg0, iosReload);
  // second tab sync (p2 still open before apply? apply happened before p2 load; reload p2 to check stored)
  await p2.reload({ waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(1000);
  const tab2 = await ev(p2, metrics);
  rec('cross-tab-sync', tab2.theme === 'day' && tab2.accent === 'ios', tab2);
  // paid unowned on A
  await openSkins(p1);
  const payBtn = await ev(p1, () => { const b = document.querySelector('.skin-act[data-id="dark-rose"]'); return b ? b.textContent.trim() : null; });
  await clickSkin(p1, 'dark-rose');
  const afterPay = await ev(p1, metrics);
  const toastText = await ev(p1, () => { const t = document.querySelector('#toast'); return t ? t.textContent.trim() : ''; });
  rec('paid-unowned-not-applied', payBtn === 'بهزودی' && afterPay.theme === 'day' && /پولی.*درگاه خریدی وجود ندارد/.test(toastText), { payBtn, afterPay, toastText });
  const apiDenied = await req('POST', '/api/skin', { skin: 'dark-rose' }, A.json.token);
  rec('paid-unowned-api-403', apiDenied.status === 403 && /پولی/.test(JSON.stringify(apiDenied.json)), { status: apiDenied.status, body: apiDenied.json });
  // paid owned on B
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', colorScheme: 'dark' });
  await ctxB.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw disabled in test')); } catch (e) {} }, { tok: B.json.token, me: B.json.me });
  const pb = await ctxB.newPage(); await pb.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await pb.waitForTimeout(1200);
  await openSkins(pb); await clickSkin(pb, 'dark-rose');
  const owned = await ev(pb, metrics);
  rec('paid-owned-applied', owned.theme === 'dark' && owned.accent === 'pink' && owned.bg0 === ref['dark:pink'].bg0 && owned.bodyBg === ref['dark:pink'].bodyBg, owned);
  await pb.screenshot({ path: path.join(SHOTS, 'paid-owned.png'), animations: 'disabled' }).catch(() => {});
  // pref switch (release skin mode lock first by returning to default)
  await clickSkin(p1, 'default');
  await openAppearance(p1);
  await ev(p1, () => { const b = document.querySelector('[data-themepref="light"]'); if (b) b.click(); }); await p1.waitForTimeout(400);
  const prefLight = await ev(p1, metrics);
  rec('pref-switch-light', prefLight.pref === 'light' && prefLight.theme === 'day' && prefLight.bg0 === ref['day:ios'].bg0, prefLight);
  await ev(p1, () => { const b = document.querySelector('[data-themepref="dark"]'); if (b) b.click(); }); await p1.waitForTimeout(400);
  const prefDark = await ev(p1, metrics);
  rec('pref-switch-dark', prefDark.pref === 'dark' && prefDark.theme !== 'day', prefDark);
  // geometry (normal chat view)
  await ev(p1, () => { document.querySelector('#app').classList.remove('hidden'); switchNav('chats'); }); await p1.waitForTimeout(500);
  for (const w of [763, 1024, 1440, 390]) {
    await p1.setViewportSize({ width: w, height: 844 }); await p1.waitForTimeout(250);
    const g = await ev(p1, () => {
      const R = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
      const outside = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && r.bottom > innerHeight + 1 && !e.closest('#app') && !e.closest('[aria-hidden="true"]'); }).slice(0, 5).map(e => ({ tag: e.tagName, id: e.id, cls: String(e.className).slice(0, 40), bottom: Math.round(e.getBoundingClientRect().bottom), html: e.outerHTML.slice(0, 220) }));
      return { app: R('#app'), nav: R('#nav-sidebar'), list: R('#chat-list-column'), conv: R('#conversation'), bodyScrollH: document.body.scrollHeight, innerH: innerHeight, outside };
    });
    const gap = w <= 719 ? Math.abs(g.list.right - w) : (g.conv && g.list ? Math.abs(g.conv.right - g.list.x) : 999);
    rec('geometry-gap-' + w, gap <= 1 && g.bodyScrollH === g.innerH && g.outside.length === 0, { gap, g, bodyScrollH: g.bodyScrollH, innerH: g.innerH, outside: g.outside });
    await p1.screenshot({ path: path.join(SHOTS, 'geometry-' + w + '.png'), animations: 'disabled' }).catch(() => {});
  }
  // long join link preview
  await p1.setViewportSize({ width: 1440, height: 900 }); await p1.waitForTimeout(200);
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  await ev(p1, r => openRoom(r), room); await p1.waitForTimeout(300);
  const longLink = 'http://localhost:3000/join/ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz';
  await ev(p1, t => doSend({ kind: 'text', content: t }), longLink); await p1.waitForTimeout(600);
  const preview = await ev(p1, () => { const el = document.querySelector('#cl-items .ci-last'); return { text: el ? el.textContent.trim() : null, bidi: el ? getComputedStyle(el).unicodeBidi : null }; });
  rec('join-link-preview', /پیوند دعوت/.test(preview.text || '') && !/join\//.test(preview.text || '') && preview.bidi === 'plaintext', preview);
  await p1.screenshot({ path: path.join(SHOTS, 'join-preview.png'), animations: 'disabled' }).catch(() => {});
  rec('no-console-page-errors', logs.length === 0 && errs.length === 0, { logs, errs });
  fs.writeFileSync(path.join(root, 'docs', 'three-fixes-results.json'), JSON.stringify({ results, refs: ref }, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await ctx.close(); await ctxB.close(); await browser.close(); child.kill();
  if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
