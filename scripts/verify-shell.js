'use strict';
/* Verifies the unified floating shell on every screen, in both themes and both
   directions, against docs/parity/shell.spec.md.
   Usage: node scripts/verify-shell.js
   Exits non-zero on the first page that breaks the contract. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('../node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VX_VERIFY_PORT || 3562);
const DB = path.join(ROOT, '.tmp-verify-shell-' + PORT + '.json');
const SPEC_FILE = path.join(ROOT, 'docs', 'parity', 'shell.spec.md');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, tol) => Math.abs(a - b) <= tol;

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

function readSpec() {
  if (!fs.existsSync(SPEC_FILE)) throw new Error('missing ' + SPEC_FILE + ' — run scripts/measure-shell.js');
  const md = fs.readFileSync(SPEC_FILE, 'utf8');
  const blocks = [...md.matchAll(/```json\n([\s\S]*?)\n```/g)];
  if (!blocks.length) throw new Error('no machine-readable block in ' + SPEC_FILE);
  return JSON.parse(blocks[blocks.length - 1][1]);
}

/* Per-page contract. `mirror` says which piece must sit on which side of the
   screen in RTL; the LTR pass checks it swaps sides. */
const PAGES = [
  { id: 'chats', open: 'chats', first: '#cl-items .chat-item', last: '#cl-items .chat-item:last-child', minFirst: 140, footer: 'list', float: '.cl-top', mirror: [{ sel: '#cl-new', rtl: 'left' }, { sel: '#cl-menu', rtl: 'right' }] },
  { id: 'contacts', open: 'contacts', first: '#view-host .view-body > *', last: '#view-host .view-body > *:last-child', minFirst: 59.5, footer: 'view', mirror: [{ sel: '#view-host > .view-head .view-back', rtl: 'right' }, { sel: '#view-host > .view-head > .vxs-actions', rtl: 'left' }] },
  { id: 'settings', open: 'settings', first: '#view-host .view-body > *', last: '#view-host .view-body > *:last-child', minFirst: 59.5, footer: 'view', mirror: [{ sel: '#view-host > .view-head .view-back', rtl: 'right' }] },
  { id: 'settings-privacy', open: 'settings-privacy', first: '#view-host .view-body > *', last: '#view-host .view-body > *:last-child', minFirst: 59.5, footer: 'none', mirror: [{ sel: '#view-host > .view-head .view-back', rtl: 'right' }] },
  { id: 'settings-appearance', open: 'settings-appearance', first: '#view-host .view-body > *', last: '#view-host .view-body > *:last-child', minFirst: 59.5, footer: 'none', mirror: [{ sel: '#view-host > .view-head .view-back', rtl: 'right' }] },
  { id: 'profile-edit', open: 'profile-edit', first: '#view-host .view-body > *', last: '#view-host .view-body > *:last-child', minFirst: 59.5, footer: 'none', mirror: [{ sel: '#view-host > .view-head .view-back', rtl: 'right' }] },
  { id: 'own-profile', open: 'own-profile', first: '.prof-scroll > *', last: '.prof-scroll > *:last-child', minFirst: 59.5, footer: 'profile', mirror: [{ sel: '.prof-bar [data-act="back"]', rtl: 'right' }] },
  { id: 'user-profile', open: 'user-profile', first: '.vx-info-scroll > *', last: '.vx-info-scroll > *:last-child', minFirst: 59.5, footer: 'none', info: true, mirror: [{ sel: '.vx-info-topbar [data-act="close"]', rtl: 'right' }] },
  { id: 'channel-info', open: 'channel-info', first: '.vx-info-scroll > *', last: '.vx-info-scroll > *:last-child', minFirst: 59.5, footer: 'none', info: true, mirror: [{ sel: '.vx-info-topbar [data-act="close"]', rtl: 'right' }] },
  { id: 'group-info', open: 'group-info', first: '.vx-info-scroll > *', last: '.vx-info-scroll > *:last-child', minFirst: 59.5, footer: 'none', info: true, mirror: [{ sel: '.vx-info-topbar [data-act="close"]', rtl: 'right' }] },
  { id: 'group-room', open: 'group-room', first: null, last: null, minFirst: null, footer: 'none', chat: true, float: '.conv-top', mirror: [{ sel: '.conv-head .back-btn', rtl: 'right' }] },
];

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

