'use strict';
/* Measures every screen's floating shell and writes docs/parity/shell.spec.md.
   Usage: node scripts/measure-shell.js
   The emitted Markdown ends with a machine-readable JSON block that
   scripts/verify-shell.js uses as the source of truth. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('../node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VX_SHELL_PORT || 3561);
const DB = path.join(ROOT, '.tmp-shell-' + PORT + '.json');
const OUT = path.join(ROOT, 'docs', 'parity', 'shell.spec.md');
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

/* Page registry. `header` is the floating three-piece row, `title` is the
   glass capsule inside it, `pageRoot` is the surface that must be --tg-bg
   (or --tg-chat-bg in a room). */
const PAGES = [
  { id: 'chats', header: '.cl-head', title: '#chat-list-column .cl-title', pageRoot: '#chat-list-column', first: '#cl-items .chat-item', root: true },
  { id: 'contacts', header: '#view-host > .view-head', title: '#view-host > .view-head .tg-head-title', pageRoot: '#view-host .view-body', first: '#view-host .view-body > *', root: true },
  { id: 'settings', header: '#view-host > .view-head', title: '#view-host > .view-head .tg-head-title', pageRoot: '#view-host .view-body', first: '#view-host .view-body > *', root: true },
  { id: 'settings-privacy', header: '#view-host > .view-head', title: '#view-host > .view-head .tg-head-title', pageRoot: '#view-host .view-body', first: '#view-host .view-body > *', root: false },
  { id: 'settings-appearance', header: '#view-host > .view-head', title: '#view-host > .view-head .tg-head-title', pageRoot: '#view-host .view-body', first: '#view-host .view-body > *', root: false },
  { id: 'profile-edit', header: '#view-host > .view-head', title: '#view-host > .view-head .tg-head-title', pageRoot: '#view-host .view-body', first: '#view-host .view-body > *', root: false },
  { id: 'own-profile', header: '.prof-bar', title: '.prof-bar-title', pageRoot: '.prof-page', first: '.prof-scroll > *', root: true },
  { id: 'user-profile', header: '.vx-info-topbar', title: '.vx-topbar-center', pageRoot: '.vx-info-panel', first: '.vx-info-scroll > *', root: false, info: true },
  { id: 'channel-info', header: '.vx-info-topbar', title: '.vx-topbar-center', pageRoot: '.vx-info-panel', first: '.vx-info-scroll > *', root: false, info: true },
  { id: 'group-info', header: '.vx-info-topbar', title: '.vx-topbar-center', pageRoot: '.vx-info-panel', first: '.vx-info-scroll > *', root: false, info: true },
  { id: 'group-room', header: '.conv-head', title: '.conv-title-pill', pageRoot: '#conversation', first: '#conv-main > *', root: false, chat: true },
];

