'use strict';
/* Phase 2 gate — one menu surface everywhere.
   Usage: node scripts/verify-menus.js
   Exits non-zero if any menu breaks the contract in docs/parity/shell.spec.md:

     - every menu/sheet is a VXMenu (a .vx-menu node), never a legacy popover
     - popover >= 700px, bottom sheet < 700px (grabber + 28px top radius)
     - the surface is L3 glass: blur(24px) saturate(1.4), 1px hairline, 20px radius
     - 44px items, no per-item borders, icon at the inline start, label start-aligned
     - the menu box always ends inside the viewport, and when it scrolls the cut
       lands between rows rather than through one
     - Escape / arrows / focus trap, aria roles
     - no floating pill at >= 700px, no horizontal overflow
     - header controls never overlap the pane title
     - screenshots of every open menu at every viewport (night + day, RTL)

   The LTR pass asserts the same geometry without writing screenshots. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('../node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VX_MENU_PORT || 3566);
const DB = path.join(ROOT, '.tmp-verify-menus-' + PORT + '.json');
const SHOTS = path.join(ROOT, 'screenshots', 'phase2-menus');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWPORTS = [
  { w: 390, h: 844, n: '390x844', mobile: true },
  { w: 768, h: 1024, n: '768x1024' },
  { w: 1024, h: 768, n: '1024x768' },
  { w: 1280, h: 800, n: '1280x800' },
  { w: 1440, h: 900, n: '1440x900' },
  { w: 1920, h: 1080, n: '1920x1080' },
];

const LEGACY_SELECTOR = '.ctx-menu, .msg-ctx, .msg-sheet, .ctx-scrim, .attach-pop, .av-pop, .pencil-menu, .vx-more-menu';
const BANNED_IN_SOURCE = /['"`][^'"`]*?\.(ctx-menu|msg-ctx|msg-sheet|ctx-scrim|attach-pop|av-pop|pencil-menu|vx-more-menu)\b/;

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

/* ── server helpers ────────────────────────────────────────────────────── */
/* Messages have no REST endpoint: they are created over the chat socket. */
function seedMessages(token, roomId, texts) {
  const WebSocket = require('ws');
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); try { sock.close(); } catch (e) {} resolve(r); };
    const sock = new WebSocket('ws://127.0.0.1:' + PORT, { headers: { Origin: 'http://127.0.0.1:' + PORT } });
    const timer = setTimeout(() => finish({ ok: false, error: 'socket timeout' }), 20000);
    let sent = 0;
    sock.on('open', () => sock.send(JSON.stringify({ type: 'auth', token })));
    sock.on('message', (buf) => {
      let d = {}; try { d = JSON.parse(buf.toString()); } catch (e) { return; }
      if (d.type === 'auth-failed') return finish({ ok: false, error: 'auth failed' });
      if (d.type === 'error') return finish({ ok: false, error: d.text || 'socket error' });
      if (d.type !== 'ready') return;
      const next = () => {
        if (sent >= texts.length) return setTimeout(() => finish({ ok: true }), 250);
        sock.send(JSON.stringify({ type: 'message', roomId, kind: 'text', content: texts[sent++] }));
        setTimeout(next, 150);
      };
      next();
    });
    sock.on('error', (e) => finish({ ok: false, error: String(e && e.message || e) }));
  });
}

/* The avatar row opens a picker instead of a menu when the account has no photo. */
async function setAvatar(token) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), 'avatar.png');
  try {
    const r = await fetch('http://127.0.0.1:' + PORT + '/api/profile/avatar', { method: 'POST', body: fd, headers: { Authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.avatar) return j.avatar;
    console.error('avatar upload:', r.status, JSON.stringify(j));
  } catch (e) { console.error('avatar upload:', e); }
  return '';
}

/* ── 1. source gate: no file may build a legacy menu again ─────────────── */
function sourceGate() {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (/node_modules|uploads|emoji-effects|vendor|\.git/.test(e.name)) continue;
        walk(p);
      } else if (/\.(js|html)$/.test(e.name)) {
        const rel = path.relative(ROOT, p);
        // menu.js documents the legacy names in its header comment; app builds nothing.
        const src = fs.readFileSync(p, 'utf8');
        src.split('\n').forEach((line, i) => {
          if (BANNED_IN_SOURCE.test(line)) hits.push(rel + ':' + (i + 1) + '  ' + line.trim().slice(0, 110));
        });
      }
    }
  };
  walk(path.join(ROOT, 'public'));
  return hits;
}