const MEASURE = (opts) => {
  const q = (s) => document.querySelector(s);
  const cs = (el) => el ? getComputedStyle(el) : null;
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const alpha = (color) => {
    const m = String(color).match(/rgba?\(([^)]+)\)/); if (!m) return 1;
    const p = m[1].split(',').map((n) => parseFloat(n)); return p.length > 3 ? p[3] : 1;
  };
  const resolveOn = (el, name) => {
    const d = document.createElement('i');
    d.style.cssText = 'position:absolute;left:-9999px;top:0;background:var(' + name + ')';
    el.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c;
  };
  const header = q(opts.header);
  const pageRoot = q(opts.pageRoot);
  const pill = q('.vx-pill');
  const visible = (c) => { const s = cs(c); return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0; };
  const kids = header ? [...header.children].filter(visible).map((c) => ({ cls: c.className, box: box(c) })) : [];
  const opaque = [...document.querySelectorAll('body *')].filter((el) => {
    const s = cs(el); if (!visible(el)) return false;
    if (!['fixed', 'absolute', 'sticky'].includes(s.position)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < innerWidth - 1.5 || r.height < 12 || r.height > 90) return false;
    if (!(r.y < 70 || r.y > innerHeight - 160)) return false;
    return alpha(s.backgroundColor) > 0.9;
  }).map((el) => { const r = el.getBoundingClientRect(); return { cls: (el.id ? '#' + el.id + '.' : '') + el.className, y: Math.round(r.y), h: Math.round(r.height), bg: cs(el).backgroundColor }; });
  const rows = [...document.querySelectorAll('.vx-info-row')].map((r) => {
    const label = r.querySelector('.vx-info-label');
    const value = r.querySelector('.vx-info-value');
    const main = r.querySelector('.vx-info-main');
    const ordered = main ? [...main.children] : [];
    const mainKids = ordered.map((c) => c.className);
    const ls = label ? cs(label) : null, vs = value ? cs(value) : null;
    return {
      cls: r.className,
      toggle: r.classList.contains('vx-info-row-toggle'),
      kids: [...r.children].map((c) => c.className),
      mainKids,
      label: label ? label.textContent.trim() : null,
      value: value ? value.textContent.trim().slice(0, 80) : null,
      labelBeforeValue: !!(label && value && ordered.indexOf(label) >= 0 && ordered.indexOf(label) < ordered.indexOf(value)),
      labelAboveValue: !!(label && value && label.getBoundingClientRect().top <= value.getBoundingClientRect().top + 0.5),
      labelFs: ls ? parseFloat(ls.fontSize) : null,
      valueFs: vs ? parseFloat(vs.fontSize) : null,
      valueDir: value ? value.getAttribute('dir') : null,
      valueWs: vs ? vs.whiteSpace : null,
      valueOverflow: vs ? vs.overflow : null,
      valueEllipsis: vs ? vs.textOverflow : null,
      multiline: r.classList.contains('vx-info-row-multiline'),
    };
  });
  const after = pageRoot ? getComputedStyle(pageRoot, '::after') : null;
  const first = opts.first ? q(opts.first) : null;
  const last = opts.last ? q(opts.last) : null;
  const mirror = {};
  for (const m of opts.mirror) { const el = q(m.sel); mirror[m.sel] = el ? { ...box(el), side: m.rtl } : null; }
  return {
    dir: document.documentElement.getAttribute('dir') || 'rtl',
    viewport: { w: innerWidth, h: innerHeight },
    scrollW: document.documentElement.scrollWidth,
    header: header ? { cls: header.className, box: box(header), bg: cs(header).backgroundColor, gap: cs(header).gap, display: cs(header).display, position: cs(header).position } : null,
    floatLayer: opts.float ? (q(opts.float) ? cs(q(opts.float)).position : null) : null,
    kids,
    pageRoot: pageRoot ? { cls: pageRoot.className, box: box(pageRoot), bg: cs(pageRoot).backgroundColor, varBg: resolveOn(pageRoot, '--tg-bg'), varChatBg: resolveOn(pageRoot, '--tg-chat-bg'), padBottom: parseFloat(cs(pageRoot).paddingBottom) || 0, scrollH: pageRoot.scrollHeight, clientH: pageRoot.clientHeight } : null,
    pill: pill ? { display: cs(pill).display, box: box(pill), bg: cs(pill).backgroundColor } : null,
    first: first ? { box: box(first) } : null,
    last: last ? { box: box(last) } : null,
    after: after ? { height: after.height } : null,
    profilePad: q('.prof-scroll') ? (parseFloat(cs(q('.prof-scroll')).paddingBottom) || 0) : null,
    opaque,
    rows,
    mirror,
    room: opts.chat ? { composer: box(q('.composer')), messagesPadTop: cs(q('#messages')) ? cs(q('#messages')).paddingTop : null } : null,
  };
};

