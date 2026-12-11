'use strict';
/* Captures the unified shell matrix: every screen the shell contract covers,
   Night and Day, RTL and LTR, at 390×844 DPR 2.
   Usage: node scripts/capture-shell.js
   Output: screenshots/shell-<package version>/<theme>-<dir>-<page>.png */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('../node_modules/playwright');
const WebSocket = require('../node_modules/ws');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VX_CAPTURE_PORT || 3563);
const DB = path.join(ROOT, '.tmp-capture-shell-' + PORT + '.json');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const OUT = path.join(ROOT, 'screenshots', 'shell-' + VERSION);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function req(method, p, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers }, (res) => {
      let b = ''; res.on('data', (c) => (b += c));
      res.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch (e) {} resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}

const PAGES = [
  ['chats', 'chats'],
  ['contacts', 'contacts'],
  ['settings', 'settings'],
  ['settings-privacy', 'settings-privacy'],
  ['settings-appearance', 'settings-appearance'],
  ['profile-edit', 'profile-edit'],
  ['own-profile', 'own-profile'],
  ['user-profile', 'user-profile'],
  ['channel-info', 'channel-info'],
  ['group-info', 'group-info'],
  ['group-room', 'group-room'],
];

/* The app has no REST endpoint for text messages — they only travel over the
   socket. Seed the room before the browser opens so the history is persisted
   and every later page load renders real bubbles. */
function seedRoom(token, roomId, lines) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:' + PORT, { origin: 'http://127.0.0.1:' + PORT });
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} reject(new Error('ws seed timeout')); }, 10000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', token })));
    ws.on('message', (raw) => {
      let d = {}; try { d = JSON.parse(raw.toString()); } catch (e) {}
      if (d.type === 'ready' || d.type === 'auth-ok') {
        lines.forEach((content, i) => setTimeout(() => {
          try { ws.send(JSON.stringify({ type: 'message', roomId, kind: 'text', content })); } catch (e) {}
          if (i === lines.length - 1) setTimeout(() => { clearTimeout(timer); try { ws.close(); } catch (e) {} resolve(); }, 500);
        }, 120 * (i + 1)));
      }
      if (d.type === 'auth-failed') { clearTimeout(timer); reject(new Error('ws auth failed')); }
    });
    ws.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function OPEN({ id, arg, uname }) {
  const nav = (c) => { if (window.switchNav) window.switchNav('settings'); if (c && window.settingsNavigate) window.settingsNavigate(c); };
  if (id === 'chats') return;
  if (id === 'contacts') { if (window.switchNav) window.switchNav('contacts'); return; }
  if (id === 'settings') return nav(null);
  if (id.startsWith('settings-')) return nav(id.slice(9));
  if (id === 'profile-edit') return nav('profile-edit');
  if (id === 'own-profile') return window.openOwnProfile();
  if (id === 'user-profile') return window.openProfile(uname);
  if (id === 'channel-info' || id === 'group-info') return window.VXGroupInfo.open(arg);
  if (id === 'group-room') return window.openRoom(arg);
}

(async () => {
  fs.rmSync(DB, { force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '1e7', AUTH_RATE_LIMIT_MAX: '1e7' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let buf = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    child.stdout.on('data', (d) => { buf += d.toString(); if (buf.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(); } });
    child.on('error', reject);
  });

  const stamp = Date.now().toString(36).slice(-5);
  const me = (await req('POST', '/api/register', { username: 'cs' + stamp, password: 'Test12345!', displayName: 'مدیر کانال' })).json;
  const other = (await req('POST', '/api/register', { username: 'cb' + stamp, password: 'Test12345!', displayName: 'سارا محمدی' })).json;
  const ch = (await req('POST', '/api/groups', { name: 'کانال خبری', type: 'channel', description: 'کانال رسمی اخبار روزانه که همه‌چیز را پوشش می‌دهد و متن آن برای تست شکستن خط طولانی است.' }, me.token)).json;
  const gr = (await req('POST', '/api/groups', { name: 'گروه دوستان', type: 'group' }, me.token)).json;
  await req('POST', '/api/groups/' + gr.group.id + '/members', { username: other.me.username }, me.token);
  await seedRoom(me.token, 'group:' + gr.group.id, [
    'سلام به همه',
    'خوش آمدید 🌿 این پیام برای بررسی چیدمان حباب‌ها و شفافیت هدر شیشه‌ای است.',
    'فردا ساعت ۱۹ می‌بینمت',
  ]);
  await seedRoom(other.token, 'group:' + gr.group.id, ['سلام! من هم هستم', 'عالی، پس فردا 🎉']);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let shot = 0;
  for (const [pref, mode] of [['dark', 'night'], ['light', 'day']]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fa-IR', colorScheme: pref });
    await ctx.addInitScript((o) => {
      localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m));
      localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', o.pref);
      localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1');
      try { navigator.serviceWorker.register = () => Promise.reject(0); } catch (e) {}
    }, { t: me.token, m: me.me, pref });
    for (const [id] of PAGES) {
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
      await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
      await wait(2000);
      try {
        await page.evaluate(OPEN, { id, arg: id === 'channel-info' ? 'group:' + ch.group.id : 'group:' + gr.group.id, uname: other.me.username });
      } catch (e) { errs.push('open: ' + e.message); }
      await wait(1600);
      for (const dir of ['rtl', 'ltr']) {
        await page.evaluate((d) => { document.documentElement.setAttribute('dir', d); }, dir);
        await wait(400);
        const file = path.join(OUT, mode + '-' + dir + '-' + id + '.png');
        await page.screenshot({ path: file });
        shot += 1;
      }
      if (errs.length) console.log(mode, id, 'ERRORS', errs.slice(0, 3));
      await page.close();
    }
    await ctx.close();
  }
  await browser.close(); child.kill();
  console.log('captured', shot, 'shots ->', path.relative(ROOT, OUT));
})().catch((e) => { console.error(e); process.exit(1); });