const MEASURE = `(opts) => {
  const q = (s) => document.querySelector(s);
  const cs = (el) => el ? getComputedStyle(el) : null;
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const resolve = (v) => { const d = document.createElement('i'); d.style.cssText = 'position:absolute;left:-9999px;top:0;background:var(' + v + ')'; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; };
  const header = q(opts.header);
  const title = q(opts.title);
  const pageRoot = q(opts.pageRoot);
  const pill = q('.vx-pill');
  const kids = header ? [...header.children].filter((c) => { const s = cs(c); return s.display !== 'none' && s.visibility !== 'hidden'; }).map((c) => ({ cls: c.className, box: box(c) })) : [];
  const rows = [...document.querySelectorAll('.vx-info-row')].map((r) => {
    const label = r.querySelector('.vx-info-label');
    const value = r.querySelector('.vx-info-value');
    const ordered = [...r.querySelectorAll('.vx-info-label, .vx-info-value')];
    return {
      cls: r.className,
      label: label ? label.textContent.trim() : null,
      value: value ? value.textContent.trim().slice(0, 80) : null,
      labelBeforeValue: !!(label && value && ordered.indexOf(label) < ordered.indexOf(value)),
      labelAboveValue: !!(label && value && label.getBoundingClientRect().top <= value.getBoundingClientRect().top + 0.5),
      kids: [...r.children].map((c) => c.className),
    };
  });
  const after = pageRoot ? getComputedStyle(pageRoot, '::after') : null;
  const first = opts.first ? q(opts.first) : null;
  return {
    viewport: { w: innerWidth, h: innerHeight },
    vars: { bg: resolve('--tg-bg'), chatBg: resolve('--tg-chat-bg') },
    header: header ? { cls: header.className, box: box(header), bg: cs(header).backgroundColor, gap: cs(header).gap, position: cs(header).position } : null,
    kids,
    title: title ? { box: box(title), bg: cs(title).backgroundColor, border: cs(title).borderTopColor, blur: cs(title).backdropFilter, radius: cs(title).borderRadius } : null,
    pageRoot: pageRoot ? { cls: pageRoot.className, box: box(pageRoot), bg: cs(pageRoot).backgroundColor } : null,
    pill: pill ? { display: cs(pill).display, box: box(pill), bg: cs(pill).backgroundColor } : null,
    first: first ? { cls: first.className, y: first.getBoundingClientRect().y } : null,
    after: after ? { height: after.height } : null,
    padBottom: pageRoot ? cs(pageRoot).paddingBottom : null,
    rows,
  };
}`;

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
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '1e7', AUTH_RATE_LIMIT_MAX: '1e7' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let buf = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    child.stdout.on('data', (d) => { buf += d.toString(); if (buf.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(); } });
    child.on('error', reject);
  });

  const stamp = Date.now().toString(36).slice(-5);
  const me = (await req('POST', '/api/register', { username: 'ms' + stamp, password: 'Test12345!', displayName: 'مدیر کانال' })).json;
  const other = (await req('POST', '/api/register', { username: 'mb' + stamp, password: 'Test12345!', displayName: 'سارا محمدی' })).json;
  const ch = (await req('POST', '/api/groups', { name: 'کانال خبری', type: 'channel', description: 'کانال رسمی اخبار روزانه که همه‌چیز را پوشش می‌دهد و متن آن برای تست شکستن خط طولانی است.' }, me.token)).json;
  const gr = (await req('POST', '/api/groups', { name: 'گروه دوستان', type: 'group' }, me.token)).json;
  await req('POST', '/api/groups/' + gr.group.id + '/members', { username: other.me.username }, me.token);
  await req('POST', '/api/messages', { roomId: 'group:' + gr.group.id, text: 'سلام به همه' }, me.token);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const measured = {};
  for (const pref of ['dark', 'light']) {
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
    measured[pref] = {};
    for (const p of PAGES) {
      const page = await ctx.newPage();
      await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
      await wait(2000);
      await page.evaluate(OPEN, { id: p.id, arg: p.id === 'channel-info' ? 'group:' + ch.group.id : 'group:' + gr.group.id, uname: other.me.username });
      await wait(1500);
      measured[pref][p.id] = await page.evaluate(`(${MEASURE})(${JSON.stringify({ header: p.header, title: p.title, pageRoot: p.pageRoot, first: p.first })})`);
      await page.close();
    }
    await ctx.close();
  }
  await browser.close(); child.kill();

  const round = (n) => Math.round(n * 100) / 100;
  const night = measured.dark;
  const day = measured.light;
  const ref = night.chats;
  const geometry = {
    headerTop: round(ref.header.box.y),
    headerHeight: round(ref.header.box.h),
    sideInset: round(ref.header.box.x),
    gap: round(parseFloat(ref.header.gap)),
    piece: round(Math.min(...ref.kids.map((k) => k.box.h))),
    pillHeight: round(ref.pill.box.h),
    pillInset: round(ref.pill.box.x),
    pillBottom: round(ref.viewport.h - (ref.pill.box.y + ref.pill.box.h)),
  };
  const themes = {};
  for (const [name, data] of [['night', night], ['day', day]]) {
    const t = data.chats.title;
    themes[name] = {
      bg: data.chats.vars.bg,
      chatBg: (data['group-room'] && data['group-room'].pageRoot && data['group-room'].pageRoot.bg) || data.chats.vars.chatBg,
      glassBg: t.bg,
      glassBorder: t.border,
      glassBlur: t.blur,
      pillBg: data.chats.pill.bg,
    };
  }
  const pages = {};
  for (const p of PAGES) {
    pages[p.id] = {
      header: p.header,
      title: p.title,
      pageRoot: p.pageRoot,
      root: !!p.root,
      info: !!p.info,
      chat: !!p.chat,
      measured: {
        night: {
          header: measured.dark[p.id].header && measured.dark[p.id].header.box,
          pageBg: measured.dark[p.id].pageRoot && measured.dark[p.id].pageRoot.bg,
          pill: measured.dark[p.id].pill,
          first: measured.dark[p.id].first,
          after: measured.dark[p.id].after,
          padBottom: measured.dark[p.id].padBottom,
          rows: measured.dark[p.id].rows,
        },
        day: {
          header: measured.light[p.id].header && measured.light[p.id].header.box,
          pageBg: measured.light[p.id].pageRoot && measured.light[p.id].pageRoot.bg,
          pill: measured.light[p.id].pill,
          first: measured.light[p.id].first,
          after: measured.light[p.id].after,
          padBottom: measured.light[p.id].padBottom,
          rows: measured.light[p.id].rows,
        },
      },
    };
  }
  const machine = { viewport: { w: 390, h: 844 }, geometry, themes, pages };

  const diff = (id, theme) => {
    const m = measured[theme][id];
    const h = m.header && m.header.box;
    return (h ? [h.x, h.y, h.w, h.h].map((v) => Math.round(v)) : null);
  };
  let md = '# Screen shell specification\n\n';
  md += 'Generated by `scripts/measure-shell.js` from the running app at 390×844, DPR 2,\n';
  md += 'RTL. Every screen is built from the same three floating pieces (leading,\n';
  md += 'title capsule, trailing) over a page surface, with the floating pill only on\n';
  md += 'root tabs. Values are computed CSS from the running build, not constants.\n\n';
  md += '## Normative geometry\n\n';
  md += '| Slot | Value |\n|---|---|\n';
  md += '| header height | ' + geometry.headerHeight + ' px |\n';
  md += '| header top offset | ' + geometry.headerTop + ' px |\n';
  md += '| side inset | ' + geometry.sideInset + ' px |\n';
  md += '| gap between pieces | ' + geometry.gap + ' px |\n';
  md += '| leading / trailing piece | ' + geometry.piece + '×' + geometry.piece + ' px |\n';
  md += '| title capsule height | ' + geometry.headerHeight + ' px |\n';
  md += '| pill height | ' + geometry.pillHeight + ' px |\n';
  md += '| pill side inset | ' + geometry.pillInset + ' px |\n';
  md += '| pill bottom offset | ' + geometry.pillBottom + ' px |\n\n';
  md += '## Theme materials\n\n';
  md += '| Token | Night | Day |\n|---|---|---|\n';
  md += '| page background (`--tg-bg`) | `' + themes.night.bg + '` | `' + themes.day.bg + '` |\n';
  md += '| chat background (`--tg-chat-bg`) | `' + themes.night.chatBg + '` | `' + themes.day.chatBg + '` |\n';
  md += '| glass fill | `' + themes.night.glassBg + '` | `' + themes.day.glassBg + '` |\n';
  md += '| glass hairline | `' + themes.night.glassBorder + '` | `' + themes.day.glassBorder + '` |\n';
  md += '| glass blur | `' + themes.night.glassBlur + '` | `' + themes.day.glassBlur + '` |\n';
  md += '| pill fill | `' + themes.night.pillBg + '` | `' + themes.day.pillBg + '` |\n\n';
  md += '## Surface ladder\n\n';
  md += 'Four levels, one set of tokens (`public/tg/tokens.css`), no screen-local fills.\n\n';
  md += '| Level | Role | Night | Day |\n|---|---|---|---|\n';
  md += '| L0 | page / thread canvas | `#000000` | `#efeff4` |\n';
  md += '| L1 | solid panels (list, sidebar, info) | `#1c1c1d` | `#ffffff` |\n';
  md += '| L2 | floating glass chrome (headers, toolbars) | `rgba(44,48,62,.56)` + `blur(24px) saturate(1.8)` | `rgba(242,242,247,.88)` + `blur(24px) saturate(1.8)` |\n';
  md += '| L3 | menus / sheets | `rgba(20,22,30,.72)` + `blur(24px) saturate(1.4)` | `rgba(255,255,255,.78)` + `blur(24px) saturate(1.4)` |\n\n';
  md += 'Hairline: `rgba(255,255,255,.08)` night / `rgba(0,0,0,.08)` day; the strong\n';
  md += 'variant `.13` / `.12` is reserved for the glass pieces. Radii: `999` chrome,\n';
  md += '`20` menus, `14` rows inside a menu, `28` sheet top. The blue→indigo accent\n';
  md += 'gradient (`#3e88f7 → #5b5be6` night, `#0088ff → #4b4bd6` day) is used only by\n';
  md += 'the active nav row and primary actions.\n\n';
  md += '## Menus — one component (`VXMenu`)\n\n';
  md += 'Every menu and action sheet is `public/tg/menu.js` + `public/tg/menu.css`.\n';
  md += 'No screen owns a menu surface.\n\n';
  md += '| Property | Desktop `>= 700px` | Mobile `< 700px` |\n|---|---|---|\n';
  md += '| surface | popover anchored to the trigger / pointer | bottom sheet |\n';
  md += '| width | `264px` (`max: 100vw - 16px`) | full width |\n';
  md += '| radius | `20px` | `28px` top, `0` bottom |\n';
  md += '| max height | `min(82vh, 660px)`, scrolled to a whole-row cut | `82vh` |\n';
  md += '| placement | below the anchor, flips above, clamped 8px to the viewport; RTL flips the inline edge | anchored to the bottom edge |\n';
  md += '| item | `44px` row, 20px icon at inline-start, 12px gap, label `text-align:start` | same |\n';
  md += '| separators | one hairline between groups, never per item | same |\n';
  md += '| destructive | red text + icon, tinted red hover | same |\n';
  md += '| enter | `scale(.96) → 1`, 140ms from the anchor origin | `translateY(14px) → 0`, 140ms |\n';
  md += '| exit | 110ms fade | 220ms slide down |\n';
  md += '| grabber | — | 36×4px, 22% text |\n';
  md += '| dismissal | Esc, outside `pointerdown`, anchor-aware | Esc, scrim tap, drag > 90px |\n';
  md += '| keyboard | Tab/Shift+Tab cycle, ↑/↓ move, Home/End, Enter/Space | same |\n';
  md += '| roles | `menu` + `menuitem` / `menuitemcheckbox`, `aria-checked`, `aria-disabled` | `dialog` + `aria-modal` |\n';
  md += '| motion | disabled under `prefers-reduced-motion` | same |\n\n';
  md += 'The panel is a programmatic focus target (`tabindex=-1`, no outline) so a\n';
  md += 'pointer-opened menu never paints a focus ring on its first row; a keyboard\n';
  md += 'open lands on the first item.\n\n';
  md += '## Desktop layout\n\n';
  md += '| Breakpoint | Columns | Notes |\n|---|---|---|\n';
  md += '| `< 700px` | mobile shell | floating pill on root tabs only; drawer `min(300px,84vw)` with scrim + `blur(3px)` |\n';
  md += '| `>= 700px` | `72px` icon rail + `clamp(300px,26vw,360px)` list + `minmax(0,1fr)` thread | no bottom pill, no drawer; 56px glass toolbar per pane |\n';
  md += '| `>= 1100px` | `240px` sidebar + list + thread + `340px` docked info | sidebar rows are 44px with the label; logo mark hidden in the 72px rail |\n';
  md += '| `>= 1500px` | capped at `1440px`, centred | L0 surrounds the capped frame |\n\n';
  md += 'Settings is master/detail: the list stays in the rail/list region, the detail\n';
  md += 'pane is capped at `720px`. The empty thread state is an ambient gradient\n';
  md += '(`--vx-empty-grad`) with the vortex mark. Chat bubbles stay physical in both\n';
  md += 'directions; only the chrome mirrors.\n\n';
  md += '## Pages\n\n';
  md += '| Page | Header | Page surface | Root tab |\n|---|---|---|---|\n';
  for (const p of PAGES) md += '| `' + p.id + '` | `' + p.header + '` | `' + p.pageRoot + '` | ' + (p.root ? 'yes' : 'no') + ' |\n';
  md += '\nHeader boxes measured at Night / Day (x, y, w, h):\n\n';
  for (const p of PAGES) md += '- `' + p.id + '`: `' + diff(p.id, 'dark') + '` / `' + diff(p.id, 'light') + '`\n';

  md += '\n## Machine-readable\n\n```json\n' + JSON.stringify(machine, null, 2) + '\n```\n';
  fs.writeFileSync(OUT, md, 'utf8');
  console.log('wrote', path.relative(ROOT, OUT));
  console.log('geometry', JSON.stringify(geometry));
  console.log('themes', JSON.stringify(themes));
})().catch((e) => { console.error(e); process.exit(1); });
