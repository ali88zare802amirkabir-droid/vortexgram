'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   Phase 6 — mobile bug reproduction / proof harness.

   Two phones (iPhone 13 + Pixel 7), the same account in a second context, a
   killed socket mid-chat, a service-worker controllerchange, a simulated
   popstate echo and a remote settings write — the five ways the deployed build
   could throw a reader out of a DM or make Settings jump.

   It prints one line per scenario with the counters the fixes target:

     ejected            user left the room/screen without asking
     roomNull           how often something set state.room = null (with stack)
     settingsRenders    renderView('settings') calls per scenario
     listBuilds         buildChatList() calls per scenario
     scrollKept         .view-body scrollTop survived the remote write

   Usage: node scripts/repro-mobile-bugs.js [--label before|after]
   ──────────────────────────────────────────────────────────────────────────── */
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 3577, BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-p6-repro-db.json');
const LABEL = (process.argv.find(a => a.startsWith('--label=')) || '').split('=')[1] || 'run';
const OUT = path.join(root, 'screenshots', 'phase6-repro');
const results = [];

function req(method, p, body, token) {
  return new Promise((res, rej) => {
    const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, x => {
      let b = ''; x.on('data', c => b += c);
      x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); });
    });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
function start() {
  try { fs.unlinkSync(DB); } catch (e) {}
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '10000000', AUTH_RATE_LIMIT_MAX: '10000000' };
  const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } });
    c.stderr.on('data', d => process.stderr.write(d));
    c.on('error', reject);
  });
}
function seedMessage(gid, token, text) {
  const WebSocket = require('ws');
  return new Promise((resolve) => {
    const ws = new WebSocket('ws://127.0.0.1:' + PORT, { origin: BASE });
    const done = (v) => { try { ws.close(); } catch (e) {} resolve(v); };
    const t = setTimeout(() => done(false), 8000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', token })));
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.type === 'ready') ws.send(JSON.stringify({ type: 'message', roomId: 'group:' + gid, content: text }));
      else if (m.type === 'message-ack') { clearTimeout(t); done(true); }
      else if (m.type === 'error' || m.type === 'auth-failed') { clearTimeout(t); done(false); }
    });
    ws.on('error', () => { clearTimeout(t); done(false); });
  });
}

/* Instrumentation injected before app scripts: counts the four moves that make
   a page "jump" — a null room, a settings rebuild, a list rebuild, a scroll
   reset — and records the stack that caused a null room. */
const INSTRUMENT = () => {
  window.__P6 = { roomNull: [], viewRebuilds: 0, listBuilds: 0, scrolls: [], pops: [] };
  const boot = () => {
    if (!window.state || window.__P6.hooked) return false;
    window.__P6.hooked = true;
    let v = state.room;
    try {
      Object.defineProperty(state, 'room', {
        configurable: true,
        get() { return v; },
        set(x) {
          if (x === null && v !== null) {
            window.__P6.roomNull.push((new Error('room=null')).stack.split('\n').slice(1, 5).join(' | '));
          }
          v = x;
        }
      });
    } catch (e) { window.__P6.hookErr = String(e); }
    /* A "view rebuild" is the real jump: #view-host's head/body subtree is
       replaced. Wrapping the function name cannot see internal calls (the
       module keeps its own binding), a MutationObserver can. #view-host is
       created lazily, so the observers attach on the first pass that finds it. */
    const attachObservers = () => {
      try {
        const host = document.getElementById('view-host');
        if (host && !host.__p6obs) {
          host.__p6obs = 1;
          let pending = 0;
          new MutationObserver((muts) => {
            pending += muts.filter(m => m.addedNodes && m.addedNodes.length).length;
            if (pending) { pending = 0; window.__P6.viewRebuilds++; }
          }).observe(host, { childList: true });
        }
        const cl = document.getElementById('cl-items');
        if (cl && !cl.__p6obs) {
          cl.__p6obs = 1;
          new MutationObserver(() => { window.__P6.listBuilds++; }).observe(cl, { childList: true });
        }
      } catch (e) {}
    };
    attachObservers();
    setInterval(attachObservers, 250);
    try {
      const ps = history.pushState, rs = history.replaceState;
      history.pushState = function () { window.__P6.pops.push(['push', String(arguments[2] || '')]); return ps.apply(this, arguments); };
      history.replaceState = function () { window.__P6.pops.push(['replace', String(arguments[2] || '')]); return rs.apply(this, arguments); };
    } catch (e) {}
    window.addEventListener('popstate', (e) => window.__P6.pops.push(['pop', location.search, e.state && e.state.nav]));
    try {
      const vb = document.querySelector('.view-body');
      if (vb) {
        let last = vb.scrollTop;
        vb.addEventListener('scroll', () => {
          window.__P6.scrolls.push([last, vb.scrollTop]);
          last = vb.scrollTop;
        }, { passive: true });
      }
    } catch (e) {}
    return true;
  };
  if (!boot()) {
    const iv = setInterval(() => { if (boot()) clearInterval(iv); }, 40);
    setTimeout(() => clearInterval(iv), 20000);
  }
};

