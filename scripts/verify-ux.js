'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   Phase 6 — UX interaction gate.

   Proves, with real input (mouse, keyboard, tap) and computed styles, the
   interaction layer that Phase 5 only claimed:

     hover / pressed / selected / focus-visible differ on rows, buttons, pills
     Esc closes a menu
     Ctrl+K opens search, Up/Down move, Enter runs, focus returns to the trigger
     Up/Down walk the chat list, Enter opens the room
     tab order follows visual order (top-to-bottom) in RTL and LTR
     the list width dragged with the keyboard survives a reload
     a send with the socket down queues the message and says so

   Each line prints ok/FAIL with the numbers behind it. Exit code = failures.
   Usage: node scripts/verify-ux.js
   ──────────────────────────────────────────────────────────────────────────── */
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 3588, BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-p6-ux-db.json');
const OUT = path.join(root, 'screenshots', 'phase6-ux');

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
      else if (m.type === 'message' && m.message && String(m.message.roomId || '').endsWith(String(gid))) { clearTimeout(t); done(true); }
    });
    ws.on('error', () => { clearTimeout(t); done(false); });
  });
}

const results = [];
function rec(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail === undefined ? '' : '  ' + JSON.stringify(detail)));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('Phase 6 UX gate — real input\n');
  const proc = await start();
  const tag = Date.now().toString(36).slice(-5);
  const A = await req('POST', '/api/register', { username: 'ux' + tag + 'a', password: 'Test12345!', displayName: 'آلیس پارادایم ۲۰۲۶' });
  const B = await req('POST', '/api/register', { username: 'ux' + tag + 'b', password: 'Test12345!', displayName: 'بابک مه‌آرا ۴۲' });
  const tok = A.json.token, me = A.json.me, bn = B.json.me.username;
  await req('PATCH', '/api/user/' + encodeURIComponent(bn) + '/contact', {}, tok);
  const g = await req('POST', '/api/groups', { name: 'تیم پارادایم' }, tok);
  const gid = g.json && g.json.group && g.json.group.id;
  await req('POST', '/api/groups/' + gid + '/members', { username: bn }, tok);
  await seedMessage(gid, tok, 'سلام! این پیام برای سنجش تعامل‌هاست — ۱۴۰۵/۰۹/۲۳.');
  rec('fixture', !!gid && !!tok, { gid });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const mk = async (opts, dir, theme) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'fa-IR', ...opts });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    await page.addInitScript(([t, m, d, th]) => {
      try {
        localStorage.setItem('ft_token', t);
        localStorage.setItem('ft_me', JSON.stringify(m));
        localStorage.setItem('ft_me_ts', String(Date.now()));
        localStorage.setItem('vx_theme', th);
        localStorage.setItem('theme', th);
        localStorage.setItem('vx_pwa_dismissed', '1');
        document.documentElement.setAttribute('dir', d);
      } catch (e) {}
    }, [tok, me, dir, theme]);
    await page.addInitScript((d) => { try { document.documentElement.setAttribute('dir', d); } catch (e) {} }, dir);
    await page.goto(BASE + '/app', { waitUntil: 'load' });
    await page.waitForSelector('#app:not(.hidden)', { timeout: 25000 });
    await page.waitForTimeout(1500);
    await page.evaluate(d => document.documentElement.setAttribute('dir', d), dir);
    await page.waitForFunction(() => document.querySelectorAll('#cl-items .chat-item').length > 0, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    return { ctx, page, errs };
  };

  const D = await mk({ viewport: { width: 1280, height: 900 } }, 'ltr', 'night');
  const page = D.page;

  /* ── 1. hover: rows and the nav pill change something real ─────────────── */
  /* Hover on a row is expressed on its parts (the surface tint at day, the
     avatar scale at night, where the row background is !important black), so
     the signature has to cover the subtree, not just the row element. */
  const rowStyle = () => page.evaluate(() => {
    const row = document.querySelector('#cl-items .chat-item');
    if (!row) return '';
    const props = ['backgroundColor', 'backgroundImage', 'boxShadow', 'color', 'transform', 'borderColor', 'opacity'];
    return [row, ...row.querySelectorAll('*')].slice(0, 40).map((n) => {
      const c = getComputedStyle(n);
      return props.map(k => c[k]).join(',');
    }).join(';');
  });
  const restRow = await rowStyle();
  await page.hover('#cl-items .chat-item .ci-surface');
  await page.waitForTimeout(260);
  const hovRow = await rowStyle();
  rec('ux/hover-row', !!restRow && restRow !== hovRow, { rest: restRow.slice(0, 80), hover: hovRow.slice(0, 80) });
  await page.mouse.move(4, 4);
  await page.waitForTimeout(160);

  const pillStyle = () => page.evaluate(() => {
    const b = document.querySelector('.vx-pill-btn[data-pill="contacts"]') || document.querySelector('.vx-pill-btn');
    if (!b) return '';
    const c = getComputedStyle(b);
    return [c.color, c.backgroundColor, c.transform].join('|');
  });
  const restPill = await pillStyle();
  const pillBox = await page.evaluate(() => {
    const b = document.querySelector('.vx-pill-btn[data-pill="contacts"]') || document.querySelector('.vx-pill-btn');
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(pillBox.x, pillBox.y);
  await page.waitForTimeout(260);
  const hovPill = await pillStyle();
  rec('ux/hover-pill', !!restPill && restPill !== hovPill, { rest: restPill.slice(0, 80), hover: hovPill.slice(0, 80) });
  await page.mouse.move(4, 4);

  /* ── 2. pressed: a real pointer-down changes the control ───────────────── */
  const btnStyle = () => page.evaluate(() => {
    const b = document.getElementById('cl-new');
    const c = getComputedStyle(b);
    return [c.transform, c.backgroundColor, c.boxShadow].join('|');
  });
  const restBtn = await btnStyle();
  const nb = await page.evaluate(() => { const r = document.getElementById('cl-new').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(nb.x, nb.y);
  await page.mouse.down();
  await page.waitForTimeout(120);
  const downBtn = await btnStyle();
  await page.mouse.up();
  rec('ux/pressed-button', restBtn !== downBtn, { rest: restBtn, pressed: downBtn });
  /* The press opened the new-chat menu — close it before measuring tab order. */
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  /* ── 3. selected: the open room's row is visibly different ─────────────── */
  await page.evaluate((gid) => window.openRoom('group:' + gid), gid);
  await page.waitForTimeout(800);
  const sel = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#cl-items .chat-item')];
    const room = state.room;
    const on = rows.find(r => r.dataset.roomId === room);
    const off = rows.find(r => r.dataset.roomId !== room);
    if (!on || !off) return { ok: false, rows: rows.length, room };
    const a = getComputedStyle(on), b = getComputedStyle(off);
    return { ok: true, same: [a.backgroundColor, a.borderColor, a.color].join('|') === [b.backgroundColor, b.borderColor, b.color].join('|'), a: a.backgroundColor, b: b.backgroundColor, aria: on.getAttribute('aria-current') };
  });
  rec('ux/selected-row', !!(sel.ok && !sel.same), sel);

  /* ── 4. focus-visible: Tab into the list paints a focus ring ───────────── */
  await page.focus('#cl-search-input');
  let focusInfo = { found: false };
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    focusInfo = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return { found: false };
      const c = getComputedStyle(a);
      return {
        found: a.classList.contains('ci-surface') || !!a.closest('.chat-item'),
        tag: a.tagName, cls: String(a.className || '').slice(0, 40),
        outline: c.outlineStyle + ' ' + c.outlineWidth, shadow: c.boxShadow,
      };
    });
    if (focusInfo.found) break;
  }
  rec('ux/focus-visible', !!(focusInfo.found && ((focusInfo.outline && !/none/.test(focusInfo.outline)) || (focusInfo.shadow && focusInfo.shadow !== 'none'))), focusInfo);

  /* ── 5. Esc closes a menu opened from a row ────────────────────────────── */
  await page.click('#cl-items .chat-item .ci-surface', { button: 'right' });
  await page.waitForTimeout(350);
  const menuOpen = await page.evaluate(() => !!(window.VXMenu && VXMenu.isOpen && VXMenu.isOpen()));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const menuClosed = await page.evaluate(() => !(window.VXMenu && VXMenu.isOpen && VXMenu.isOpen()));
  rec('ux/esc-closes-menu', menuOpen && menuClosed, { opened: menuOpen, closed: menuClosed });

  /* ── 6. Ctrl+K: opens, focuses the field, moves, runs, returns focus ───── */
  await page.evaluate(() => { const el = document.getElementById('cl-search-input'); if (el) el.focus(); });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(320);
  const palOpen = await page.evaluate(() => {
    const el = document.getElementById('vx-palette');
    return {
      open: !!el && !el.classList.contains('hidden'),
      focus: document.activeElement && document.activeElement.id,
      items: document.querySelectorAll('.vx-palette-item').length,
      active: document.getElementById('vx-palette-input') && document.getElementById('vx-palette-input').getAttribute('aria-activedescendant'),
    };
  });
  rec('ux/palette-open-e-focus', !!(palOpen.open && palOpen.focus === 'vx-palette-input' && palOpen.items > 2), palOpen);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(180);
  const palMoved = await page.evaluate(() => ({
    active: document.getElementById('vx-palette-input').getAttribute('aria-activedescendant'),
    sel: [...document.querySelectorAll('.vx-palette-item')].findIndex(b => b.getAttribute('aria-selected') === 'true'),
  }));
  rec('ux/palette-arrows', palMoved.active !== palOpen.active && palMoved.sel > 0, { before: palOpen.active, after: palMoved });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const palRan = await page.evaluate(() => document.getElementById('vx-palette').classList.contains('hidden'));
  rec('ux/palette-enter-runs', palRan, { hidden: palRan });

  await page.evaluate(() => { const el = document.getElementById('cl-new'); if (el) el.focus(); });
  const triggerId = await page.evaluate(() => document.activeElement && document.activeElement.id);
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const ret = await page.evaluate(() => ({
    focus: document.activeElement && document.activeElement.id,
    hidden: document.getElementById('vx-palette').classList.contains('hidden'),
  }));
  rec('ux/palette-focus-returns', !!(ret.hidden && ret.focus === triggerId), { trigger: triggerId, after: ret.focus });

  /* ── 7. list keyboard: Up/Down walk rows, Enter opens ──────────────────── */
  await page.evaluate(() => window.switchNav('chats'));
  await page.waitForTimeout(500);
  await page.focus('#cl-items .chat-item .ci-surface');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const walk = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#cl-items .chat-item')];
    const a = document.activeElement;
    const row = a && a.closest ? a.closest('.chat-item') : null;
    return { idx: rows.indexOf(row), rid: row && row.dataset.roomId, rows: rows.length, focusCls: a && String(a.className || '').slice(0, 30) };
  });
  rec('ux/list-arrows', walk.idx === 1, walk);
  if (walk.rid) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    const opened = await page.evaluate(() => state.room);
    rec('ux/list-enter-opens', opened === walk.rid, { want: walk.rid, got: opened });
  } else rec('ux/list-enter-opens', false, { reason: 'no row focused' });

  /* ── 8. tab order follows visual order in the list (LTR here) ──────────── */
  const tabOrder = async () => {
    await page.focus('#cl-items .chat-item .ci-surface');
    const first = await page.evaluate(() => {
      const a = document.activeElement;
      const row = a.closest('.chat-item');
      return { top: Math.round(row.getBoundingClientRect().top), idx: [...document.querySelectorAll('#cl-items .chat-item')].indexOf(row) };
    });
    await page.keyboard.press('Tab');
    await page.waitForTimeout(120);
    return await page.evaluate((first) => {
      const a = document.activeElement;
      const row = a && a.closest ? a.closest('.chat-item') : null;
      return { first, nextTop: row ? Math.round(row.getBoundingClientRect().top) : null, inRow: !!row, tag: a && a.tagName };
    }, first);
  };
  const tLtr = await tabOrder();
  rec('ux/tab-order-ltr', !!(tLtr.inRow && tLtr.nextTop > tLtr.first.top), tLtr);

  /* ── 8b. skeleton: the info panel paints a loading state, not a blank pane.
     The local API answers in single-digit ms, so the group fetch is held for
     900ms — otherwise the skeleton would be a race, not a proof. ─────────── */
  await page.route('**/api/groups/**', async (route) => {
    try { await new Promise(res => setTimeout(res, 900)); await route.continue(); } catch (e) {}
  });
  await page.evaluate((gid) => { try { window.VXGroupInfo.open('group:' + gid); } catch (e) { window.__p6err = String(e); } }, gid);
  await page.waitForTimeout(300);
  const skel = await page.evaluate(() => {
    const p = document.querySelector('.vx-info-panel');
    const first = p ? p.querySelector('.tg-skel, .vx-skel-tile, .skeleton') : null;
    const r = first ? first.getBoundingClientRect() : null;
    const cs = first ? getComputedStyle(first) : null;
    return {
      panel: !!p,
      open: !!(p && p.classList.contains('is-open')),
      skel: p ? p.querySelectorAll('.tg-skel, .vx-skel-tile, .skeleton').length : 0,
      /* A skeleton made of unstyled divs is not a skeleton: it must have a
         box and either a fill or a shimmer. */
      box: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null,
      fill: cs ? { bg: cs.backgroundColor, img: cs.backgroundImage.slice(0, 40), anim: cs.animationName } : null,
      err: window.__p6err || null,
    };
  });
  const skelReal = !!(skel.box && skel.box.h > 4 && skel.box.w > 4
    && ((skel.fill.bg && skel.fill.bg !== 'rgba(0, 0, 0, 0)') || (skel.fill.img && skel.fill.img !== 'none') || (skel.fill.anim && skel.fill.anim !== 'none')));
  rec('ux/skeleton-info-panel', skelReal, skel);
  await page.waitForTimeout(1200);
  await page.unroute('**/api/groups/**').catch(() => {});

  /* ── 8c. Esc is "back" for a pushed panel too, not only for menus ───────── */
  const beforeEsc = await page.evaluate(() => {
    const p = document.querySelector('.vx-info-panel');
    return p ? p.classList.contains('is-open') : false;
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const afterEsc = await page.evaluate(() => {
    const p = document.querySelector('.vx-info-panel');
    return p ? p.classList.contains('is-open') : false;
  });
  rec('ux/esc-back-panel', beforeEsc && !afterEsc, { beforeEsc, afterEsc });

  /* ── 8d. tab order follows visual order in RTL as well ─────────────────── */
  const R = await mk({ viewport: { width: 1280, height: 900 } }, 'rtl', 'night');
  const rp = R.page;
  const rtlOrder = await rp.evaluate(() => {
    const rows = [...document.querySelectorAll('#cl-items .chat-item')].map(r => ({ top: Math.round(r.getBoundingClientRect().top), rid: r.dataset.roomId }));
    return { dir: document.documentElement.getAttribute('dir'), rows };
  });
  const rFocus = await rp.evaluate(() => {
    const rows = [...document.querySelectorAll('#cl-items .chat-item')];
    if (rows.length < 2) return { ok: false, rows: rows.length };
    const a = rows[0].querySelector('.ci-surface') || rows[0];
    a.focus();
    return { ok: true, first: Math.round(rows[0].getBoundingClientRect().top) };
  });
  await rp.keyboard.press('Tab');
  await rp.waitForTimeout(160);
  const rNext = await rp.evaluate(() => {
    const a = document.activeElement;
    const row = a && a.closest ? a.closest('.chat-item') : null;
    return { inRow: !!row, nextTop: row ? Math.round(row.getBoundingClientRect().top) : null, idx: row ? [...document.querySelectorAll('#cl-items .chat-item')].indexOf(row) : -1 };
  });
  rec('ux/tab-order-rtl', !!(rFocus.ok && rNext.inRow && rNext.nextTop > rFocus.first), { ...rFocus, ...rNext, rtl: rtlOrder });


  /* ── 9. list width survives a reload (keyboard resize, no drag) ────────── */
  const resizeHandle = await page.evaluate(() => {
    const h = document.getElementById('vx-resize');
    if (!h) return null;
    h.focus();
    const before = getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w').trim();
    return { before };
  });
  if (resizeHandle) {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(220);
    const after = await page.evaluate(() => ({
      w: getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w').trim(),
      saved: localStorage.getItem('vx_list_w'),
    }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
    await page.waitForTimeout(1200);
    const restored = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w').trim());
    rec('ux/list-resize-persists', after.w !== resizeHandle.before && restored === after.w, { before: resizeHandle.before, after: after.w, restored, saved: after.saved });
  } else rec('ux/list-resize-persists', false, { reason: 'no #vx-resize' });

  /* ── 10. offline send: queued + told, not silently lost ──────────────────
     A closed socket is not enough: the client reconnects within a second and
     the send goes out, which is not a test of the queue. The page is reloaded
     with a socket that never connects, so the send has exactly one path. */
  await page.addInitScript(() => {
    const Real = window.WebSocket;
    class DeadWS extends EventTarget {
      constructor(url) { super(); this.url = String(url); this.readyState = 3; setTimeout(() => this.dispatchEvent(new Event('close')), 40); }
      send() { throw new Error('socket is closed'); }
      close() { try { this.dispatchEvent(new Event('close')); } catch (e) {} }
    }
    window.WebSocket = DeadWS;
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.evaluate((gid) => window.openRoom('group:' + gid), gid);
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__qmax = 0; });
  await page.evaluate(() => {
    const i = document.getElementById('composer-input');
    i.value = 'پیام آفلاین برای سنجش صف';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#composer-send').catch(() => page.keyboard.press('Enter'));
  await page.waitForTimeout(700);
  const offline = await page.evaluate(() => {
    const key = 'vx_outbox_' + (state.me ? state.me.username : 'anon');
    let q = -1;
    try { q = (JSON.parse(localStorage.getItem(key) || '[]') || []).length; } catch (e) {}
    return {
      queued: q,
      bar: (() => { const b = document.getElementById('conn-bar'); return b ? (b.textContent || '').trim().slice(0, 50) : null; })(),
      toast: (() => { const t = document.getElementById('toast'); return t ? (t.textContent || '').trim().slice(0, 40) : null; })(),
      ws: state.ws ? state.ws.readyState : -1,
    };
  });
  const told = /صف|آفلاین/.test(String(offline.bar) + ' ' + String(offline.toast));
  rec('ux/offline-queues-send', offline.queued >= 1 && told, { ...offline, told });
  await page.screenshot({ path: path.join(OUT, 'ltr-offline.png') });

  /* ── 11. RTL phone: a real tap opens a room, tab order still follows rows ─ */
  const M = await mk({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'rtl', 'night');
  const mp = M.page;
  const firstRow = await mp.evaluate(() => {
    const r = document.querySelector('#cl-items .chat-item');
    return r ? { rid: r.dataset.roomId } : null;
  });
  if (firstRow) {
    await mp.tap('#cl-items .chat-item .ci-surface');
    await mp.waitForTimeout(700);
    const tapOpen = await mp.evaluate(() => ({ room: state.room, chatOpen: document.getElementById('conversation').classList.contains('chat-open') }));
    rec('ux/tap-opens-room-rtl', tapOpen.room === firstRow.rid && tapOpen.chatOpen, { want: firstRow.rid, got: tapOpen });
  } else rec('ux/tap-opens-room-rtl', false, { reason: 'no rows' });
  await mp.evaluate(() => window.switchNav('settings'));
  await mp.waitForTimeout(600);
  await mp.tap('.settings-main .set-cat[data-cat="general"]');
  await mp.waitForTimeout(600);
  const drill = await mp.evaluate(() => ({
    cat: state.settingsCat,
    back: !!document.getElementById('view-back'),
    url: location.search,
  }));
  rec('ux/settings-row-drills', drill.cat === 'general' && drill.back, drill);
  await mp.screenshot({ path: path.join(OUT, 'rtl-settings-general.png') });

  /* ── 12. root headers: back circle on the right, lands on chats ─────────── */
  await mp.evaluate(() => { window.switchNav('chats'); window.switchNav('settings'); });
  await mp.waitForTimeout(550);
  const sRoot = await mp.evaluate(() => {
    const b = document.getElementById('view-back');
    const r = b && b.getBoundingClientRect();
    return {
      hasBack: !!b,
      right: !!r && r.left + r.width / 2 > innerWidth / 2,
      w: r ? Math.round(r.width) : 0,
      title: (document.querySelector('#view-host > .view-head .tg-head-title') || {}).textContent,
      spacer: document.querySelectorAll('#view-host > .view-head > .vxs-spacer').length,
    };
  });
  await mp.screenshot({ path: path.join(OUT, 'rtl-settings-root.png') });
  if (sRoot.hasBack) await mp.tap('#view-back');
  await mp.waitForTimeout(550);
  const sBack = await mp.evaluate(() => ({ nav: state.nav, hidden: document.getElementById('view-host').classList.contains('hidden') }));
  rec('ux/settings-root-back-to-chats', !!(sRoot.hasBack && sRoot.right && sRoot.w === 44 && sRoot.title === 'تنظیمات' && sRoot.spacer === 1 && sBack.nav === 'chats' && sBack.hidden), { sRoot, sBack });

  await mp.evaluate(() => window.switchNav('contacts'));
  await mp.waitForTimeout(650);
  const cRoot = await mp.evaluate(() => {
    const b = document.getElementById('view-back');
    const h = document.querySelector('#view-host > .view-head');
    const r = b && b.getBoundingClientRect();
    return {
      hasBack: !!b,
      right: !!r && r.left + r.width / 2 > innerWidth / 2,
      w: r ? Math.round(r.width) : 0,
      spacer: h ? h.querySelectorAll(':scope > .vxs-spacer').length : -1,
    };
  });
  await mp.screenshot({ path: path.join(OUT, 'rtl-contacts-root.png') });
  if (cRoot.hasBack) await mp.tap('#view-back');
  await mp.waitForTimeout(550);
  const cBack = await mp.evaluate(() => ({ nav: state.nav, hidden: document.getElementById('view-host').classList.contains('hidden') }));
  rec('ux/contacts-back-to-chats', !!(cRoot.hasBack && cRoot.right && cRoot.w === 44 && cRoot.spacer === 0 && cBack.nav === 'chats' && cBack.hidden), { cRoot, cBack });

  /* Own profile opened from Settings: back must land on chats, never settings. */
  await mp.evaluate(() => window.switchNav('settings'));
  await mp.waitForTimeout(450);
  await mp.evaluate(() => window.openOwnProfile());
  await mp.waitForTimeout(650);
  await mp.tap('.prof-bar [data-act="back"]');
  await mp.waitForTimeout(600);
  const pBack = await mp.evaluate(() => ({ nav: state.nav, room: state.room, hidden: document.getElementById('view-host').classList.contains('hidden') }));
  rec('ux/profile-back-to-chats', pBack.nav === 'chats' && !pBack.room && pBack.hidden, pBack);

  /* ── 13. empty pane: no gradient wash/glow behind the empty state ───────── */
  const emptyFx = await mp.evaluate(() => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;height:400px';
    document.body.appendChild(host);
    let out = {};
    try {
      if (typeof vxEmptyPane === 'function') vxEmptyPane(host, { title: 'خالی', sub: 'توضیح', action: 'انجام' });
      const pane = host.querySelector('.vx-empty-pane');
      const cs = pane ? getComputedStyle(pane) : null;
      const legacy = document.createElement('div');
      legacy.className = 'empty-state';
      host.appendChild(legacy);
      out = {
        hasPane: !!pane,
        glow: host.querySelectorAll('.vx-empty-glow').length,
        paneBgImg: cs ? cs.backgroundImage : null,
        paneBgCol: cs ? cs.backgroundColor : null,
        legacyBgImg: getComputedStyle(legacy).backgroundImage,
        act: !!host.querySelector('.vx-empty-act'),
      };
    } catch (e) { out = { err: String(e) }; }
    host.remove();
    return out;
  });
  rec('ux/empty-state-no-gradient', !!(emptyFx.hasPane && emptyFx.glow === 0 && emptyFx.paneBgImg === 'none' && emptyFx.legacyBgImg === 'none' && emptyFx.act), emptyFx);

  const errs = [...D.errs.map(e => 'D: ' + e), ...M.errs.map(e => 'M: ' + e), ...R.errs.map(e => 'R: ' + e)];
  rec('ux/no-page-errors', errs.length === 0, errs.slice(0, 4));

  await D.ctx.close(); await M.ctx.close(); await R.ctx.close(); await browser.close(); proc.kill();
  const bad = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'ux-report.json'), JSON.stringify({ results }, null, 2));
  console.log('\nSUMMARY ' + (results.length - bad.length) + ' / ' + results.length);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