/* ── 2. in-page audit ──────────────────────────────────────────────────── */
const INSPECT = () => {
  const m = document.querySelector('.vx-menu');
  if (!m) return { none: true, legacy: !!document.querySelector('.ctx-menu, .msg-ctx, .msg-sheet, .ctx-scrim, .attach-pop, .av-pop, .pencil-menu, .vx-more-menu') };
  const r = m.getBoundingClientRect();
  const cs = getComputedStyle(m);
  const items = Array.from(m.querySelectorAll('.vx-menu-item'));
  const first = items.find((n) => n.offsetParent !== null) || null;
  const ic = first && first.querySelector('.vx-menu-ic .icon, .vx-menu-ic svg');
  const lb = first && first.querySelector('.vx-menu-lb');
  const ir = ic ? ic.getBoundingClientRect() : null;
  const lr = lb ? lb.getBoundingClientRect() : null;
  const dir = String(document.documentElement.dir || 'rtl').toLowerCase();
  const C = m.clientHeight;
  const scrollable = m.scrollHeight > C + 8;
  let cutOk = true;
  if (scrollable) {
    const kids = Array.from(m.querySelectorAll('.vx-menu-head, .vx-menu-reac, .vx-menu-group, .vx-menu-sep'));
    cutOk = !kids.some((k) => k.offsetHeight && k.offsetTop < C && k.offsetTop + k.offsetHeight > C + 2);
  }
  const fcs = first ? getComputedStyle(first) : null;
  const lbcs = lb ? getComputedStyle(lb) : null;
  return {
    id: m.dataset.vxMenu || '(none)',
    cls: m.className,
    role: m.getAttribute('role'),
    modal: m.getAttribute('aria-modal'),
    x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    bottom: Math.round(r.bottom), right: Math.round(r.right),
    vw: innerWidth, vh: innerHeight,
    inView: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    bg: cs.backgroundColor,
    blur: cs.backdropFilter || cs.webkitBackdropFilter || '',
    border: parseFloat(cs.borderTopWidth || '0'),
    radius: parseFloat(cs.borderTopLeftRadius || '0'),
    itemH: first ? Math.round(first.getBoundingClientRect().height) : null,
    itemBorder: fcs ? parseFloat(fcs.borderTopWidth || '0') : null,
    itemBorderSide: fcs ? parseFloat(fcs.borderInlineStartWidth || fcs.borderLeftWidth || '0') : null,
    labelAlign: lbcs ? lbcs.textAlign : null,
    iconSide: (ir && lr) ? ((dir === 'rtl' ? ir.left > lr.left : ir.left < lr.left) ? 'start' : 'end') : null,
    dir,
    sheet: m.classList.contains('vx-menu-sheet'),
    pop: m.classList.contains('vx-menu-pop'),
    scrim: !!document.querySelector('.vx-menu-scrim'),
    grabber: (() => { const b = getComputedStyle(m, '::before'); return parseFloat(b.height || '0'); })(),
    itemCount: items.length,
    customBody: !!m.querySelector('.vx-menu-body'),
    scrollable, cutOk, legacy: !!document.querySelector('.ctx-menu, .msg-ctx, .msg-sheet, .ctx-scrim, .attach-pop, .av-pop, .pencil-menu, .vx-more-menu'),
    focusInside: !!(document.activeElement && (m === document.activeElement || m.contains(document.activeElement))),
    firstFocusable: !!(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('vx-menu-item')),
  };
};

