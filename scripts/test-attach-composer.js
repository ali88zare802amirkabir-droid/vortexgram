'use strict';
/**
 * Attach preview composer (Telegram-like) E2E.
 * Run: node scripts/test-attach-composer.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const RUN = 'ac' + Date.now().toString(36).slice(-6);
const SHOT = path.join('screenshots', 'attach-composer');
const VIEWPORTS = [{ tag: '1440', w: 1440, h: 900 }, { tag: '768', w: 768, h: 1024 }, { tag: '390', w: 390, h: 844 }];
const THEMES = ['light', 'dark'];
const results = []; const shots = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 260) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function shot(page, name) { fs.mkdirSync(SHOT, { recursive: true }); const f = path.join(SHOT, name); try { await page.screenshot({ path: f, animations: 'disabled' }); shots.push(f); } catch (e) {} }
async function mkCtx(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: vp.tag === '390', hasTouch: vp.tag === '390', locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { try { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); } catch (e) {} }, { tok, me, theme }); const p = await c.newPage(); return { c, p }; }

(async () => {
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'Alice' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'Bob' });
  const aTok = A.json.token, bTok = B.json.token, aMe = A.json.me, bMe = B.json.me;
  const room = 'dm:' + [aMe.username, bMe.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const makeFiles = (page) => page.evaluate(async () => {
    const mk = (color) => new Promise((res) => { const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40; const cx = cv.getContext('2d'); cx.fillStyle = color; cx.fillRect(0, 0, 60, 40); cv.toBlob((b) => res(new File([b], color + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9); });
    return [await mk('red'), await mk('blue')];
  });

  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      const tag = vp.tag + '-' + theme;
      const a = await mkCtx(browser, aTok, aMe, theme, vp);
      const b = await mkCtx(browser, bTok, bMe, theme, vp);
      const errs = []; a.p.on('pageerror', e => errs.push(String(e))); a.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      try {
        await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1800);
        await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.waitForTimeout(1200);
        await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
        await a.p.waitForTimeout(600);
        // open composer with 2 images
        await a.p.evaluate(async () => { const files = await (async () => { const mk = (c) => new Promise((res) => { const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40; const cx = cv.getContext('2d'); cx.fillStyle = c; cx.fillRect(0, 0, 60, 40); cv.toBlob((bb) => res(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9); }); return [await mk('red'), await mk('blue')]; })(); openAttachPreviewModal(files, 'gallery'); });
        await a.p.waitForTimeout(600);
        const st = await a.p.evaluate(() => { const m = document.querySelector('.attach-preview-modal'); return { exists: !!m, title: (document.getElementById('attach-pv-title') || {}).textContent, menuCount: document.querySelectorAll('#attach-pv-menu [data-opt]').length, cells: document.querySelectorAll('.attach-pv-cell').length, thumbs: document.querySelectorAll('.attach-pv-thumb').length, hasAdd: !!document.querySelector('.attach-pv-add') }; });
        rec(`dialog-${tag}: opens with title+5 options+thumbs+add`, st.exists && /ارسال ۲ عکس/.test(st.title || '') && st.menuCount === 5 && st.thumbs === 2 && st.hasAdd, st);
        await shot(a.p, `${tag}-composer.png`);
        // open the ⋮ options menu once and toggle spoiler + captionAbove + silent
        await a.p.locator('[data-act="menu"]').click();
        await a.p.waitForTimeout(150);
        await a.p.locator('#attach-pv-menu [data-opt="spoiler"]').click();
        await a.p.locator('#attach-pv-menu [data-opt="captionAbove"]').click();
        await a.p.locator('#attach-pv-menu [data-opt="silent"]').click();
        await a.p.waitForTimeout(200);
        const spoiled = await a.p.evaluate(() => document.querySelectorAll('.attach-pv-spoilerveil').length);
        rec(`spoiler-toggle-${tag}: spoiler blurs preview cells`, spoiled >= 2, { veils: spoiled });
        // close the menu
        await a.p.locator('[data-act="menu"]').click().catch(() => {});
        await a.p.waitForTimeout(120);
        // caption
        await a.p.fill('#attach-caption', 'کپشن تست');
        await shot(a.p, `${tag}-composer-options.png`);
        // send
        await a.p.locator('[data-act="send"]').click();
        await a.p.waitForTimeout(3500);
        await b.p.waitForTimeout(1500);
        const recv = await b.p.evaluate(() => { const msgs = [...document.querySelectorAll('.msg')]; const last = msgs[msgs.length - 1]; return { hasAlbum: !!document.querySelector('.album-grid'), hasSpoiler: !!document.querySelector('.msg-spoiler'), capAbove: !!document.querySelector('.media-cap.above'), text: last ? last.innerText.slice(0, 80) : '' }; });
        rec(`receiver-render-${tag}: album+spoiler+caption-above`, recv.hasAlbum && recv.hasSpoiler && recv.capAbove, recv);
        // silent flag stored
        const silentOk = await b.p.evaluate(() => { const r = state.rooms[state.room]; const m = r && r.messages && r.messages[r.messages.length - 1]; return !!(m && m.silent); });
        rec(`silent-flag-${tag}: message silent=true`, silentOk, { silentOk });
        await shot(b.p, `${tag}-receiver.png`);
        rec(`console-${tag}: no console errors`, errs.length === 0, errs.slice(0, 4));
      } catch (e) { rec(`scenario-${tag}`, false, String(e && e.stack || e).slice(0, 200)); }
      finally { await a.c.close(); await b.c.close(); }
    }
  }
  // keyboard: Enter sends, Esc closes (desktop light)
  {
    const a = await mkCtx(browser, aTok, aMe, 'light', VIEWPORTS[0]);
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1800);
      await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await a.p.waitForTimeout(400);
      await a.p.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 30; cv.height = 20; const cx = cv.getContext('2d'); cx.fillStyle = 'green'; cx.fillRect(0, 0, 30, 20); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg')); openAttachPreviewModal([new File([b], 'g.jpg', { type: 'image/jpeg' })], 'gallery'); });
      await a.p.waitForTimeout(500);
      await a.p.locator('#attach-caption').press('Escape');
      await a.p.waitForTimeout(200);
      const closedEsc = await a.p.evaluate(() => !document.querySelector('.attach-preview-modal'));
      rec('keyboard-esc: Esc closes composer', closedEsc, { closedEsc });
      // reopen and Enter send
      await a.p.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 30; cv.height = 20; const cx = cv.getContext('2d'); cx.fillStyle = 'green'; cx.fillRect(0, 0, 30, 20); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg')); openAttachPreviewModal([new File([b], 'g.jpg', { type: 'image/jpeg' })], 'gallery'); });
      await a.p.waitForTimeout(400);
      await a.p.fill('#attach-caption', 'enter test');
      await a.p.locator('#attach-caption').press('Enter');
      await a.p.waitForTimeout(2500);
      const closedEnter = await a.p.evaluate(() => !document.querySelector('.attach-preview-modal'));
      rec('keyboard-enter: Enter sends and closes', closedEnter, { closedEnter });
    } catch (e) { rec('keyboard', false, String(e).slice(0, 160)); }
    finally { await a.c.close(); }
  }

  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.mkdirSync('docs', { recursive: true }); fs.writeFileSync('docs/attach-composer-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total, 'PASS -> docs/attach-composer-results.json');
  await browser.close();
  if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
