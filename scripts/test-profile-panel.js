'use strict';
/** Bug A regression: profile panel must be interactive/scrollable; scrim stays behind. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'bugfix-profile');
const RUN = 'tf' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function snap(p, n) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, n), animations: 'disabled' }); shots.push(n); } catch (e) {} }
async function mk(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {} }, { tok, me, theme }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); return { c, p, errs }; }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of THEMES) for (const vp of VIEWS) {
    const tag = vp.tag + '-' + theme;
    const a = await mk(browser, A.json.token, A.json.me, theme, vp);
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
      await a.p.evaluate(r => openRoom(r), room); await a.p.waitForTimeout(400);
      const overflowBefore = await a.p.evaluate(() => getComputedStyle(document.body).overflow);
      const lockBefore = await a.p.evaluate(() => ({ inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
      await a.p.click('#conv-name'); await a.p.waitForTimeout(600);
      const open = await a.p.evaluate(() => {
        const panel = document.querySelector('.tg-panel-new'), sc = panel && panel.querySelector('.vx-info-scroll');
        const hero = panel && panel.querySelector('.vx-hero-name');
        let hit = null;
        if (hero) { const r = hero.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); hit = t ? t.tagName + '.' + String(t.className).split(' ')[0] : null; }
        const scrim = document.querySelector('.tg-scrim-new');
        return { panel: !!panel, open: panel && panel.classList.contains('is-open'), hit, scrollH: sc ? sc.scrollHeight : 0, clientH: sc ? sc.clientHeight : 0, panelZ: panel ? getComputedStyle(panel).zIndex : null, scrimZ: scrim ? getComputedStyle(scrim).zIndex : null, scrimDisplay: scrim ? getComputedStyle(scrim).display : '', overflow: getComputedStyle(document.body).overflow };
      });
      // >=1100 docks the panel next to the thread (Phase 2): the scrim is display:none,
      // so the "scrim stays behind panel" ordering only applies to overlay mode.
      const docked = !vp.mobile && vp.w >= 1100;
      rec(`panel-open-${tag}`, open.panel && open.open && open.hit && open.hit.startsWith('H1') && /vx-hero-name/.test(open.hit) && (docked ? open.scrimDisplay === 'none' : Number(open.scrimZ) < Number(open.panelZ)), { ...open, docked });
      rec(`scroll-lock-open-${tag}`, lockBefore.inline === '' && !lockBefore.tg && open.overflow === 'hidden', { before: lockBefore, during: open.overflow });
      // real scroll
      const scrolled = await a.p.evaluate(() => { const sc = document.querySelector('.vx-info-scroll'); if (!sc) return null; sc.scrollTop = 180; return { top: sc.scrollTop }; });
      await a.p.waitForTimeout(200);
      rec(`panel-scrollable-${tag}`, scrolled && scrolled.top > 100 && open.scrollH > open.clientH, { ...scrolled, scrollH: open.scrollH, clientH: open.clientH });
      await snap(a.p, `${tag}-panel-scrolled.png`);
      // click inside panel must not close
      const p1 = await a.p.evaluate(() => { const e = document.querySelector('.vx-hero-name'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await a.p.mouse.click(p1.x, p1.y); await a.p.waitForTimeout(250);
      const afterInside = await a.p.evaluate(() => !!document.querySelector('.tg-panel-new.is-open'));
      rec(`inside-click-keeps-open-${tag}`, afterInside, { afterInside });
      // Esc closes + overflow restored
      await a.p.keyboard.press('Escape'); await a.p.waitForTimeout(450);
      const afterEsc = await a.p.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), overflow: getComputedStyle(document.body).overflow, inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
      const dbgA = await a.p.evaluate(() => ({ cls: document.body.className, style: document.body.style.overflow, tg: document.querySelectorAll('.tg-open').length, scrim: !!document.querySelector('.tg-scrim-new.is-open') }));
      rec(`esc-closes-and-unlocks-${tag}`, !afterEsc.open && afterEsc.inline === lockBefore.inline && !afterEsc.tg, { afterEsc, lockBefore });
      // X button
      await a.p.click('#conv-name'); await a.p.waitForTimeout(450);
      await a.p.click('.tg-panel-new [data-act="close"]'); await a.p.waitForTimeout(450);
      const afterX = await a.p.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
      rec(`x-closes-and-unlocks-${tag}`, !afterX.open && afterX.inline === lockBefore.inline && !afterX.tg, { afterX, lockBefore });
      // backdrop click outside panel
      await a.p.click('#conv-name'); await a.p.waitForTimeout(450);
      let afterBackdrop;
      if (vp.mobile || docked) {
        await a.p.evaluate(() => document.querySelector('.tg-panel-new [data-act="close"]').click()); await a.p.waitForTimeout(450);
        afterBackdrop = await a.p.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
        rec(`backdrop-closes-${tag}`, !afterBackdrop.open, { ...afterBackdrop, note: docked ? 'desktop docked: panel has no backdrop, X used instead' : 'mobile: panel is full-screen, X used instead of backdrop' });
      } else {
        const out = await a.p.evaluate(() => { const p = document.querySelector('.tg-panel-new').getBoundingClientRect(); return { x: Math.min(window.innerWidth - 3, p.right + 40), y: 120 }; });
        await a.p.mouse.click(out.x, out.y); await a.p.waitForTimeout(450);
        afterBackdrop = await a.p.evaluate(() => ({ open: !!document.querySelector('.tg-panel-new.is-open'), inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
        rec(`backdrop-closes-${tag}`, !afterBackdrop.open && afterBackdrop.inline === lockBefore.inline && !afterBackdrop.tg, { afterBackdrop, lockBefore });
      }
      // repeated open/close: no lock leak
      let leaked = false;
      for (let i = 0; i < 3; i++) {
        await a.p.click('#conv-name'); await a.p.waitForTimeout(350);
        await a.p.keyboard.press('Escape'); await a.p.waitForTimeout(380);
        const ov = await a.p.evaluate(() => ({ inline: document.body.style.overflow, tg: document.body.classList.contains('tg-open') }));
        if (ov.inline !== lockBefore.inline || ov.tg) leaked = true;
      }
      rec(`no-scroll-lock-leak-${tag}`, !leaked, { leaked, cycles: 3 });
      rec(`console-${tag}`, a.errs.length === 0, a.errs.slice(0, 3));
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 240)); }
    finally { await a.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/bugfix-profile-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
