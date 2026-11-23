'use strict';
/** Bug C regression: pin bar, jump, multiple pins, persistence, permissions, delete cleanup. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'bugfix-pin');
const RUN = 'tc' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 320) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function snap(p, n) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, n), animations: 'disabled' }); shots.push(n); } catch (e) {} }
async function mk(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); return { c, p, errs }; }
async function pinViaMenu(p, text) {
  const pt = await p.evaluate(t => { const bubbles = [...document.querySelectorAll('#messages .bubble')]; const b = bubbles.reverse().find(x => (x.textContent || '').includes(t)); if (!b) return null; const msg = b.closest('.msg'); const r = (msg.querySelector('.bubble') || msg).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, text);
  if (!pt) { console.log('DBG no bubble for', text); return false; }
  await p.mouse.click(pt.x, pt.y, { button: 'right' }); await p.waitForTimeout(250);
  const btn = await p.evaluate(() => { const b = [...document.querySelectorAll('.msg-ctx .ctx-item')].find(x => x.textContent.trim() === 'پین'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (!btn) { console.log('DBG no pin btn for', text, await p.evaluate(() => [...document.querySelectorAll('.msg-ctx .ctx-item')].map(x => x.textContent.trim()))); return false; }
  await p.mouse.click(btn.x, btn.y); await p.waitForTimeout(700);
  return true;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of THEMES) for (const vp of VIEWS) {
    const tag = vp.tag + '-' + theme;
    // Each scenario needs an isolated room and user pair: pins/messages persist in
    // the shared DB, so reusing one room made later scenarios inherit earlier pins.
    const utag = tag.replace(/[^a-z0-9]/gi, '_');
    const A = await req('POST', '/api/register', { username: RUN + utag + 'a', password: 'Test12345!', displayName: 'آلیس' });
    const B = await req('POST', '/api/register', { username: RUN + utag + 'b', password: 'Test12345!', displayName: 'باب' });
    const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
    const a = await mk(browser, A.json.token, A.json.me, theme, vp);
    const b = await mk(browser, B.json.token, B.json.me, theme, vp);
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
      await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.waitForTimeout(1000);
      await a.p.evaluate(r => openRoom(r), room); await b.p.evaluate(r => openRoom(r), room); await a.p.waitForTimeout(350);
      await a.p.evaluate(() => doSend({ kind: 'text', content: 'اولین پیام سنجاق' })); await a.p.waitForTimeout(1100);
      await a.p.evaluate(() => doSend({ kind: 'text', content: 'دومین پیام سنجاق' })); await a.p.waitForTimeout(1100);
      await b.p.waitForTimeout(900);
      const dbgMsgs = await a.p.evaluate(() => [...document.querySelectorAll('#messages .bubble')].map(x => x.textContent.trim().slice(0, 40)));
      console.log('DBG bubbles', JSON.stringify(dbgMsgs));
      const pinned1 = await pinViaMenu(a.p, 'اولین پیام سنجاق');
      rec(`pin-menu-${tag}`, pinned1, { pinned1 });
      const after1 = await Promise.all([
        a.p.evaluate(() => ({ bar: !document.querySelector('#pin-bar').classList.contains('hidden'), count: document.querySelector('#pin-bar').dataset.count, txt: document.querySelector('#pin-bar .pin-bar-txt').textContent.trim(), sys: [...document.querySelectorAll('.sys-msg')].some(x => x.textContent.includes('سنجاق')) })),
        b.p.evaluate(() => ({ bar: !document.querySelector('#pin-bar').classList.contains('hidden'), count: document.querySelector('#pin-bar').dataset.count }))
      ]);
      rec(`pin-bar-both-${tag}`, after1[0].bar && after1[1].bar && after1[0].count === '1', after1);
      rec(`system-message-${tag}`, after1[0].sys, { sys: after1[0].sys });
      await snap(a.p, `${tag}-pinned.png`);
      // second pin -> counter + cycle
      await pinViaMenu(a.p, 'دومین پیام سنجاق');
      await a.p.waitForTimeout(300);
      const multi = await a.p.evaluate(() => ({ count: document.querySelector('#pin-bar').dataset.count, navs: document.querySelectorAll('#pin-bar .pin-bar-nav').length, txt: document.querySelector('#pin-bar .pin-bar-txt').textContent.trim() }));
      rec(`multiple-pins-${tag}`, multi.count === '2' && multi.navs === 2, multi);
      await a.p.evaluate(() => document.querySelector('#pin-bar [data-a="next"]').click()); await a.p.waitForTimeout(250);
      const cycled = await a.p.evaluate(() => document.querySelector('#pin-bar .pin-bar-txt').textContent.trim());
      rec(`pin-cycle-${tag}`, cycled !== multi.txt, { before: multi.txt, after: cycled });
      // jump + highlight
      await a.p.evaluate(() => { document.querySelector('#pin-bar [data-a="prev"]').click(); }); await a.p.waitForTimeout(200);
      await a.p.evaluate(() => document.querySelector('#pin-bar [data-a="jump"]').click()); await a.p.waitForTimeout(500);
      const jumped = await a.p.evaluate(() => !!document.querySelector('.msg.pin-highlight'));
      rec(`pin-jump-highlight-${tag}`, jumped, { jumped });
      await snap(a.p, `${tag}-jump.png`);
      // refresh persistence
      await a.p.reload({ waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1500);
      await a.p.evaluate(r => openRoom(r), room); await a.p.waitForTimeout(600);
      const refreshed = await a.p.evaluate(() => ({ count: document.querySelector('#pin-bar').dataset.count, bar: !document.querySelector('#pin-bar').classList.contains('hidden') }));
      rec(`pin-persists-refresh-${tag}`, refreshed.bar && refreshed.count === '2', refreshed);
      // unpin one
      await a.p.evaluate(() => document.querySelector('#pin-bar [data-a="unpin"]').click()); await a.p.waitForTimeout(600);
      const unpinned = await a.p.evaluate(() => document.querySelector('#pin-bar').dataset.count);
      rec(`pin-unpin-${tag}`, unpinned === '1', { unpinned });
      // delete the remaining pinned message -> pin removed
      await a.p.evaluate(() => { const r = state.rooms[state.room], ids = state.pinned[state.room] || []; const m = ids.length ? r.messages.find(x => x.id === ids[0]) : r.messages[r.messages.length - 1]; if (m && state.ws) state.ws.send(JSON.stringify({ type: 'delete-message', roomId: state.room, id: m.id })); });
      await a.p.waitForTimeout(800);
      const afterDelete = await a.p.evaluate(() => document.querySelector('#pin-bar').classList.contains('hidden'));
      rec(`pin-unpin-on-delete-${tag}`, afterDelete, { hidden: afterDelete });
      // group permission (server-side)
      const grp = await req('POST', '/api/groups', { name: 'گروه تست سنجاق', type: 'group' }, A.json.token);
      const gid = grp.json && grp.json.group && grp.json.group.id;
      let perm = null;
      if (gid) {
        const gr = 'group:' + gid;
        await a.p.evaluate(r => openRoom(r), gr); await a.p.waitForTimeout(500);
        await a.p.evaluate(() => doSend({ kind: 'text', content: 'پیام گروه' })); await a.p.waitForTimeout(700);
        const gmid = await a.p.evaluate(() => { const r = state.rooms[state.room]; return r.messages[r.messages.length - 1].id; });
        const denied = await req('POST', '/api/pin', { roomId: gr, msgId: gmid }, B.json.token);
        const allowed = await req('POST', '/api/pin', { roomId: gr, msgId: gmid }, A.json.token);
        perm = { denied: denied.status, allowed: allowed.status };
      }
      rec(`pin-group-permission-${tag}`, !!perm && perm.denied === 403 && perm.allowed === 200, perm);
      rec(`console-${tag}`, a.errs.length === 0 && b.errs.length === 0, { a: a.errs.slice(0, 2), b: b.errs.slice(0, 2) });
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 260)); }
    finally { await a.c.close(); await b.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/bugfix-pin-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