function rec(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? '  ok   ' : '  FAIL ') + name + '  ' + JSON.stringify(detail));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('Phase 6 mobile repro — ' + LABEL + '\n');
  const proc = await start();
  const tag = Date.now().toString(36).slice(-5);
  const A = await req('POST', '/api/register', { username: 'p6' + tag + 'a', password: 'Test12345!', displayName: 'آلیس پارادایم ۲۰۲۶' });
  const B = await req('POST', '/api/register', { username: 'p6' + tag + 'b', password: 'Test12345!', displayName: 'بابک مه‌آرا ۴۲' });
  const tok = A.json.token, me = A.json.me, bn = B.json.me.username;
  await req('PATCH', '/api/user/' + encodeURIComponent(bn) + '/contact', {}, tok);
  const g = await req('POST', '/api/groups', { name: 'تیم پارادایم' }, tok);
  const gid = g.json && g.json.group && g.json.group.id;
  await req('POST', '/api/groups/' + gid + '/members', { username: bn }, tok);
  await seedMessage(gid, tok, 'سلام! این پیام برای سنجش هم‌سانی حباب‌ها و فاصله‌هاست — ۱۴۰۵، نسخهٔ ۲۰۲۶.');
  const ch = await req('POST', '/api/groups', { name: 'کانال پارادایم', type: 'channel', username: 'p6ch' + tag }, tok);
  const cid = ch.json && ch.json.group && ch.json.group.id;
  console.log('  fixture: ' + [A.json.ok, B.json.ok, !!gid, !!cid].join(' / ') + '\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const init = async (opts) => {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.addInitScript(([t, m]) => {
      try {
        localStorage.setItem('ft_token', t);
        localStorage.setItem('ft_me', JSON.stringify(m));
        localStorage.setItem('ft_me_ts', String(Date.now()));
        localStorage.setItem('vx_theme', 'night');
        localStorage.setItem('vx_pwa_dismissed', '1');
      } catch (e) {}
    }, [tok, me]);
    await page.addInitScript(INSTRUMENT);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 400 * 1024, uploadThroughput: 400 * 1024 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(BASE + '/app', { waitUntil: 'load' });
    await page.waitForSelector('#app:not(.hidden)', { timeout: 25000 });
    await page.waitForTimeout(1600);
    return { ctx, page, cdp };
  };

  const iphone = await init({ ...devices['iPhone 13'], locale: 'fa-IR' });
  const p = iphone.page;

  /* ── 1. DM stays open; Settings is not ejected by a popstate echo ───────── */
  await p.evaluate((gid) => window.openRoom('group:' + gid), gid);
  await p.waitForTimeout(500);
  await p.evaluate((gid) => window.openRoom('group:' + gid), gid);
  await p.waitForTimeout(400);
  await p.evaluate(() => window.switchNav('settings'));
  await p.waitForTimeout(500);
  const beforeRoom = await p.evaluate(() => ({ nav: state.nav, room: state.room, hasBody: !!document.querySelector('.view-body .settings-main') }));
  /* The deployed build cleared the room whenever a popstate carried no room;
     a same-URL echo is exactly that event. */
  await p.evaluate(() => { history.replaceState(history.state, '', location.href); window.dispatchEvent(new PopStateEvent('popstate', { state: history.state })); });
  await p.waitForTimeout(500);
  const afterRoom = await p.evaluate(() => ({ nav: state.nav, room: state.room, hasBody: !!document.querySelector('.view-body .settings-main'), view: document.querySelector('#view-host') && document.querySelector('#view-host').dataset.view }));
  rec('dm-popstate-echo', afterRoom.nav === 'settings' && afterRoom.room === beforeRoom.room && afterRoom.hasBody && afterRoom.view === 'settings', { before: beforeRoom, after: afterRoom });

  /* ── 2. remote settings write: no view rebuild, no scroll jump ──────────── */
  await p.evaluate(() => window.settingsNavigate('general'));
  await p.waitForTimeout(500);
  await p.evaluate(() => { const v = document.querySelector('.view-body'); if (v) v.scrollTop = 120; });
  await p.waitForTimeout(250);
  const pre = await p.evaluate(() => ({ rebuilds: window.__P6.viewRebuilds, listBuilds: window.__P6.listBuilds, scroll: (document.querySelector('.view-body') || {}).scrollTop, enter: (document.querySelector('#gen-enter') || {}).checked }));
  /* A remote device: same account, plain HTTP write with its own clientId.
     Settings patches are nested objects, exactly what VXSettings.flush sends. */
  const remote = await req('POST', '/api/profile/settings', { settings: { chat: { enterToSend: false } }, clientId: 'remote-' + Date.now(), rev: 999 }, tok);
  await p.waitForTimeout(1400);
  const post = await p.evaluate(() => ({
    rebuilds: window.__P6.viewRebuilds, listBuilds: window.__P6.listBuilds,
    scroll: (document.querySelector('.view-body') || {}).scrollTop,
    enter: (document.querySelector('#gen-enter') || {}).checked,
    nav: state.nav, view: document.querySelector('#view-host') && document.querySelector('#view-host').dataset.view,
    roomNull: window.__P6.roomNull.length,
  }));
  rec('settings-remote-write', remote.status === 200 && post.enter === false && post.nav === 'settings' && post.scroll === pre.scroll, { status: remote.status, pre, post });
  rec('settings-scroll-kept', Math.abs((post.scroll || 0) - (pre.scroll || 0)) <= 4, { pre: pre.scroll, post: post.scroll });

  /* ── 3. own echo is ignored (no rebuild for your own write) ─────────────── */
  const preOwn = await p.evaluate(() => window.__P6.viewRebuilds);
  await p.evaluate(() => { try { VXSettings.set('privacy.lastSeen', 'contacts'); VXSettings.flush(); } catch (e) {} });
  await p.waitForTimeout(1200);
  const postOwn = await p.evaluate(() => window.__P6.viewRebuilds);
  rec('settings-own-echo', postOwn === preOwn, { before: preOwn, after: postOwn });

  /* ── 4. socket killed mid-chat: stay in the room ────────────────────────── */
  await p.evaluate((gid) => window.openRoom('group:' + gid), gid);
  await p.waitForTimeout(700);
  await p.evaluate(() => { window.__P6.roomNull.length = 0; try { state.ws.close(); } catch (e) {} });
  await p.waitForTimeout(6000);
  const afterKill = await p.evaluate(() => ({
    room: state.room, view: (document.querySelector('#view-host') || {}).dataset && document.querySelector('#view-host').dataset.view,
    roomNull: window.__P6.roomNull.length, chatOpen: document.querySelector('#conversation').classList.contains('chat-open'),
    listBuilds: window.__P6.listBuilds,
  }));
  rec('ws-kill-mid-chat', !!afterKill.room && afterKill.roomNull === 0, afterKill);

  /* ── 5. service worker update inside a chat: never a silent reload ──────── */
  await p.evaluate(() => { const ci = document.querySelector('#composer-input'); if (ci) { ci.value = 'پیش‌نویس'; ci.dispatchEvent(new Event('input', { bubbles: true })); } });
  await p.waitForTimeout(300);
  const beforeUrl = p.url();
  await p.evaluate(() => { try { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); } catch (e) { window.__p6sw = String(e); } });
  await p.waitForTimeout(1200);
  const swState = await p.evaluate(() => ({ busy: window.VXUpdateBusy ? window.VXUpdateBusy() : null, toast: !!document.getElementById('vx-update-toast'), err: window.__p6sw || null }));
  rec('sw-update-in-chat', p.url() === beforeUrl, { beforeUrl, afterUrl: p.url(), ...swState });

  /* ── 6. second context, same account: the socket takeover must not eject ── */
  const roomBeforeTakeover = await p.evaluate(() => state.room);
  const pixel = await init({ ...devices['Pixel 7'], locale: 'fa-IR' });
  await pixel.page.evaluate(() => window.switchNav('settings'));
  await p.waitForTimeout(4000);
  const afterTakeover = await p.evaluate(() => ({ room: state.room, roomNull: window.__P6.roomNull.length, view: (document.querySelector('#view-host') || {}).dataset && document.querySelector('#view-host').dataset.view, hasMsgs: document.querySelectorAll('#messages .msg').length }));
  rec('second-device-takeover', afterTakeover.roomNull === 0 && afterTakeover.room === roomBeforeTakeover, { roomBeforeTakeover, afterTakeover });
  await pixel.ctx.close();

  /* ── 7. list scroll survives a reconnect ────────────────────────────────── */
  const listPre = await p.evaluate(() => {
    window.switchNav('chats');
    const w = document.querySelector('#cl-items');
    if (w) w.scrollTop = 40;
    return { top: w ? w.scrollTop : null, scrollable: w ? w.scrollHeight > w.clientHeight : false };
  });
  await p.evaluate(() => { try { state.ws.close(); } catch (e) {} });
  await p.waitForTimeout(5000);
  const listPost = await p.evaluate(() => ({ top: (document.querySelector('#cl-items') || {}).scrollTop }));
  rec('list-scroll-on-reconnect', listPost.top === listPre.top, { pre: listPre, post: listPost });

  const counters = await p.evaluate(() => ({ roomNull: window.__P6.roomNull, viewRebuilds: window.__P6.viewRebuilds, listBuilds: window.__P6.listBuilds }));
  console.log('\n  counters ' + JSON.stringify({ viewRebuilds: counters.viewRebuilds, listBuilds: counters.listBuilds, roomNull: counters.roomNull.length }));
  if (counters.roomNull.length) for (const s of counters.roomNull.slice(0, 4)) console.log('   · ' + s);

  await p.screenshot({ path: path.join(OUT, LABEL + '-390-settings.png') });
  await iphone.ctx.close(); await browser.close(); proc.kill();
  const bad = results.filter(r => !r.ok);
  console.log('\n  ' + (results.length - bad.length) + '/' + results.length + ' scenarios held');
  fs.writeFileSync(path.join(OUT, LABEL + '.json'), JSON.stringify({ label: LABEL, results }, null, 2));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