(async () => {
  const spec = readSpec();
  const g = spec.geometry;
  const themes = spec.themes;
  const failures = [];
  const notes = [];
  let runsDone = 0;
  const fail = (where, msg) => failures.push(where + ': ' + msg);
  const check = (where, cond, msg) => { if (!cond) fail(where, msg); };

  fs.rmSync(DB, { force: true });
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '1e7', AUTH_RATE_LIMIT_MAX: '1e7' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let buf = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    child.stdout.on('data', (d) => { buf += d.toString(); if (buf.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(); } });
    child.on('error', reject);
  });

  const stamp = Date.now().toString(36).slice(-5);
  const me = (await req('POST', '/api/register', { username: 'vs' + stamp, password: 'Test12345!', displayName: 'مدیر کانال' })).json;
  const other = (await req('POST', '/api/register', { username: 'vb' + stamp, password: 'Test12345!', displayName: 'سارا محمدی' })).json;
  const ch = (await req('POST', '/api/groups', { name: 'کانال خبری', type: 'channel', description: 'کانال رسمی اخبار روزانه که همه‌چیز را پوشش می‌دهد و متن آن برای تست شکستن خط طولانی است.' }, me.token)).json;
  const gr = (await req('POST', '/api/groups', { name: 'گروه دوستان', type: 'group' }, me.token)).json;
  await req('POST', '/api/groups/' + gr.group.id + '/members', { username: other.me.username }, me.token);
  await req('POST', '/api/messages', { roomId: 'group:' + gr.group.id, text: 'سلام به همه' }, me.token);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const [pref, theme] of [['dark', 'night'], ['light', 'day']]) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      locale: 'fa-IR', colorScheme: pref,
    });
    await ctx.addInitScript((o) => {
      localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m));
      localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', o.pref);
      localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1');
      try { navigator.serviceWorker.register = () => Promise.reject(0); } catch (e) {}
    }, { t: me.token, m: me.me, pref });

    for (const p of PAGES) {
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
      await wait(2000);
      await page.evaluate(OPEN, { id: p.open, arg: p.open === 'channel-info' ? 'group:' + ch.group.id : 'group:' + gr.group.id, uname: other.me.username });
      await wait(1500);
      const specPage = spec.pages[p.id];
      if (!specPage) { fail(theme + '/' + p.id, 'missing from spec'); await page.close(); continue; }
      const opts = { header: specPage.header, pageRoot: specPage.pageRoot, first: p.first, last: p.last, mirror: p.mirror, chat: !!p.chat, float: p.float || null };

      const runs = [];
      const rtl = await page.evaluate(MEASURE, opts);
      runs.push(['rtl', rtl]);
      await page.evaluate(() => { document.documentElement.setAttribute('dir', 'ltr'); });
      await wait(350);
      const ltr = await page.evaluate(MEASURE, opts);
      runs.push(['ltr', ltr]);
      await page.evaluate(() => { document.documentElement.setAttribute('dir', 'rtl'); });

      for (const [dir, m] of runs) {
        runsDone += 1;
        const where = theme + '/' + p.id + '/' + dir;
        if (pageErrors.length) fail(where, 'page errors: ' + pageErrors.slice(0, 2).join(' | '));
        /* 1. roots are built from a shell */
        check(where, !!m.header, 'missing header ' + specPage.header);
        if (!m.header) continue;
        check(where, !!m.pageRoot, 'missing page surface ' + specPage.pageRoot);
        if (!m.pageRoot) continue;
        /* 2. geometry (spec values ±0.5 px) */
        check(where, near(m.header.box.y, g.headerTop, 0.5), 'header top ' + m.header.box.y + ' != ' + g.headerTop);
        check(where, near(m.header.box.h, g.headerHeight, 0.5), 'header height ' + m.header.box.h + ' != ' + g.headerHeight);
        check(where, near(m.header.box.x, g.sideInset, 0.5), 'header inset ' + m.header.box.x + ' != ' + g.sideInset);
        check(where, near(m.header.box.w, m.viewport.w - 2 * g.sideInset, 0.5), 'header width ' + m.header.box.w + ' != viewport - 2*inset');
        check(where, near(parseFloat(m.header.gap) || 0, g.gap, 0.5), 'header gap ' + m.header.gap + ' != ' + g.gap);
        check(where, m.header.display === 'flex', 'header is not a flex row: ' + m.header.display);
        /* A row can sit inside a floating layer (chat list, chat thread) or be
           the floating piece itself (view heads, profile bar, panel topbar). */
        if (p.float) check(where, ['absolute', 'fixed', 'sticky'].includes(m.floatLayer), 'header layer ' + p.float + ' is not floating: ' + m.floatLayer);
        else check(where, ['absolute', 'fixed'].includes(m.header.position), 'header is not floating: ' + m.header.position);
        for (const kid of m.kids) check(where, near(kid.box.h, g.piece, 0.5), 'piece height ' + kid.box.h + ' != ' + g.piece + ' (' + kid.cls + ')');
        check(where, m.scrollW <= m.viewport.w + 1, 'horizontal overflow ' + m.scrollW + ' > ' + m.viewport.w);
        /* 3. page background exactly --bg (chat rooms use --tg-chat-bg) */
        /* A chat is a wallpaper surface: the spec records the effective chat
           token (Night #0b0b0c / Day #fff), so compare to that instead of the
           root --tg-bg. Every other page must equal its own --tg-bg exactly. */
        if (p.chat) {
          check(where, m.pageRoot.bg === themes[theme].chatBg, 'chat bg ' + m.pageRoot.bg + ' != spec ' + themes[theme].chatBg);
        } else {
          check(where, m.pageRoot.bg === m.pageRoot.varBg, 'page bg ' + m.pageRoot.bg + ' != --tg-bg ' + m.pageRoot.varBg);
          check(where, m.pageRoot.bg === themes[theme].bg, 'page bg ' + m.pageRoot.bg + ' != spec ' + themes[theme].bg);
        }
        /* 4. no full-width opaque chrome */
        check(where, m.opaque.length === 0, 'opaque full-width chrome: ' + JSON.stringify(m.opaque));
        check(where, m.header.bg === 'rgba(0, 0, 0, 0)' || m.header.bg === 'transparent', 'header paints a background: ' + m.header.bg);
        /* 5. tab bar only on roots */
        if (specPage.root) {
          check(where, m.pill && m.pill.display === 'flex', 'root tab bar hidden');
          if (m.pill) {
            check(where, near(m.pill.box.h, g.pillHeight, 0.5), 'pill height ' + m.pill.box.h + ' != ' + g.pillHeight);
            check(where, near(m.pill.box.x, g.pillInset, 0.5), 'pill inset ' + m.pill.box.x + ' != ' + g.pillInset);
            check(where, near(m.viewport.h - (m.pill.box.y + m.pill.box.h), g.pillBottom, 0.5), 'pill bottom offset wrong');
            check(where, m.pill.bg === themes[theme].pillBg, 'pill fill ' + m.pill.bg + ' != ' + themes[theme].pillBg);
          }
        } else {
          check(where, !m.pill || m.pill.display === 'none', 'tab bar visible on a pushed page');
        }
        /* 6. content clears the header and the footer */
        if (p.first && m.first) check(where, m.first.box.y >= (p.minFirst != null ? p.minFirst : g.headerTop + g.headerHeight) - 0.5, 'first content y ' + m.first.box.y + ' under the header');
        if (specPage.root) {
          if (p.footer === 'list') check(where, m.pageRoot.padBottom >= 70, 'list footer padding ' + m.pageRoot.padBottom);
          if (p.footer === 'view') check(where, m.after && parseFloat(m.after.height) >= 70, 'view body ::after ' + (m.after && m.after.height));
          if (p.footer === 'profile') check(where, m.profilePad >= 140, 'profile footer padding ' + m.profilePad);
        }
        if (p.chat && m.room && m.room.composer && m.room.composer.h) {
          check(where, m.room.composer.y + m.room.composer.h <= m.viewport.h + 0.5, 'composer below viewport');
          check(where, parseFloat(m.room.messagesPadTop) >= g.headerTop + g.headerHeight - 0.5, 'messages do not clear the header');
        }
        /* 7. one InfoRow structure everywhere */
        for (const row of m.rows) {
          const label = row.label, value = row.value;
          if (!label || !value) continue;
          check(where, row.labelBeforeValue, 'InfoRow label not before value: ' + label);
          check(where, row.labelAboveValue, 'InfoRow label not above value: ' + label);
          check(where, row.mainKids.join('>') === 'vx-info-label>vx-info-value', 'InfoRow main order ' + row.mainKids.join('>') + ' (' + label + ')');
          const shape = row.kids.join('>');
          const allowed = ['vx-info-ic>vx-info-main>vx-info-copy', 'vx-info-main>vx-info-copy', 'vx-info-ic>vx-info-main', 'vx-info-main', 'vx-info-ic>vx-info-main>vx-toggle', 'vx-info-main>vx-toggle'];
          check(where, allowed.includes(shape), 'InfoRow shell ' + shape + ' (' + label + ')');
          if (!row.toggle) {
            check(where, near(row.labelFs, 13, 0.5), 'InfoRow label size ' + row.labelFs + ' (' + label + ')');
            check(where, near(row.valueFs, 16, 0.5), 'InfoRow value size ' + row.valueFs + ' (' + label + ')');
          }
          if (row.valueDir === 'ltr') {
            check(where, row.valueWs === 'nowrap', 'LTR InfoRow not nowrap: ' + label);
            check(where, row.valueOverflow === 'hidden', 'LTR InfoRow not clipped: ' + label);
          }
          if (row.multiline) check(where, row.valueWs === 'pre-wrap', 'multiline InfoRow not pre-wrap: ' + label);
        }
        /* 8. mirrored in both directions */
        for (const [sel, b] of Object.entries(m.mirror)) {
          check(where, !!b, 'missing mirror piece ' + sel);
          if (!b) continue;
          const center = b.x + b.w / 2;
          if (b.side === 'left') check(where, dir === 'rtl' ? center < m.viewport.w / 2 : center > m.viewport.w / 2, sel + ' not mirrored (' + dir + ')');
          else check(where, dir === 'rtl' ? center > m.viewport.w / 2 : center < m.viewport.w / 2, sel + ' not mirrored (' + dir + ')');
        }
      }
      notes.push(theme + '/' + p.id + ' ok');
      await page.close();
    }
    await ctx.close();
  }
  await browser.close(); child.kill();

  if (failures.length) {
    console.error('SHELL VERIFY FAILED — ' + failures.length + ' issue(s)');
    for (const f of failures) console.error(' - ' + f);
    process.exit(1);
  }
  console.log('SHELL VERIFY PASSED — ' + runsDone + ' page/theme/direction runs');
  console.log(notes.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