const HEADERS = () => {
  const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
  const overlap = (a, b) => !!(a && b && a.x < b.right - 0.5 && a.right > b.x + 0.5 && a.y < b.bottom - 0.5 && a.bottom > b.y + 0.5);
  const pill = box('#command-dock') || box('.vx-pill');
  const pillCs = (() => { const p = document.querySelector('#command-dock') || document.querySelector('.vx-pill'); return p ? getComputedStyle(p) : null; })();
  const pairs = [];
  const convTitle = box('.conv-head .conv-title-pill');
  const convActions = box('.conv-head .head-actions');
  pairs.push(['conv-head', convTitle, convActions]);
  const clTitle = box('#chat-list-column .cl-title');
  const clNew = box('#cl-new');
  const clEdit = box('#cl-edit') || box('#chat-list-column .cl-edit');
  pairs.push(['cl-head:new', clTitle, clNew]);
  pairs.push(['cl-head:edit', clTitle, clEdit]);
  const vTitle = box('#view-host > .view-head .tg-head-title');
  const vActions = box('#view-host > .view-head .vxs-actions') || box('#view-host > .view-head .head-actions');
  pairs.push(['view-head', vTitle, vActions]);
  const infoTitle = box('.vx-info-topbar .vx-topbar-title, .vx-info-topbar h2, .vx-info-topbar .nm');
  const infoActions = box('.vx-info-topbar [data-act="close"]');
  pairs.push(['info-topbar', infoTitle, infoActions]);
  return {
    overflowX: document.documentElement.scrollWidth - innerWidth,
    innerW: innerWidth,
    pill: pillCs ? { w: pill ? pill.w : 0, h: pill ? pill.h : 0, display: pillCs.display } : null,
    overlaps: pairs.filter(([, a, b]) => overlap(a, b)).map(([n]) => n),
    dir: document.documentElement.dir,
  };
};

/* ── 3. openers (each leaves exactly one VXMenu open) ──────────────────── */
function OPENERS_FN() {
  return {
  msgctx: (a) => {
    const b = document.querySelector('#messages .msg .bubble');
    if (!b) return 'no bubble';
    const r = b.getBoundingClientRect();
    b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + Math.min(30, r.width / 2), clientY: r.top + 10, button: 2 }));
  },
  sendMenu: () => { if (window.openSendMenu) window.openSendMenu(); else return 'no openSendMenu'; },
  attach: () => { if (window.openAttachPop) window.openAttachPop(); else return 'no openAttachPop'; },
  translate: (a) => { if (window.openAutoTranslatePicker) window.openAutoTranslatePicker(a.rid); else return 'no translate'; },
  forward: () => {
    const b = document.querySelector('#messages .msg .bubble');
    if (!b || !b.dataset.id) return 'no message id';
    window.openForward([b.dataset.id]);
  },
  pencil: () => { const b = document.getElementById('nav-pencil'); if (!b) return 'no #nav-pencil'; b.dispatchEvent(new MouseEvent('click', { bubbles: true })); },
  chatrow: () => {
    const r = document.querySelector('#cl-items .chat-item');
    if (!r) return 'no chat row';
    const rect = r.getBoundingClientRect();
    r.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: rect.left + 40, clientY: rect.top + 20 }));
  },
  contact: () => {
    const r = document.querySelector('#view-host .tg-contact-item');
    if (!r) return 'no contact row';
    r.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 200 }));
  },
  profileMore: () => {
    const b = document.querySelector('#view-host [data-act="more"], .prof-bar [data-act="more"], .prof-hero [data-act="more"]');
    if (!b) return 'no profile more button';
    b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  },
  avatar: () => {
    const b = document.getElementById('pe-avatar-btn');
    if (!b) return 'no #pe-avatar-btn';
    b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  },
  groupMore: () => {
    const b = document.querySelector('.vx-info-panel [data-act="more"], .vx-info-topbar [data-act="more"], .vx-action-card[data-act="more"]');
    if (!b) return 'no group more button';
    b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  },
  folder: () => {
    const b = document.querySelector('.vx-info-panel [data-act="more"], .vx-info-topbar [data-act="more"], .vx-action-card[data-act="more"]');
    if (!b) return 'no group more button';
    b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return new Promise((resolve) => setTimeout(() => {
      const row = Array.from(document.querySelectorAll('.vx-menu .vx-menu-item')).find((n) => (n.textContent || '').indexOf('پوشه') >= 0);
      if (!row) return resolve('no folder row');
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      resolve();
    }, 220));
  },
  };
}

