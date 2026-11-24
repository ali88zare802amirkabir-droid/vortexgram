'use strict';
/* Reproduce 3 bugs: skin apply, layout gap/footer text, long-link preview ellipsis. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const RUN = 'r3' + Date.now().toString(36).slice(-5);
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function mk(browser, tok, me, vp, theme) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); const logs = [], errs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e))); return { c, p, logs, errs }; }
const snapMetrics = () => {
  const cs = getComputedStyle(document.documentElement);
  return { dataTheme: document.documentElement.getAttribute('data-theme'), pref: document.documentElement.getAttribute('data-theme-pref'), accent: document.documentElement.getAttribute('data-accent'), bg0: cs.getPropertyValue('--bg-0').trim(), primary: cs.getPropertyValue('--primary').trim(), bodyBg: getComputedStyle(document.body).backgroundColor, bubbleBg: (() => { const b = document.querySelector('.bubble.out, .bubble.mine, .bubble'); return b ? getComputedStyle(b).backgroundColor : null; })() };
};
(async () => {
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const vp = { w: 1440, h: 900, mobile: false };
  const a = await mk(browser, A.json.token, A.json.me, vp, 'dark');
  await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
  console.log('BUG1 initial', JSON.stringify(await a.p.evaluate(snapMetrics)));
  // open settings > skins
  await a.p.evaluate(() => { state.nav = 'settings'; state.settingsCat = 'skins'; state.settingsSub = null; renderView('settings'); }); await a.p.waitForTimeout(500);
  const cards = await a.p.evaluate(() => [...document.querySelectorAll('.skin-card')].map(c => ({ id: c.dataset.id, label: c.querySelector('.skin-act')?.textContent.trim(), price: c.querySelector('.skin-price')?.textContent.trim() })));
  console.log('BUG1 cards', JSON.stringify(cards));
  // click free 'ios'
  await a.p.evaluate(() => { const b = document.querySelector('.skin-act[data-id="ios"]'); if (b) b.click(); }); await a.p.waitForTimeout(500);
  console.log('BUG1 after free apply', JSON.stringify(await a.p.evaluate(snapMetrics)));
  // click paid 'dark-rose'
  await a.p.evaluate(() => { const b = document.querySelector('.skin-act[data-id="dark-rose"]'); if (b) b.click(); }); await a.p.waitForTimeout(500);
  console.log('BUG1 after paid apply', JSON.stringify(await a.p.evaluate(snapMetrics)));
  // appearance switch via VXDesign
  await a.p.evaluate(() => window.VXDesign.setPref('light')); await a.p.waitForTimeout(400);
  console.log('BUG1 after setPref light', JSON.stringify(await a.p.evaluate(snapMetrics)));
  // geometry
  for (const w of [763, 1024, 1440, 390]) {
    await a.p.setViewportSize({ width: w, height: 844 }); await a.p.waitForTimeout(300);
    const g = await a.p.evaluate(() => {
      const R = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
      const vis = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && r.bottom > innerHeight + 1; }).slice(0, 6).map(e => e.tagName + '.' + String(e.className).slice(0, 30) + ' bottom=' + Math.round(e.getBoundingClientRect().bottom));
      return { navSidebar: R('#nav-sidebar'), chatList: R('#chat-list-column'), conv: R('#conversation'), extraNav: R('#app > nav.nav'), bodyScrollH: document.body.scrollHeight, innerH: innerHeight, overflowEls: vis };
    });
    console.log('BUG2 w=' + w, JSON.stringify(g));
  }
  // long link preview
  await a.p.setViewportSize({ width: 1440, height: 900 }); await a.p.waitForTimeout(200);
  await a.p.evaluate(r => openRoom(r), room); await a.p.waitForTimeout(300);
  const longLink = 'http://localhost:3000/join/ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz';
  await a.p.evaluate(t => doSend({ kind: 'text', content: t }), longLink); await a.p.waitForTimeout(600);
  const prev = await a.p.evaluate(() => { const el = document.querySelector('#cl-items .ci-preview, #cl-items .cl-preview, #cl-items .chat-item'); return { html: el ? el.innerHTML.slice(0, 400) : null, text: el ? el.textContent.trim().slice(0, 160) : null }; });
  console.log('BUG3 preview', JSON.stringify(prev));
  console.log('CONSOLE_ERRORS', JSON.stringify(a.logs));
  console.log('PAGE_ERRORS', JSON.stringify(a.errs));
  await a.p.screenshot({ path: 'screenshots/repro-three.png', fullPage: true }).catch(() => {});
  await a.c.close(); await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
