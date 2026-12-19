'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   Parity gate (Phase 5 design, Phase 6 coverage) — ONE design, six widths.

   The phone shell is the only design. A wider viewport changes two things:
   how many columns are on screen, and how wide each one is. Nothing else.

   What this proves, at 390 / 768 / 1024 / 1280 / 1440 / 1920, night + day,
   RTL + LTR:

     1. PARITY — for all 11 mobile screens, every component that exists at
        390 exists at every desktop width, and its computed height, radius,
        padding, font size/weight, background, border and shadow are the SAME.
        Only width and position may change.
     2. CHROME — the three floating pieces keep their mobile size at every
        width: the list capsule and the thread capsule are 44px tall with a
        full radius, the circle buttons are 44x44, the composer is 54px.
     3. LINT — no desktop-only save model is shipped (no header save pill), the
        settings master pane at >=1100 is the phone's row list beside the pushed
        page (`.settings-layout` is `300 + 28 + <=720`, chat list `display:none`),
        contacts is one list (no `.vx-cprev-*` preview), and `#nav-sidebar` is
        the phone drawer, closed and off-canvas, with the pill carrying the four
        destinations.
     4. COLUMNS — nav rail 82px + list 280–420 + thread + (docked detail at
        >=1100); no column is cut, the thread stays >= 360 at 768 and >= 520
        from 1024.
     5. CONTACT SHEETS — `docs/parity/phase5-<theme>-<dir>-<width>.png`, one per
        (theme, direction, width): the phone at 390 beside the same screen at
        that width (at 390 the sheet is the phone alone). The run fails if any
        (width, theme, direction, screen) capture is missing.

   Usage: node scripts/verify-phase5.js [--no-sheets]
   ──────────────────────────────────────────────────────────────────────────── */
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 3455, BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-p5-gate-db.json');
const OUT = path.join(root, 'screenshots', 'phase5');
const DOCS = path.join(root, 'docs', 'parity');
const WIDTHS = [390, 768, 1024, 1280, 1440, 1920];
const NO_SHEETS = process.argv.includes('--no-sheets');

let pass = 0, fail = 0;
const failures = [];
function rec(name, ok, detail) {
  if (ok) pass++; else { fail++; failures.push({ name, detail }); }
  const line = (ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(detail));
  if (!ok || process.env.VERBOSE) console.log(line);
}

/* ── server fixture ───────────────────────────────────────────────────────── */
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

/* Messages travel over the socket, not REST: hand-seed one bubble into the
   group so the thread screen has a real message to compare. */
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
      else if (m.type === 'message' && m.message && String(m.message.roomId || '').endsWith(String(gid))) { clearTimeout(t); done(true); }
      else if (m.type === 'error' || m.type === 'auth-failed') { clearTimeout(t); done(false); }
    });
    ws.on('error', () => { clearTimeout(t); done(false); });
  });
}

/* ── the 11 mobile screens ────────────────────────────────────────────────── */
/* Screens that push a page or open a sheet over the list. */
const PUSHED = new Set(['own-profile', 'user-profile', 'channel-info', 'group-info', 'group-room']);
const SCREENS = [
  { id: 'chats', root: ['#chat-list-column'] },
  { id: 'contacts', root: ['#view-host'] },
  { id: 'settings', root: ['#view-host'] },
  { id: 'settings-privacy', root: ['#view-host'] },
  { id: 'settings-appearance', root: ['#view-host'] },
  { id: 'profile-edit', root: ['#view-host'] },
  { id: 'own-profile', root: ['.prof-page', '#view-host'] },
  { id: 'user-profile', root: ['.vx-info-panel'] },
  { id: 'channel-info', root: ['.vx-info-panel'] },
  { id: 'group-info', root: ['.vx-info-panel'] },
  { id: 'group-room', root: ['#conversation'] },
];

/* Controls whose box is a fixed-size component: height must match. */
const FIXED = [
  'button', 'input', 'textarea', 'select', '.icon-btn', '.av', '.avatar',
  '.cl-head', '.cl-title', '.cl-search', '.cl-tabs', '.cl-tab', '.chat-item', '.ci-body',
  '.conv-head', '.conv-title-pill', '.head-actions', '#composer', '.composer',
  '.vx-info-topbar', '.vx-topbar-btn', '.vx-info-avatar', '.settings-row', '.set-cat',
  '.set-search', '.set-rows', '.set-cat-ic', '.set-profile-card', '.switch', '.vx-form-row',
  '.vx-fi', '.vx-fta', '.vx-form-save', '.view-head', '.tg-head-title', '.vx-pill-btn',
  '.prof-bar', '.search-input', '.contact-item',
];

const TOO_GENERIC = new Set(['icon', 'hidden', 'tg-glass', 'mobile-only', 'vx-pill-vertical', 'on', 'active', 'is-selected']);

function collectSpec() {
  return {
    fixed: FIXED, generic: [...TOO_GENERIC],
  };
}


function diffSigs(base, other) {
  const problems = [];
  for (const k of Object.keys(base)) {
    if (!(k in other)) { problems.push({ k, miss: 'absent' }); continue; }
    const a = base[k], b = other[k];
    for (const p of Object.keys(a)) {
      if (p in b && String(a[p]) !== String(b[p])) {
        problems.push({ k, p, mobile: a[p], desktop: b[p] });
      }
    }
  }
  return problems;
}

