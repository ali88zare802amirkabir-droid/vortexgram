'use strict';
/* Appendix A+B: skin-driven fixed mode rule, pref restore, honest paid button, screenshots. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { spawn } = require('child_process'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'); const PORT = 3220; const BASE = 'http://127.0.0.1:' + PORT;
const DIR = path.join(root, '.tmp-mode-rule'); const DB = path.join(DIR, 'db.json');
const SHOTS = path.join(root, 'screenshots', 'skin-mode-rule'); fs.mkdirSync(SHOTS, { recursive: true });
const results = []; function rec(n, ok, a) { results.push({ n, ok, a }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 260) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
function start() { const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, ALLOW_DEV_OTP: '1', RATE_LIMIT_MAX: '5000', AUTH_RATE_LIMIT_MAX: '5000' }, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((resolve, reject) => { let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 20000); c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } }); c.on('error', reject); }); }
async function ev(page, fn, arg) { for (let i = 0; i < 6; i++) { try { return await page.evaluate(fn, arg); } catch (e) { if (/Execution context was destroyed|state is not defined/.test(String(e))) { await page.waitForTimeout(500); continue; } throw e; } } }
async function waitApp(p) { try { await p.waitForFunction(() => typeof state !== 'undefined' && !!window.VXDesign, null, { timeout: 15000 }); } catch (e) {} }
const snap = () => { const D = window.VXDesign; return { pref: D.pref, theme: D.theme, accent: D.accent, dataTheme: document.documentElement.getAttribute('data-theme'), dataPref: document.documentElement.getAttribute('data-theme-pref'), bg0: getComputedStyle(document.documentElement).getPropertyValue('--bg-0').trim() }; };
async function appearance(p) { await waitApp(p); await ev(p, () => { state.nav = 'settings'; state.settingsCat = 'appearance'; state.settingsSub = null; renderView('settings'); }); await p.waitForTimeout(350); }
async function store(p) { await waitApp(p); await ev(p, () => { state.nav = 'settings'; state.settingsCat = 'skins'; state.settingsSub = null; renderView('settings'); }); await p.waitForTimeout(350); }
async function apply(p, id) { await store(p); await ev(p, i => { const b = document.querySelector('.skin-act[data-id="' + i + '"]'); if (b) b.click(); }, id); await p.waitForTimeout(450); }
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  let child = await start();
  const u = await req('POST', '/api/register', { username: 'mr' + Date.now().toString(36).slice(-5), password: 'Test12345!', displayName: 'آلیس' });
  await new Promise(r => setTimeout(r, 500)); child.kill(); await new Promise(r => setTimeout(r, 600));
  const db = JSON.parse(fs.readFileSync(DB, 'utf8')); const usr = db.users.find(x => x.username === u.json.me.username); usr.ownedSkins = ['dark-rose']; u.json.me.ownedSkins = ['dark-rose']; fs.writeFileSync(DB, JSON.stringify(db), 'utf8');
  child = await start();
  const relogin = await req('POST', '/api/login', { username: u.json.me.username, password: 'Test12345!' });
  if (relogin.json && relogin.json.token) u.json.token = relogin.json.token;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', colorScheme: 'dark' });
  await ctx.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw disabled')); } catch (e) {} }, { tok: u.json.token, me: u.json.me });
  const p = await ctx.newPage(); const logs = [], errs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e))); p.on('response', r => { if (r.status() === 403) console.log('HTTP403', r.url()); });
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300); await waitApp(p);
  for (const pref of ['system', 'light', 'dark', 'schedule']) {
    await ev(p, x => window.VXDesign.setPref(x), pref); await p.waitForTimeout(250);
    await apply(p, 'ios');
    const light = await ev(p, snap);
    await appearance(p);
    const chipsLight = await ev(p, () => ({ disabled: [...document.querySelectorAll('[data-themepref]')].every(b => b.disabled), hint: document.querySelector('.settings-sec .set-hint') ? document.querySelector('.settings-sec .set-hint').textContent : '', active: [...document.querySelectorAll('[data-themepref]')].filter(b => b.classList.contains('on')).map(b => b.dataset.themepref) }));
    rec('light-skin-fixes-mode-from-' + pref, light.pref === 'light' && light.dataTheme === 'day' && chipsLight.disabled && /حالت ثابت/.test(chipsLight.hint), { light, chipsLight });
    // disabled chip must not change mode
    await ev(p, () => { const b = document.querySelector('[data-themepref="dark"]'); if (b) b.click(); }); await p.waitForTimeout(250);
    const afterClick = await ev(p, snap);
    rec('disabled-chip-noop-' + pref, afterClick.pref === 'light' && afterClick.dataTheme === 'day', afterClick);
    await apply(p, 'default');
    const restored = await ev(p, snap);
    rec('default-restores-' + pref, restored.pref === pref, { expected: pref, restored });
    await apply(p, 'dark-rose');
    const dark = await ev(p, snap);
    await appearance(p);
    const chipsDark = await ev(p, () => ({ disabled: [...document.querySelectorAll('[data-themepref]')].every(b => b.disabled), active: [...document.querySelectorAll('[data-themepref]')].filter(b => b.classList.contains('on')).map(b => b.dataset.themepref) }));
    rec('dark-skin-fixes-mode-from-' + pref, dark.pref === 'dark' && dark.dataTheme === 'dark' && chipsDark.disabled && chipsDark.active[0] === 'dark', { dark, chipsDark });
    await apply(p, 'default');
    const restored2 = await ev(p, snap);
    rec('default-restores-after-dark-' + pref, restored2.pref === pref, { expected: pref, restored2 });
  }
  // honest paid button + screenshots
  await store(p);
  const labels = await ev(p, () => [...document.querySelectorAll('.skin-card')].map(c => ({ id: c.dataset.id, price: c.querySelector('.skin-price') ? c.querySelector('.skin-price').textContent.trim() : '', label: c.querySelector('.skin-act') ? c.querySelector('.skin-act').textContent.trim() : '' })));
  const unowned = labels.filter(x => x.id !== 'dark-rose' && /تومان/.test(x.price));
  rec('paid-label-honest', unowned.length > 0 && unowned.every(x => x.label === 'بهزودی'), unowned);
  await p.screenshot({ path: path.join(SHOTS, 'store-1440.png'), animations: 'disabled' }).catch(() => {});
  await ev(p, () => { const b = document.querySelector('.skin-act[data-id="matrix"]'); if (b) b.click(); }); await p.waitForTimeout(250);
  const toast = await ev(p, () => { const t = document.querySelector('#toast'); return t ? t.textContent.trim() : ''; });
  rec('paid-toast-no-gateway', /درگاه خریدی وجود ندارد|پشتیبانی/.test(toast), { toast });
  // appearance screenshots both themes + mobile
  await appearance(p); await ev(p, () => window.VXDesign.setPref('light')); await p.waitForTimeout(350); await appearance(p);
  await p.screenshot({ path: path.join(SHOTS, 'appearance-light-1440.png'), animations: 'disabled' }).catch(() => {});
  await ev(p, () => window.VXDesign.setPref('dark')); await p.waitForTimeout(350); await appearance(p);
  await p.screenshot({ path: path.join(SHOTS, 'appearance-dark-1440.png'), animations: 'disabled' }).catch(() => {});
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await appearance(p);
  await p.screenshot({ path: path.join(SHOTS, 'appearance-dark-390.png'), animations: 'disabled' }).catch(() => {});
  await store(p); await p.screenshot({ path: path.join(SHOTS, 'store-390.png'), animations: 'disabled' }).catch(() => {});
  rec('no-console-page-errors', logs.length === 0 && errs.length === 0, { logs, errs });
  fs.writeFileSync(path.join(root, 'docs', 'skin-mode-rule-results.json'), JSON.stringify({ results, labels }, null, 2), 'utf8');
  const pass = results.filter(r => r.ok).length; console.log('\nSUMMARY', pass, '/', results.length);
  await ctx.close(); await browser.close(); child.kill(); if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
