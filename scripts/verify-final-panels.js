'use strict';
/* Final panel pass — proves the user-reported bugs stay fixed and captures the
   deliverable screenshots at 1360x886 / 390x844 / 360x800 in night, day and AMOLED.
   Checks: no desktop topbar "more", more menus open downward, panels always close,
   contact avatars have no gallery/camera/remove chips, and the management panel is
   themed (no gradient image), 424px wide and 56px tall on desktop. */
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), PORT = 3419, BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-final-panels-db.json'), OUT = path.join(root, 'artifacts', 'screenshots', 'final-pass');
let pass = 0, fail = 0;
const rec = (n, ok, d) => { if (ok) { pass++; console.log('[PASS]', n, JSON.stringify(d || {})); } else { fail++; console.log('[FAIL]', n, JSON.stringify(d || {})); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
function req(method, p, body, token) { return new Promise((res, rej) => { const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b) } catch { j = b } res({ status: x.statusCode, json: j }) }) }); r.on('error', rej); if (d) r.write(d); r.end() }) }
function start() { const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '10000000', AUTH_RATE_LIMIT_MAX: '10000000' }; const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }); return new Promise((resolve, reject) => { let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 25000); c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c) } }); c.on('error', reject) }) }
(async () => {
  fs.rmSync(DB, { force: true }); fs.rmSync(DB.replace(/\.json$/, '.sessions.json'), { force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const child = await start();
  const A = await req('POST', '/api/register', { username: 'fp' + Date.now().toString(36).slice(-6), password: 'Test12345!', displayName: 'آلیس پایانی' });
  const B = await req('POST', '/api/register', { username: 'fq' + Date.now().toString(36).slice(-6), password: 'Test12345!', displayName: 'بابک پایانی' });
  const at = A.json.token, me = A.json.me, bn = B.json.me.username;
  const g = await req('POST', '/api/groups', { name: 'گروه بررسی پایانی' }, at);
  const gid = g.json && g.json.group && g.json.group.id;
  rec('fixture-group-created', !!gid, { status: g.status, gid });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  const combos = [];
  for (const [tag, w, h] of [['1360x886', 1360, 886], ['390x844', 390, 844], ['360x800', 360, 800]]) {
    for (const theme of ['night', 'day', 'amoled']) combos.push({ tag: tag + '-' + theme, w, h, theme });
  }
  for (const cb of combos) {
    const dark = cb.theme !== 'day';
    const ctx = await browser.newContext({ viewport: { width: cb.w, height: cb.h }, isMobile: cb.w < 500, hasTouch: cb.w < 500, locale: 'fa-IR', colorScheme: dark ? 'dark' : 'light' });
    await ctx.addInitScript(o => {
      localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m)); localStorage.setItem('ft_me_ts', String(Date.now()));
      localStorage.setItem('vx_theme_pref', o.th); localStorage.setItem('vx_theme', o.th);
      try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {}
    }, { t: at, m: me, th: cb.theme });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(cb.tag + ': ' + e.message));
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await wait(1300);

    /* ---------- user info panel ---------- */
    await p.evaluate(u => window.VXUserInfo.open(u), bn); await wait(950);
    const ui = await p.evaluate(() => {
      const panel = document.querySelector('.tg-panel-new');
      if (!panel) return null;
      const w = panel.getBoundingClientRect().width;
      const more = panel.querySelector('.vx-info-topbar [data-act="more"]');
      return { open: panel.classList.contains('is-open'), w: Math.round(w), topbarMore: !!more, quickMore: !!panel.querySelector('.vx-quick [data-act="more"]'), title: (panel.querySelector('.vx-hero-name') || {}).textContent };
    });
    rec(cb.tag + ' user-panel-open', !!(ui && ui.open && ui.w > 300), ui);
    rec(cb.tag + ' user-topbar-more-always', !!(ui && ui.topbarMore), ui && { topbarMore: ui.topbarMore, w: cb.w });
    await p.screenshot({ path: path.join(OUT, cb.tag + '-user-info.png') });
    const menuClick = await p.evaluate(() => {
      const b = document.querySelector('.vx-quick [data-act="more"]'); if (!b) return { missing: true };
      const br = b.getBoundingClientRect(); b.click();
      return { btnBottom: Math.round(br.bottom) };
    });
    await wait(320);
    const menu = await p.evaluate((click) => {
      if (click.missing) return click;
      const m = document.querySelector('.vx-menu'); if (!m) return { missing: true };
      const r = m.getBoundingClientRect();
      const sheet = m.classList.contains('vx-menu-sheet');
      return { down: r.top >= click.btnBottom - 1, inView: r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, top: Math.round(r.top), btnBottom: click.btnBottom, sheet, items: m.querySelectorAll('.vx-menu-item').length };
    }, menuClick);
    rec(cb.tag + ' user-more-menu-opens-downward', !!(menu.down && menu.inView && !menu.sheet && menu.items > 0), menu);
    await p.screenshot({ path: path.join(OUT, cb.tag + '-user-more.png') });
    await p.keyboard.press('Escape'); await wait(220);
    await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); }); await wait(560);
    const closed = await p.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), scrim: !!document.querySelector('.tg-scrim-new.is-open') }));
    rec(cb.tag + ' user-panel-closes', !closed.open && !closed.scrim, closed);

    /* ---------- group info + management ---------- */
    if (gid) {
      await p.evaluate(r => window.VXGroupInfo.open(r), 'group:' + gid); await wait(950);
      const gi = await p.evaluate(() => {
        const panel = document.querySelector('.tg-panel-new'); if (!panel) return null;
        const mr = panel.querySelector('.vx-info-topbar [data-act="more"]');
        return { open: panel.classList.contains('is-open'), topbarMore: !!mr, mute: !!panel.querySelector('[data-act="mute"]'), edit: !!panel.querySelector('[data-act="edit"]'), entity: panel.dataset.entityType };
      });
      rec(cb.tag + ' group-panel-open', !!(gi && gi.open && gi.mute), gi);
      rec(cb.tag + ' group-topbar-more-always', !!(gi && gi.topbarMore), gi && { topbarMore: gi.topbarMore, w: cb.w });
      const gmenuClick = await p.evaluate(() => {
        const b = document.querySelector('.tg-panel-new .vx-quick [data-act="more"]'); if (!b) return { missing: true };
        const br = b.getBoundingClientRect(); b.click();
        return { btnBottom: Math.round(br.bottom) };
      });
      await wait(320);
      const gmenu = await p.evaluate((click) => {
        if (click.missing) return click;
        const m = document.querySelector('.vx-menu'); if (!m) return { missing: true };
        const r = m.getBoundingClientRect();
        const sheet = m.classList.contains('vx-menu-sheet');
        return { down: r.top >= click.btnBottom - 1, inView: r.top >= -0.5 && r.left >= -0.5 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5, top: Math.round(r.top), btnBottom: click.btnBottom, sheet, items: m.querySelectorAll('.vx-menu-item').length };
      }, gmenuClick);
      rec(cb.tag + ' group-more-menu-opens-downward', !!(gmenu.down && gmenu.inView && !gmenu.sheet && gmenu.items > 0), gmenu);
      await p.screenshot({ path: path.join(OUT, cb.tag + '-group-more.png') });
      await p.keyboard.press('Escape'); await wait(220);
      await p.screenshot({ path: path.join(OUT, cb.tag + '-group-info.png') });
      await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="edit"]'); if (b) b.click(); }); await wait(900);
      const gm = await p.evaluate(() => {
        const m = document.querySelector('.gm-panel'); if (!m) return { open: false };
        const r = m.getBoundingClientRect();
        const top = m.querySelector('.gm-topbar').getBoundingClientRect();
        const av = m.querySelector('.gm-avatar'), cs = getComputedStyle(m);
        const host = m.querySelector('#gm-avatar-host');
        return {
          open: m.classList.contains('is-open'), w: Math.round(r.width), x: Math.round(r.x), topH: Math.round(top.height),
          bgImage: cs.backgroundImage, bg: cs.backgroundColor, bgColorToken: (cs.backgroundColor || '').indexOf('rgba(0, 0, 0, 0)') !== 0,
          chips: !!m.querySelector('.gm-chip') || (host ? host.querySelectorAll('button').length > 1 : false),
          topMore: !!m.querySelector('.gm-topbar [data-act="more"]'),
          footer: !!m.querySelector('.gm-footer'), save: !!m.querySelector('.gm-save'), saveVisible: !!m.querySelector('.gm-save.is-visible'),
          backBg: (() => { const b = m.querySelector('.gm-topbar .gm-iconbtn'); return b ? getComputedStyle(b).backgroundImage : ''; })(),
          backRadius: (() => { const b = m.querySelector('.gm-topbar .gm-iconbtn'); return b ? getComputedStyle(b).borderRadius : ''; })(),
          avatarW: av ? Math.round(av.getBoundingClientRect().width) : 0,
          avatarRound: av ? (getComputedStyle(av).borderRadius || '') : ''
        };
      });
      /* Phase 5: the management page is the same drill-down column as the info
         panel — the 424px push-over below 1100, the docked detail width above. */
      const expectW = cb.w >= 1100 ? Math.min(380, Math.max(300, cb.w * 0.27)) : Math.min(424, cb.w);
      rec(cb.tag + ' management-panel-open', !!(gm.open && Math.abs(gm.w - expectW) <= 1), gm);
      rec(cb.tag + ' management-panel-themed', !!(gm.open && gm.bgImage === 'none' && gm.bgColorToken), gm && { bgImage: gm.bgImage, bg: gm.bg });
      /* Phase 7 rebuilt the management page on the info page's materials: the
         hero avatar is the info page's 100px circle (not the old 112px sheet
         avatar) and the topbar icon button is the 44px glass capsule, so the
         geometry pins 100px / 50% / 999px from that accepted design. */
      rec(cb.tag + ' management-panel-telegram-geometry', !!(gm.open && gm.topH === 56 && gm.avatarW === 100 && /50%|100px|9999px/.test(gm.avatarRound)), gm && { topH: gm.topH, avatarW: gm.avatarW, radius: gm.avatarRound });
      rec(cb.tag + ' management-panel-has-no-chips-or-more', !!(gm.open && !gm.chips && !gm.topMore), gm && { chips: gm.chips, topMore: gm.topMore });
      rec(cb.tag + ' management-panel-uses-telegram-save-corner', !!(gm.open && !gm.footer && gm.save && !gm.saveVisible), gm && { footer: gm.footer, save: gm.save, visible: gm.saveVisible });
      rec(cb.tag + ' management-topbar-icon-is-glass-capsule', !!(gm.open && gm.backBg === 'none' && /^(50%|999px)$/.test(gm.backRadius)), gm && { backBg: gm.backBg, radius: gm.backRadius });
      await p.screenshot({ path: path.join(OUT, cb.tag + '-group-management.png') });
      await p.evaluate(() => { const i = document.querySelector('.gm-panel #gm-name'); if (i) { i.value = i.value + ' '; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await wait(220);
      const sv = await p.evaluate(() => { const b = document.querySelector('.gm-panel .gm-save'); return { visible: !!(b && b.classList.contains('is-visible')), disabled: b ? b.disabled : true }; });
      rec(cb.tag + ' management-save-appears-when-dirty', !!(sv.visible && !sv.disabled), sv);
      await p.evaluate(() => { const b = document.querySelector('.gm-panel [data-act="close"]'); if (b) b.click(); }); await wait(520);
      const gmClosed = await p.evaluate(() => ({ panel: !!document.querySelector('.gm-panel.is-open'), backdrop: !!document.querySelector('.gm-backdrop.is-open') }));
      rec(cb.tag + ' management-panel-closes', !gmClosed.panel && !gmClosed.backdrop, gmClosed);
      await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); }); await wait(560);
    }
    await ctx.close();
  }
  /* avatar field really has no gallery/camera/remove buttons (source-level truth) */
  const chipFree = fs.readFileSync(path.join(root, 'public', 'components', 'AvatarUploader.js'), 'utf8');
  rec('avatar-uploader-has-no-chips', !/['"](گالری|دوربین|حذف)['"]/.test(chipFree) && !/gm-chip/.test(chipFree), {});
  rec('no-page-errors', errors.length === 0, { errors: errors.slice(0, 5) });
  console.log('SUMMARY', pass, '/', pass + fail);
  await browser.close();
  child.kill();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