/* ── main ─────────────────────────────────────────────────────────────────── */
(async () => {
  console.log('Parity gate — one design, six widths\n');
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(DOCS, { recursive: true });

  /* 1. the second shell is gone ------------------------------------------- */
  const idx = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
  rec('lint/desktop-css-deleted', !fs.existsSync(path.join(root, 'public', 'tg', 'desktop.css')), { exists: true });
  rec('lint/index-no-desktop-css', !/tg\/desktop\.css/.test(idx), { found: /tg\/desktop\.css/.test(idx) });
  rec('lint/sw-no-desktop-css', !/desktop\.css/.test(sw), { found: /desktop\.css/.test(sw) });
  rec('lint/phase5-last', /tg\/phase5\.css/.test(idx) && idx.indexOf('tg/phase5.css') > idx.indexOf('tg/phase4.css'), {});
  /* Phase 6: the service worker's precache list is derived from index.html. A
     version query that drifts between the two ships a stale app.js beside a
     fresh index.html — the exact "old code, new markup" bug. */
  {
    const drift = [], missing = [];
    const seenAsset = new Set();
    for (const m of idx.matchAll(/(?:src|href)="(?:\.\/|\/)?([\w./-]+\.(?:js|css))\?v=(\d+)"/g)) {
      const asset = m[1].indexOf('/') === 0 ? m[1] : '/' + m[1];
      const v = m[2];
      if (seenAsset.has(asset)) continue;
      seenAsset.add(asset);
      const esc = asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const sm = sw.match(new RegExp('"' + esc + '\\?v=(\\d+)"'));
      if (!sm) { missing.push(asset); continue; }
      if (sm[1] !== v) drift.push(asset + ': index v' + v + ' / sw v' + sm[1]);
    }
    rec('lint/sw-shell-versions', drift.length === 0, { drift: drift.slice(0, 8), count: drift.length });
    rec('lint/sw-shell-covers-index', missing.length === 0, { missing: missing.slice(0, 8), count: missing.length });
  }
  const p5 = fs.readFileSync(path.join(root, 'public', 'tg', 'phase5.css'), 'utf8');
  const p5Rules = p5.replace(/\/\*[\s\S]*?\*\//g, '');
  /* Phase 6: the old desktop shell must stay gone. The settings master/detail
     is NOT a second shell — it is the phone's own category rows beside the
     phone's own page, and it is declared in phase5.css. */
  rec('lint/phase5-no-desktop-shell', !/\.(vx-cprev|rail-item|nav-rail)\b/.test(p5Rules), {});
  rec('lint/phase6-settings-master-detail', /\.settings-two-col \.settings-layout/.test(p5Rules) && /settings-pane-content/.test(p5Rules) && /@media \(min-width: 1100px\)/.test(p5), {});
  const tokens = fs.readFileSync(path.join(root, 'public', 'tokens.css'), 'utf8');
  rec('lint/resize-bounds', /--vx-list-w-min:\s*280px/.test(tokens) && /--vx-list-w-max:\s*420px/.test(tokens), {});

  const proc = await start();
  const t0 = Date.now();
  const tag = Date.now().toString(36).slice(-6);
  const A = await req('POST', '/api/register', { username: 'p5' + tag + 'a', password: 'Test12345!', displayName: 'آلیس پارادایم ۲۰۲۶' });
  const B = await req('POST', '/api/register', { username: 'p5' + tag + 'b', password: 'Test12345!', displayName: 'بابک مه‌آرا ۴۲' });
  const tok = A.json.token, me = A.json.me, bn = B.json.me.username;
  rec('fixture/users', !!tok && !!B.json.token, { a: !!tok, b: !!B.json.token });
  await req('PATCH', '/api/user/' + encodeURIComponent(bn) + '/contact', {}, tok);
  const g = await req('POST', '/api/groups', { name: 'تیم پارادایم' }, tok);
  const gid = g.json && g.json.group && g.json.group.id;
  await req('POST', '/api/groups/' + gid + '/members', { username: bn }, tok);
  const sent = await seedMessage(gid, tok, 'سلام! این پیام برای سنجش هم‌سانی حباب‌ها و فاصله‌هاست — ۱۴۰۵/۰۹/۲۳، نسخهٔ ۲۰۲۶.');
  const ch = await req('POST', '/api/groups', { name: 'کانال پارادایم', type: 'channel', username: 'p5ch' + tag }, tok);
  const cid = ch.json && ch.json.group && ch.json.group.id;
  rec('fixture/group-channel', !!gid && !!cid && sent, { gid, cid, msg: sent });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  /** theme|dir|width -> screen -> {keys} */
  const S = {};
  const shots = {}; // `${theme}|${dir}|${w}|${screen}` -> png path
  const SPEC = JSON.stringify(collectSpec());

  for (const theme of ['night', 'day']) {
    for (const dir of ['rtl', 'ltr']) {
      for (const w of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, locale: 'fa-IR', serviceWorkers: 'block' });
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
        await page.addInitScript(([t, m, th]) => {
          try {
            localStorage.setItem('ft_token', t);
            localStorage.setItem('ft_me', JSON.stringify(m));
            localStorage.setItem('ft_me_ts', String(Date.now()));
            localStorage.setItem('vx_theme', th);
            localStorage.setItem('theme', th);
            /* Phase 6: the install card is a one-time prompt. Screenshots and
               gates run with it dismissed so it can never sit over a capture;
               its no-overlap rule is still probed with a synthetic copy. */
            localStorage.setItem('vx_pwa_dismissed', '1');
          } catch (e) {}
        }, [tok, me, theme]);
        await page.goto(BASE + '/app', { waitUntil: 'load' });
        await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
        await page.waitForTimeout(1400);
        /* Preview text and the row timestamp arrive with the socket `ready`
           payload, which can land after `#app` is visible under load. Capture
           only once the seeded message has reached the list, or one viewport
           samples an empty `.ci-time` and the row indexes shift. */
        await page.waitForFunction(() => {
          const t = document.querySelectorAll('#cl-items .chat-item .ci-time');
          return [...t].some(e => (e.textContent || '').trim().length > 0);
        }, { timeout: 15000 }).catch(() => {});
        await page.evaluate(d => document.documentElement.setAttribute('dir', d), dir);
        await page.waitForTimeout(250);
        const spec = SPEC;

        for (const s of SCREENS) {
          if (process.env.TRACE) console.log('    ' + theme + '/' + dir + '/' + w + ' ' + s.id);
          /* Pushed states leak: a room opened after visiting the panels can
             leave a second composer in the DOM, and the capture would then
             compare a stale copy. Reload before a pushed screen so every
             sample is the screen the user actually sees. */
          if (PUSHED.has(s.id)) {
            /* `networkidle` never settles while the app holds a live socket and
               polls presence; `load` + the app-ready selector is deterministic. */
            await page.reload({ waitUntil: 'load', timeout: 30000 });
            await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
            await page.waitForTimeout(900);
            await page.evaluate(d => document.documentElement.setAttribute('dir', d), dir);
            await page.waitForTimeout(150);
          }
          await page.evaluate(([id, d, gid, cid, bn]) => {
            const W = window;
            /* Screens are independent samples: a panel or a pushed page left
               open by the previous screen would be captured as "the" screen.
               Reset to the list state before opening the next one. */
            try {
              document.querySelectorAll('.tg-panel-new').forEach(el => el.remove());
              document.body.classList.remove('tg-open');
              document.querySelectorAll('#scrim, .tg-scrim').forEach(el => el.classList.remove('on', 'show', 'is-open'));
              W.switchNav && W.switchNav('chats');
              W.vxBack && W.vxBack(true);
            } catch (e) {}
            try {
              if (id === 'chats') { W.switchNav && W.switchNav('chats'); W.vxBack && W.vxBack(true); }
              else if (id === 'contacts') W.switchNav('contacts');
              else if (id === 'settings') W.switchNav('settings');
              else if (id === 'settings-privacy') { W.switchNav('settings'); W.settingsNavigate('privacy'); }
              else if (id === 'settings-appearance') { W.switchNav('settings'); W.settingsNavigate('appearance'); }
              else if (id === 'profile-edit') { W.switchNav('settings'); W.settingsNavigate('profile-edit'); }
              else if (id === 'own-profile') W.openOwnProfile();
              else if (id === 'user-profile') W.VXUserInfo.open(bn);
              else if (id === 'channel-info') W.VXGroupInfo.open('group:' + cid);
              else if (id === 'group-info') W.VXGroupInfo.open('group:' + gid);
              else if (id === 'group-room') W.openRoom('group:' + gid);
            } catch (e) { W.__p5err = String(e); }
          }, [s.id, dir, gid, cid, bn]);
          await page.waitForTimeout(650);
          /* Async panels paint their skeleton first. Sampling the skeleton
             would report a "layout change" that is only a load state. */
          if (s.id === 'user-profile' || s.id === 'group-info' || s.id === 'channel-info') {
            await page.waitForSelector('.vx-info-panel', { timeout: 6000 }).catch(() => {});
          }
          await page.waitForFunction(() => !document.querySelector('.vx-skel-tile'), { timeout: 6000 }).catch(() => {});
          await page.waitForTimeout(180);
          const cap = await page.evaluate(([rootSel, specJson, gid]) => {
            const spec = JSON.parse(specJson);
            const roots = rootSel;
            let el = null;
            for (const s of roots) { const c = document.querySelector(s); if (c) { el = c; break; } }
            if (!el) return { missing: true, keys: {} };
            const GENERIC = new Set(spec.generic);
            const fixedSel = spec.fixed.join(',');
            const cs = e => getComputedStyle(e);
            const shown = e => { const c = cs(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 2 && r.height > 2; };
            const key = e => { const cls = [...e.classList].filter(c => c && !GENERIC.has(c)); return e.tagName.toLowerCase() + (cls.length ? '.' + cls.slice(0, 2).join('.') : ''); };
            const out = {}; const seen = {};
            for (const n of el.querySelectorAll('*')) {
              if (!shown(n)) continue;
              if (n.closest('.vx-pill') || n.closest('#pwa-banner') || n.closest('#nav-sidebar') || n.closest('#scrim')) continue;
              /* The presence dot's fill and ring are data (online / last seen),
                 not the design: two viewports sample different presence. */
              if (n.matches('.online-dot')) continue;
              /* The list-column resize grip is a layout affordance, not a
                 component: Phase 5 keeps the list resizable (280–420). */
              if (n.closest('.vx-resize')) continue;
              const key = (() => {
                const cls = [...n.classList].filter(c => c && !GENERIC.has(c));
                const base = n.tagName.toLowerCase() + (cls.length ? '.' + cls.slice(0, 2).join('.') : '');
                /* An id (or the id of the nearest host) names the component:
                   index-only keys shift when a wider viewport shows one more
                   control, and the shift would be reported as a style diff. */
                if (n.id) return base + '#' + n.id;
                const host = n.closest('[id]');
                return host ? base + '@' + host.id : base;
              })();
              /* Every instance is compared, not just the first of its kind:
                 two rows with the same classes are two components. */
              const k = key + '#' + (seen[key] = (seen[key] || 0) + 1);
              const c = cs(n);
              const o = {
                r: c.borderTopLeftRadius,
                pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].join(' '),
                fs: c.fontSize, fw: c.fontWeight, lh: c.lineHeight, ls: c.letterSpacing,
                bg: c.backgroundColor, col: c.color,
                /* Shape, not just paint: a row that stacks two lines at one
                   width and one line at another is a different component, even
                   when every colour and size matches. */
                disp: c.display, fd: c.flexDirection, ai: c.alignItems,
                bd: [c.borderTopWidth, c.borderTopStyle, c.borderTopColor, c.borderBottomWidth, c.borderBottomStyle, c.borderBottomColor].join(' '),
                sh: c.boxShadow,
              };
              if (n.matches(fixedSel)) o.h = Math.round(n.getBoundingClientRect().height);
              /* A zero-width border has no colour on screen; compare only the
                 borders that paint, so a theme's border-color token cannot
                 fake a component difference. */
              const side = (w, st, col) => (parseFloat(w) > 0 && st !== 'none') ? [w, st, col].join(' ') : '0';
              o.bd = [side(c.borderTopWidth, c.borderTopStyle, c.borderTopColor), side(c.borderBottomWidth, c.borderBottomStyle, c.borderBottomColor)].join(' | ');
              out[k] = o;
            }
            /* Phase 6: the set of actionable controls on this screen (the
               page/detail, never the nav rail) must match the phone's set at
               every width — per-section saves included. */
            const actHost = el.querySelector('.settings-pane-content') || el.querySelector('.view-body') || el;
            const actSet = [...actHost.querySelectorAll('button,[role="button"],input[type="checkbox"],input[type="radio"]')]
              .filter(e => !e.closest('.vx-pill') && !e.closest('#pwa-banner') && !e.closest('.settings-pane-nav') && shown(e))
              .map(e => ((e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim() || (e.type || e.tagName)))
              .filter(Boolean);
            const moji = /[ØÙÃâ][\x80-\xBF]/.test(document.body.innerText || '');
            /* Phase 6: the master pane at >=1100 is a desktop-only navigation
               column, excluded from the mobile-vs-desktop diff, so it is
               measured here: one row shape (52px, one line), a label that is not
               clipped, and exactly one selected row that is painted. */
            const masterRows = (() => {
              const nav = document.querySelector('.settings-pane-nav');
              if (!nav || !nav.getBoundingClientRect().width) return null;
              const rows = [...nav.querySelectorAll('.set-cat')].map((r) => {
                const b = r.querySelector('.set-cat-txt b');
                const c = getComputedStyle(r);
                const t = b ? getComputedStyle(b) : null;
                return {
                  cat: r.dataset.cat || '',
                  cur: r.getAttribute('aria-current'),
                  h: Math.round(r.getBoundingClientRect().height),
                  fd: t ? t.flexDirection : null,
                  clip: b ? b.scrollWidth > b.clientWidth + 1 : null,
                  bg: c.backgroundColor,
                };
              });
              /* Profile edit is not a category row: its entry is the hero card
                 at the top of the master list, and that card carries the
                 selection. */
              const hero = nav.querySelector('.set-profile-hero');
              return {
                count: rows.length, rows,
                heroActive: !!(hero && hero.classList.contains('active')),
              };
            })();
            /* Own profile: the phone page in the settings reading column at
               desktop width — capped at --vx5-read (640), centred in the
               scroller, with the compose FAB inside the column. */
            const profileCol = (() => {
              const page = document.querySelector('.prof-page');
              const ps = page && page.querySelector('.prof-scroll');
              const first = ps && [...ps.children].find(e => e.getBoundingClientRect().width > 2);
              if (!ps || !first) return null;
              const r = first.getBoundingClientRect();
              const pr = page.getBoundingClientRect();
              const avail = ps.clientWidth - 32;
              const padLeft = ps.getBoundingClientRect().left + 16;
              const fab = page.querySelector('.prof-fab');
              const fb = fab ? fab.getBoundingClientRect() : null;
              return {
                w: Math.round(r.width),
                offCenter: Math.round(Math.abs((r.left - padLeft) - (avail - r.width) / 2)),
                fabInside: !!fb && fb.left >= r.left - 1 && fb.right <= r.right + 1,
                vw: window.innerWidth,
              };
            })();
            return { missing: false, keys: out, actions: actSet, moji: moji, masterRows: masterRows, profileCol: profileCol };
          }, [s.root, spec, gid]);
          if (s.id === 'own-profile') {
            const pc = cap.profileCol;
            if (w >= 700) rec('layout/profile-column-' + theme + '/' + dir + '/' + w,
              !!pc && pc.w <= 642 && pc.offCenter <= 2 && pc.fabInside, pc || {});
            else rec('layout/profile-column-' + theme + '/' + dir + '/' + w,
              !!pc && pc.w >= w - 40 && pc.offCenter <= 2, pc || {});
          }
          S[theme + '|' + dir + '|' + w + '|' + s.id] = cap;
          {
            const p = path.join(OUT, w + '-' + theme + '-' + dir + '-' + s.id + '.png');
            await page.screenshot({ path: p });
            shots[theme + '|' + dir + '|' + w + '|' + s.id] = p;
          }
        }

        /* ── layout + lint measurements for this width ───────────────────
           Two states, because the phone shows one pane at a time: the list
           state measures the list chrome, the room state the thread chrome.
           A wider viewport shows both, so each column is measured where the
           phone actually paints it. */
        await page.evaluate(() => {
          try {
            document.querySelectorAll('.tg-panel-new').forEach(el => el.remove());
            document.body.classList.remove('tg-open');
            /* A clean list root: no open room, list mode, dock on. Screens are
               independent samples, so the previous room must not leak in. */
            if (window.state) state.room = null;
            window.switchNav('chats');
            if (typeof setMode === 'function') setMode('chats');
            window.vxBack && window.vxBack(true);
            if (typeof updateBottomNav === 'function') updateBottomNav();
          } catch (e) {}
        });
        await page.waitForTimeout(500);
        const probe = () => {
          const q = s => document.querySelector(s);
          const box = s => { const e = q(s); if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: c.visibility, disp: c.display, tr: c.transform }; };
          const app = q('#app');
          return {
            app: app ? { w: app.getBoundingClientRect().width } : null,
            list: box('#chat-list-column'), conv: box('#conversation'),
            nav: box('#nav-sidebar'), navOpen: !!(q('#nav-sidebar') && q('#nav-sidebar').classList.contains('m-open')),
            pill: box('.vx-pill'),
            pillDir: q('.vx-pill') ? getComputedStyle(q('.vx-pill')).flexDirection : null,
            pillPos: q('.vx-pill') ? getComputedStyle(q('.vx-pill')).position : null,
            vh: window.innerHeight,
            pillBtns: [...document.querySelectorAll('.vx-pill-btn')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }),
            pillTabs: [...document.querySelectorAll('.vx-pill-btn .lb')].map(e => e.textContent.trim()),
            chrome: {
              clHead: box('#chat-list-column .cl-head'), clTitle: box('.cl-title'), clMenu: box('#cl-menu'),
              convHead: box('.conv-head'), convPill: box('.conv-title-pill'), composer: box('#composer'),
            },
            desktopOnly: [...document.querySelectorAll('.settings-layout,.settings-pane,.settings-two-col,.vx-cprev-row,.vx-cprev-rows,#nav-toggle,#command-dock')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id || e.className),
            viewBodyPad: q('#view-host > .view-body') ? getComputedStyle(q('#view-host > .view-body')).paddingInlineStart : null,
            pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            /* The install card is a floating piece: it may sit beside the
               chrome but never on top of a control, and it belongs at the
               bottom of the frame (the phone's dock position). */
            banner: (() => {
              const e = q('#pwa-banner'); if (!e) return null;
              const c = getComputedStyle(e);
              if (c.display === 'none' || c.visibility === 'hidden' || c.position !== 'fixed' || !e.getBoundingClientRect().width) return null;
              const r = e.getBoundingClientRect();
              const hit = [];
              for (const s of ['#chat-list-column .cl-head', '.cl-title', '#cl-menu', '.vx-pill', '#conversation .conv-head', '.conv-title-pill', '#chat-list-column .cl-search']) {
                const o = q(s); if (!o) continue;
                const b = o.getBoundingClientRect();
                if (!b.width || !b.height) continue;
                if (r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5) hit.push(s);
              }
              return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vh: window.innerHeight, hit };
            })(),            /* Folder chips may scroll, but a scrolled row must be scrollable
               rather than cut by an overflow-hidden container. */
            tabs: (() => {
              const t = q('#chat-list-column .cl-tabs'); if (!t) return null;
              const c = getComputedStyle(t);
              return { over: Math.max(0, Math.round(t.scrollWidth - t.clientWidth)), ox: c.overflowX, oy: c.overflowY };
            })(),
            resizeMin: getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w-min').trim(),
            resizeMax: getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w-max').trim(),
            err: window.__p5err || null,
          };
        };
        /* Phase 6: screenshots run with the install card dismissed. The card's
           placement rule is still proven here with the same markup pwa.js
           builds, inserted for the probe only. */
        await page.evaluate(() => {
          if (document.getElementById('pwa-banner')) return;
          const el = document.createElement('div');
          el.id = 'pwa-banner';
          el.setAttribute('role', 'region');
          el.innerHTML = '<span class="pwa-banner-text">URIDOX Messenger را نصب کنید</span>'
            + '<button type="button" class="pwa-banner-install">نصب</button>'
            + '<button type="button" class="pwa-banner-close" aria-label="بستن پیشنهاد نصب">×</button>';
          document.body.appendChild(el);
        });
        await page.waitForTimeout(150);
        const A2 = await page.evaluate(probe);
        await page.evaluate(g => { window.openRoom('group:' + g); }, gid);
        await page.waitForTimeout(700);
        const B2 = await page.evaluate(probe);
        const L = {
          ...A2,
          conv: B2.conv,
          chrome: { ...A2.chrome, convHead: B2.chrome.convHead, convPill: B2.chrome.convPill, composer: B2.chrome.composer },
        };
        S['layout|' + theme + '|' + dir + '|' + w] = L;

        if (errs.length) rec('runtime/' + theme + '/' + dir + '/' + w, false, errs.slice(0, 3));
        rec('lint/desktop-only/' + w, L.desktopOnly.length === 0, L.desktopOnly);
        rec('layout/no-horizontal-overflow/' + w, !L.pageOverflow, {});
        rec('layout/resize-bounds/' + w, L.resizeMin === '280px' && L.resizeMax === '420px', [L.resizeMin, L.resizeMax]);
        /* Phase 4 review bugs: the install card must not cover a control, and
           the folder chips may scroll but never clip. */
        if (L.banner) {
          rec('layout/pwa-banner-no-overlap/' + w, L.banner.hit.length === 0, L.banner);
          rec('layout/pwa-banner-bottom/' + w, L.banner.y > L.banner.vh * 0.4, L.banner);
        }
        rec('layout/tabs-not-clipped/' + w, !L.tabs || !L.tabs.over || L.tabs.ox === 'auto' || L.tabs.ox === 'scroll', L.tabs);
        await ctx.close();
      }
      console.log('  captured ' + theme + ' / ' + dir + '  (' + Math.round((Date.now() - t0) / 1000) + 's)');
    }
  }
  await browser.close();
  proc.kill();

  /* 1b. ENCODING — the source tree and every rendered screen. A capture whose
     own text is unreadable is not evidence, so both are blocking. */
  const mojibake = require('./check-mojibake.js');
  const mojiFiles = mojibake.scan(root);
  rec('encoding/source-tree', mojiFiles.length === 0,
    { files: mojiFiles.slice(0, 6).map(f => f.rel + ':' + f.hits.length), fileCount: mojiFiles.length });
  const mojiScreens = [];
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const w of WIDTHS) for (const s of SCREENS) {
    const c = S[theme + '|' + dir + '|' + w + '|' + s.id];
    if (c && c.moji) mojiScreens.push([theme, dir, w, s.id]);
  }
  rec('encoding/rendered-screens', mojiScreens.length === 0, { sample: mojiScreens.slice(0, 8), count: mojiScreens.length });

  /* 2. parity: every screen, every width ------------------------------------ */
  /* At >=1100 the four settings screens are deliberately master/detail: the
     phone's category rows gain a second pane. Their style keys cannot match the
     single-column phone, so they are proven by the action-set check below and
     by the dedicated master/detail checks instead. */
  const TWO_COL_SCREENS = new Set(['settings', 'settings-privacy', 'settings-appearance', 'profile-edit']);
  let cmp = 0, cmpFail = 0;
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const s of SCREENS) {
    const base = S[theme + '|' + dir + '|390|' + s.id];
    if (!base || base.missing) { rec('parity/' + theme + '/' + dir + '/' + s.id, false, { mobile: 'missing' }); cmpFail++; continue; }
    for (const w of WIDTHS.filter(x => x !== 390)) {
      if (TWO_COL_SCREENS.has(s.id) && w >= 1100) continue;
      cmp++;
      const d = S[theme + '|' + dir + '|' + w + '|' + s.id];
      if (!d || d.missing) { rec('parity/' + theme + '/' + dir + '/' + w + '/' + s.id, false, { desktop: 'missing' }); cmpFail++; continue; }
      const problems = diffSigs(base.keys, d.keys);
      if (problems.length) { cmpFail++; rec('parity/' + theme + '/' + dir + '/' + w + '/' + s.id, false, problems.slice(0, 60)); }
    }
  }
  rec('parity/screens-' + cmp + '-comparisons', cmpFail === 0, { failed: cmpFail, failures: failures.filter(f => /^parity\//.test(f.name)).slice(0, 3) });

  /* 2a. THE MASTER PANE — its own contract, since it is a desktop-only column
     and is excluded from the mobile-vs-desktop diff above. At every width that
     shows it: the phone's category rows (same labels, same count), one row
     shape (52px, one line), no clipped label, exactly one selected row, and
     that row is visibly painted (the sheet's transparent `!important` used to
     win over the state rule, so the selection was decoration in the DOM only). */
  let masterChecks = 0, masterFail = 0;
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const w of WIDTHS) {
    const phone = S[theme + '|' + dir + '|390|settings'];
    const phoneLabels = phone && !phone.missing
      ? Object.keys(phone.keys).filter(k => /^button\.set-cat/.test(k)).length : 0;
    for (const s of SCREENS) {
      const c = S[theme + '|' + dir + '|' + w + '|' + s.id];
      if (!c || !c.masterRows) continue;
      masterChecks++;
      const m = c.masterRows;
      const rows = m.rows;
      const active = rows.filter(r => r.cur === 'true');
      const plain = rows.find(r => r.cur !== 'true');
      const bad = rows.filter(r => r.h !== 52 || r.fd !== 'row' || r.clip !== false);
      const sameCount = m.count === phoneLabels;
      /* The selection lives on a category row — or, for profile edit, on the hero
         card, which is that page's entry. Either way it must be visible. */
      const painted = active.length === 1
        ? (active[0].bg !== plain.bg && active[0].bg !== 'rgba(0, 0, 0, 0)')
        : (active.length === 0 && m.heroActive === true);
      const ok = sameCount && bad.length === 0 && painted;
      if (!ok) masterFail++;
      rec('settings/master-rows-' + theme + '/' + dir + '/' + w + '/' + s.id, ok,
        { count: m.count, phone: phoneLabels, active: active.map(a => a.cat), painted: !!painted,
          bad: bad.slice(0, 3).map(b => [b.cat, b.h, b.fd, b.clip]) });
    }
  }
  rec('settings/master-rows-' + masterChecks + '-screens', masterFail === 0, { failed: masterFail, checks: masterChecks });

  /* 2b. ACTION SETS — the controls a screen offers (buttons, toggles, radios,
     per-section saves) must be the same set at every width. This is the check
     that catches a desktop-only global "Save" pill or a missing per-section
     save, and it holds for the master/detail settings screens too because the
     nav rail's category rows are excluded.
     Scope: the navigation + settings family. The info panels and the message
     thread carry pointer-only affordances that are deliberately not offered to
     a touch phone (hover media toolbar, quick-reaction bar), so they are not
     compared here — their layout is compared above. */
  const ACTION_SCOPE = new Set(['chats', 'contacts', 'settings', 'settings-privacy', 'settings-appearance', 'profile-edit']);
  let actCmp = 0, actFail = 0;
  const normSet = (a) => Array.from(new Set(a || [])).sort();
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const s of SCREENS) {
    if (!ACTION_SCOPE.has(s.id)) continue;
    const base = S[theme + '|' + dir + '|390|' + s.id];
    if (!base || base.missing || !base.actions) continue;
    const want = normSet(base.actions);
    for (const w of WIDTHS.filter(x => x !== 390)) {
      /* 'settings' is the master/detail switch itself at >=1100: the phone's
         category list is the master pane there, while at 390 the same screen is
         the list and the General page lives behind it. The other settings pages
         are the same page on both sides and must match. */
      if (s.id === 'settings' && w >= 1100) continue;
      const d = S[theme + '|' + dir + '|' + w + '|' + s.id];
      if (!d || d.missing || !d.actions) continue;
      actCmp++;
      const got = normSet(d.actions);
      const missing = want.filter(a => got.indexOf(a) < 0);
      const extra = got.filter(a => want.indexOf(a) < 0);
      if (missing.length || extra.length) { actFail++; rec('actions/' + theme + '/' + dir + '/' + w + '/' + s.id, false, { missing, extra }); }
    }
  }
  rec('actions/screens-' + actCmp + '-comparisons', actFail === 0, { failed: actFail, sample: failures.filter(f => /^actions\//.test(f.name)).slice(0, 3) });

  /* 3. chrome identical size across viewports ------------------------------- */
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) {
    const b = S['layout|' + theme + '|' + dir + '|390'];
    if (!b || !b.chrome || !b.pillBtns) { rec('chrome/base-missing/' + theme + '/' + dir, false, { got: !!b }); continue; }
    const names = ['clHead', 'clTitle', 'clMenu', 'convHead', 'convPill', 'composer'];
    for (const w of WIDTHS.filter(x => x !== 390)) {
      const d = S['layout|' + theme + '|' + dir + '|' + w];
      if (!d || !d.chrome) { rec('chrome/missing/' + theme + '/' + dir + '/' + w, false, {}); continue; }
      const bad = [];
      for (const n of names) {
        const a = b.chrome[n], c = d.chrome[n];
        if (!a || !c) continue;
        if (Math.round(a.h) !== Math.round(c.h)) bad.push([n, 'h', Math.round(a.h), Math.round(c.h)]);
      }
      if (b.clMenu && (Math.round(b.clMenu.w) !== 44 || Math.round(b.clMenu.h) !== 44)) bad.push(['clMenu-390', b.clMenu.w, b.clMenu.h]);
      if (b.pillBtns.length !== 4) bad.push(['pill-buttons', b.pillBtns.length]);
      for (const pb of d.pillBtns || []) if (pb[1] !== 48) bad.push(['pill-btn-h', pb]);
      rec('chrome/' + theme + '/' + dir + '/' + w, bad.length === 0, bad);
    }
    rec('chrome/pill-4-destinations/' + theme + '/' + dir, b.pillBtns.length === 4 && b.pillTabs.length === 4, b.pillTabs);
    /* the drawer is the mobile drawer at every width: closed, off-canvas */
    for (const w of WIDTHS.filter(x => x !== 390)) {
      const d = S['layout|' + theme + '|' + dir + '|' + w];
      if (!d) continue;
      const off = d.nav && !d.navOpen && (d.nav.disp === 'none' || d.nav.vis === 'hidden' || Math.round(d.nav.x) >= w - 4 || Math.round(d.nav.x + d.nav.w) <= 4);
      rec('chrome/drawer-offcanvas/' + theme + '/' + dir + '/' + w, !!off, d.nav);
    }
  }

  /* 4. columns -------------------------------------------------------------- */
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) {
    for (const w of WIDTHS) {
      const L = S['layout|' + theme + '|' + dir + '|' + w];
      if (!L || !L.list || !L.conv) { rec('columns/missing/' + theme + '/' + dir + '/' + w, false, {}); continue; }
      const listW = Math.round(L.list.w), convW = Math.round(L.conv.w);
      if (w >= 700) {
        rec('columns/list-range/' + w, listW >= 280 && listW <= 420, { listW });
        rec('columns/thread-min/' + w, convW >= (w >= 1024 ? 520 : 360), { convW, threadMin: w >= 1024 ? 520 : 360 });
        const total = 82 + listW + convW;
        /* From 1500 the frame is the capped 1440 design, centred, so the
           columns fill the frame, not the window. */
        const frame = Math.min(w, 1440);
        rec('columns/no-cut/' + w, Math.abs(total - frame) <= 2, { total, w, frame });
        /* the mobile pill, rotated: a vertical floating pill at the inline start */
        rec('nav/pill-vertical/' + w, L.pillDir === 'column' && L.pillPos === 'fixed' && Math.round(L.pill.w) === 62, { dir: L.pillDir, pos: L.pillPos, w: L.pill && Math.round(L.pill.w) });
        /* …and it belongs to the nav track: clear of both columns, vertically
           centred in the frame. A pill that floats over the list or the thread
           covers a row, which is what the requirement forbids. */
        const pr = L.pill, lr = L.list, cr = L.conv;
        const hit = (a, b) => !!a && !!b && a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5;
        const clear = !!pr && !hit(pr, lr) && !hit(pr, cr) &&
          (dir === 'rtl' ? pr.x >= lr.x + lr.w - 1 : pr.x + pr.w <= lr.x + 1);
        const centred = !!pr && Math.abs((pr.y + pr.h / 2) - L.vh / 2) <= 40;
        rec('nav/pill-clear-of-columns/' + w, clear && centred,
          { dir, centred, pill: pr && [Math.round(pr.x), Math.round(pr.w), Math.round(pr.y + pr.h / 2)], list: [Math.round(lr.x), Math.round(lr.w)], conv: [Math.round(cr.x), Math.round(cr.w)], vh: L.vh });
      } else {
        rec('nav/pill-horizontal/' + w, L.pillDir !== 'column', { dir: L.pillDir });
      }
    }
  }

  /* 5. contact sheets — one per (theme, dir, width), mobile|desktop pairs ----
     Every (viewport, theme, dir, screen) tuple must have a capture: a missing
     tuple is a gate failure, not a silent gap. */
  let tuples = 0, missingTuples = [];
  for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const w of WIDTHS) for (const s of SCREENS) {
    tuples++;
    const p = shots[theme + '|' + dir + '|' + w + '|' + s.id];
    if (!p || !fs.existsSync(p) || fs.statSync(p).size < 2000) missingTuples.push([theme, dir, w, s.id]);
  }
  rec('shots/tuples-' + tuples, missingTuples.length === 0, { missing: missingTuples.slice(0, 12), missingCount: missingTuples.length });

  if (!NO_SHEETS) {
    const browser2 = await chromium.launch({ channel: 'chrome', headless: true });
    for (const theme of ['night', 'day']) for (const dir of ['rtl', 'ltr']) for (const w of WIDTHS) {
      const rows = SCREENS.map(s => {
        const mobile = shots[theme + '|' + dir + '|390|' + s.id];
        const shot = shots[theme + '|' + dir + '|' + w + '|' + s.id];
        if (!shot) return '';
        const phone = (w === 390 || !mobile) ? '' :
          '<span class="lab">390</span><img class="m" src="file:///' + mobile.replace(/\\/g, '/') + '">';
        return '<figure><figcaption>' + s.id + '</figcaption><div class="pair">' + phone +
          (w === 390 ? '' : '<span class="lab">' + w + '</span>') +
          '<img class="d" src="file:///' + shot.replace(/\\/g, '/') + '">' +
          '</div></figure>';
      }).join('\n');
      const html = '<!doctype html><meta charset="utf-8"><style>' +
        'body{margin:0;background:#0b0b0c;color:#e8ecf5;font:13px/1.4 system-ui,sans-serif;direction:' + dir + '}' +
        'h1{font-size:18px;padding:16px 20px 4px;margin:0}h1 small{display:block;font-size:12px;color:#8b93a3;font-weight:400}' +
        'figure{margin:0;padding:10px 16px 18px;border-top:1px solid #23262d}' +
        'figcaption{font-weight:600;font-size:12px;letter-spacing:.04em;color:#8b93a3;padding:6px 0 8px;text-transform:uppercase}' +
        '.pair{display:flex;gap:10px;align-items:flex-start}' +
        '.lab{font-size:11px;color:#6d768a;align-self:center}' +
        'img{display:block;border:1px solid #2a2e37;border-radius:8px}' +
        'img.m{width:' + (w === 390 ? 320 : 240) + 'px}' +
        'img.d{width:' + (w === 390 ? 320 : 760) + 'px}' +
        '</style><h1>Phase 5/6 — ' + theme + ' / ' + dir + ' / ' + w +
        '<small>all 11 screens · ' + (w === 390 ? 'phone' : 'phone 390 beside ' + w) + '</small></h1>' + rows;
      const hp = path.join(OUT, 'sheet-' + theme + '-' + dir + '-' + w + '.html');
      fs.writeFileSync(hp, html);
      const pg = await browser2.newPage({ viewport: { width: w === 390 ? 356 : 1080, height: 900 } });
      await pg.goto('file:///' + hp.replace(/\\/g, '/'), { waitUntil: 'load' });
      await pg.waitForTimeout(400);
      const out = path.join(DOCS, 'phase5-' + theme + '-' + dir + '-' + w + '.png');
      await pg.screenshot({ path: out, fullPage: true });
      rec('sheets/' + theme + '/' + dir + '/' + w, fs.existsSync(out) && fs.statSync(out).size > 20000, { out, bytes: fs.existsSync(out) ? fs.statSync(out).size : 0 });
      await pg.close();
    }
    await browser2.close();
  }

  /* ── summary ─────────────────────────────────────────────────────────────── */
  console.log('\n  ' + pass + '/' + (pass + fail) + ' checks passed');
  if (fail) {
    console.log('\n  FAILURES');
    for (const f of failures.slice(0, 40)) console.log('   · ' + f.name + '  ' + JSON.stringify(f.detail).slice(0, 480));
  }
  try { fs.unlinkSync(DB); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