/* ── 4. run ────────────────────────────────────────────────────────────── */
(async () => {
  const failures = [];
  const notes = [];
  const fail = (where, msg) => failures.push(where + ': ' + msg);
  const check = (where, cond, msg) => { if (!cond) fail(where, msg); };

  const grep = sourceGate();
  if (grep.length) grep.forEach((h) => fail('source-grep', 'legacy menu class ' + h));
  else notes.push('source grep: 0 legacy menu classes in public/**/*.{js,html}');

  fs.rmSync(DB, { force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '1e7', AUTH_RATE_LIMIT_MAX: '1e7' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let buf = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    child.stdout.on('data', (d) => { buf += d.toString(); if (buf.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(); } });
    child.on('error', reject);
  });

  const stamp = Date.now().toString(36).slice(-5);
  const me = (await req('POST', '/api/register', { username: 'ms' + stamp, password: 'Test12345!', displayName: 'علی رضایی' })).json;
  const other = (await req('POST', '/api/register', { username: 'mb' + stamp, password: 'Test12345!', displayName: 'سارا محمدی' })).json;
  const gr = (await req('POST', '/api/groups', { name: 'گروه دوستان', type: 'group' }, me.token)).json;
  await req('POST', '/api/groups/' + gr.group.id + '/members', { username: other.me.username }, me.token);
  const rid = 'group:' + gr.group.id;
  const seeded = await seedMessages(me.token, rid, ['سلام، این یک پیام تستی است', 'پیام دوم برای منوی پیام', 'یک پیام سوم کمی طولانی‌تر']);
  if (!seeded.ok) fail('seed', 'messages: ' + seeded.error);
  await req('PATCH', '/api/user/' + other.me.username + '/contact', {}, me.token);
  const av = await setAvatar(me.token);
  if (!av) fail('seed', 'avatar upload failed (the avatar menu only opens for a user with a photo)');
  const meSeed = Object.assign({}, me.me, av ? { avatar: av } : {});

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let runs = 0, menuCount = 0, shotCount = 0;

  for (const vp of VIEWPORTS) {
    for (const [pref, theme] of [['dark', 'night'], ['light', 'day']]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.w < 800 ? 2 : 1,
        isMobile: !!vp.mobile, hasTouch: !!vp.mobile, locale: 'fa-IR', colorScheme: pref,
      });
      await ctx.addInitScript((o) => {
        localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m));
        localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', o.pref);
        localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1');
        localStorage.setItem('vx_contacts_' + o.m.username, JSON.stringify({ [o.other.username]: o.other.displayName }));
        try { navigator.serviceWorker.register = () => Promise.reject(0); } catch (e) {}
      }, { t: me.token, m: meSeed, pref, other: { username: other.me.username, displayName: other.me.displayName } });
      await ctx.addInitScript('window.__vxOpeners = (' + OPENERS_FN.toString() + ')();');

      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
      await wait(2000);
      await page.evaluate((r) => window.openRoom(r), rid);
      await wait(1400);

      for (const dir of ['rtl', 'ltr']) {
        await page.evaluate((d) => document.documentElement.setAttribute('dir', d), dir);
        await wait(300);
        runs += 1;
        const where = theme + '/' + vp.n + '/' + dir;

        const H = await page.evaluate(HEADERS);
        check(where, H.overflowX <= 1, 'horizontal overflow ' + H.overflowX + 'px');
        check(where, H.overlaps.length === 0, 'header control overlap: ' + H.overlaps.join(','));
        if (vp.w >= 700) {
          check(where, !H.pill || H.pill.display === 'none' || (H.pill.w === 0 && H.pill.h === 0), 'floating pill rendered at >=700: ' + JSON.stringify(H.pill));
        }

        const plan = [
          { at: 'room', menu: 'msgctx', expectSheet: vp.w < 700 },
          { at: 'room', menu: 'sendMenu', expectSheet: vp.w < 700 },
          { at: 'room', menu: 'attach', expectSheet: vp.w < 700 },
          { at: 'room', menu: 'translate', expectSheet: vp.w < 700 },
          { at: 'room', menu: 'forward', expectSheet: vp.w < 700 },
          { at: 'chats', menu: 'pencil', expectSheet: vp.w < 700 },
          { at: 'chats', menu: 'chatrow', expectSheet: vp.w < 700 },
          { at: 'contacts', menu: 'contact', expectSheet: vp.w < 700 },
          { at: 'profile', menu: 'profileMore', expectSheet: vp.w < 700 },
          { at: 'settings-profile', menu: 'avatar', expectSheet: vp.w < 700 },
          { at: 'group-info', menu: 'groupMore', expectSheet: vp.w < 700 },
          { at: 'group-info', menu: 'folder', expectSheet: vp.w < 700 },
        ];

        /* screens once per direction; each opener runs after its setup */
        const setup = {
          room: async () => { await page.evaluate((r) => window.openRoom(r), rid); await wait(700); },
          chats: async () => { await page.evaluate(() => window.switchNav('chats')); await wait(500); },
          contacts: async () => { await page.evaluate(() => window.switchNav('contacts')); await wait(800); },
          profile: async () => { await page.evaluate(() => window.openOwnProfile()); await wait(900); },
          'settings-profile': async () => {
            await page.evaluate(() => { window.switchNav('settings'); if (window.settingsNavigate) window.settingsNavigate('profile-edit'); });
            await wait(1000);
          },
          'group-info': async () => {
            await page.evaluate((r) => window.VXGroupInfo.open(r), rid);
            await wait(1000);
          },
        };

        let lastAt = null;
        for (const step of plan) {
          const at = step.at;
          if (at !== lastAt) {
            await page.evaluate(() => { try { if (window.VXMenu) VXMenu.close(); } catch (e) {} });
            await wait(150);
            const s = await setup[at]();
            if (typeof s === 'string' && s) { fail(where + '/' + step.menu, 'setup: ' + s); lastAt = at; continue; }
            lastAt = at;
          }
          const res = await page.evaluate((a) => {
            const fn = window.__vxOpeners[a.name];
            return fn ? (fn(a) || null) : 'missing opener';
          }, { name: step.menu, rid });
          if (typeof res === 'string' && res) { fail(where + '/' + step.menu, 'opener: ' + res); continue; }
          await wait(320);
          const m = await page.evaluate(INSPECT);
          menuCount += 1;
          const w = where + '/' + step.menu;

          if (m.none) { fail(w, 'no .vx-menu opened'); continue; }
          check(w, m.legacy === false, 'legacy menu DOM present');
          check(w, m.role === (step.expectSheet ? 'dialog' : 'menu'), 'aria role ' + m.role + ' (sheet=' + step.expectSheet + ')');
          check(w, m.sheet === step.expectSheet, 'surface ' + (m.sheet ? 'sheet' : 'popover') + ' at ' + vp.w + 'px');
          check(w, step.expectSheet ? m.pop === false : m.pop === true, 'surface class mismatch');
          check(w, step.expectSheet ? m.scrim === true : m.scrim === false, 'scrim only on sheets');
          check(w, m.inView, 'menu outside viewport: ' + m.x + ',' + m.y + ' ' + m.w + 'x' + m.h + ' (vw ' + m.vw + ', vh ' + m.vh + ', bottom ' + m.bottom + ')');
          check(w, m.cutOk, 'menu cuts through a row');
          check(w, m.blur.toLowerCase().indexOf('blur(24px)') >= 0, 'missing blur(24px): ' + m.blur);
          check(w, /saturate\(1\.4\)/.test(m.blur), 'missing saturate(1.4): ' + m.blur);
          check(w, m.border >= 0.9 && m.border <= 1.1, 'hairline border ' + m.border + 'px');
          check(w, step.expectSheet ? Math.abs(m.radius - 28) <= 0.6 : Math.abs(m.radius - 20) <= 0.6, 'radius ' + m.radius);
          check(w, step.expectSheet ? m.grabber >= 3 : true, 'sheet grabber missing');
          check(w, m.itemCount > 0 || m.customBody, 'menu has no items');
          if (m.itemCount > 0) {
            check(w, m.itemH >= 42 && m.itemH <= 46, 'item height ' + m.itemH + ' != 44');
            check(w, m.itemBorder === 0 && m.itemBorderSide === 0, 'per-item border ' + m.itemBorder);
            check(w, m.labelAlign === 'start', 'label text-align ' + m.labelAlign);
            check(w, m.iconSide === 'start', 'icon not at inline-start (' + m.iconSide + ')');
          }
          check(w, m.focusInside, 'focus not trapped inside the menu');

          if (dir === 'rtl') {
            const dirName = path.join(SHOTS, vp.n + '-' + theme);
            fs.mkdirSync(dirName, { recursive: true });
            await page.screenshot({ path: path.join(dirName, step.menu + '.png') });
            shotCount += 1;
          }

          /* keyboard contract on every viewport, once per direction */
          if (step.menu === 'msgctx') {
            const kb = await page.evaluate(() => {
              const before = document.activeElement;
              const target = document.activeElement || document.body;
              const send = (k) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
              const firstWasTrapped = !!(before && before.closest && before.closest('.vx-menu'));
              send('ArrowDown');
              const after = document.activeElement;
              const inItems = !!(after && after !== before && after.closest && after.closest('.vx-menu'));
              send('Escape');
              return { inItems, firstWasTrapped };
            });
            check(w, kb.firstWasTrapped, 'focus escaped before arrow navigation');
            check(w, kb.inItems, 'ArrowDown did not move focus to a menu item');
            await wait(260);
            const gone = await page.evaluate(() => !document.querySelector('.vx-menu'));
            check(w, gone, 'Escape did not close the menu');
          } else {
            await page.evaluate(() => { try { VXMenu.close(); } catch (e) {} });
            await wait(160);
          }
        }

        if (dir === 'ltr') {
          /* leave the page on the RTL default for the next run */
          await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
          await page.evaluate(() => { try { VXMenu.close(); } catch (e) {} });
        }
        if (pageErrors.length) fail(where, 'page errors: ' + pageErrors.slice(0, 2).join(' | '));
      }
      await ctx.close();
    }
  }

  await browser.close();
  try { child.kill(); } catch (e) {}
  fs.rmSync(DB, { force: true });

  if (failures.length) {
    console.error('MENU VERIFY FAILED — ' + failures.length + ' issue(s) across ' + runs + ' runs, ' + menuCount + ' menu opens');
    failures.slice(0, 60).forEach((f) => console.error(' - ' + f));
    if (failures.length > 60) console.error(' … ' + (failures.length - 60) + ' more');
    process.exit(1);
  }
  notes.forEach((n) => console.log(n));
  console.log('MENU VERIFY PASSED — ' + runs + ' runs, ' + menuCount + ' menu opens, ' + shotCount + ' screenshots');
  console.log('screenshots: screenshots/phase2-menus/<viewport>-<theme>/<menu>.png');
})().catch((e) => { console.error(e); process.exit(1); });
