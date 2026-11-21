'use strict';
/** Bug B regression: pointer -> canvas mapping must survive rotate/flip/crop/resize. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'bugfix-pointer');
const RUN = 'tp' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const FIX = fs.readFileSync(path.join('tests', 'fixtures', 'landscape-4x3.jpg')).toString('base64');
async function snap(p, n) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, n), animations: 'disabled' }); shots.push(n); } catch (e) {} }
async function mk(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); return { c, p, errs }; }
async function openEditor(p) {
  await p.evaluate(b64 => { document.querySelectorAll('.pe-ov').forEach(x => x.remove()); const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([a], 'x.jpg', { type: 'image/jpeg' })], 'gallery'); }, FIX);
  await p.waitForTimeout(350);
  await p.evaluate(() => { const e = document.querySelector('[data-edit-id]'); if (e) e.click(); });
  await p.waitForSelector('.pe-ov', { timeout: 8000 }); await p.waitForTimeout(550);
}
async function applyState(p, name) {
  if (name === 'rot90' || name === 'combo') { await p.evaluate(() => document.getElementById('pe-rot-cw').click()); await p.waitForTimeout(260); }
  if (name === 'fine10') { await p.evaluate(() => { const s = document.getElementById('pe-angle'); s.value = '10'; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(320); }
  if (name === 'flip') { await p.evaluate(() => document.getElementById('pe-flip').click()); await p.waitForTimeout(260); }
  if (name === 'crop11' || name === 'combo') { await p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱:۱')); if (b) b.click(); }); await p.waitForTimeout(260); }
  await p.evaluate(() => { document.getElementById('pe-g-draw').click(); const c = document.querySelectorAll('.pe-color')[2]; if (c) c.click(); });
  await p.waitForTimeout(340);
}
async function draw(p, vp, cdp, sx, sy) {
  if (vp.mobile && cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await p.mouse.move(sx, sy); await p.mouse.down(); await p.mouse.up();
  }
  await p.waitForTimeout(300);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'A' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of THEMES) for (const vp of VIEWS) {
    const tag = vp.tag + '-' + theme;
    const a = await mk(browser, A.json.token, A.json.me, theme, vp);
    let cdp = null;
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
      if (vp.mobile) cdp = await a.p.context().newCDPSession(a.p);
      for (const state of ['none', 'rot90', 'fine10', 'flip', 'crop11', 'combo']) {
        await openEditor(a.p);
        await applyState(a.p, state);
        const info = await a.p.evaluate(() => { const cv = document.getElementById('pe-canvas'); const r = cv.getBoundingClientRect(); return { cw: cv.width, ch: cv.height, rx: r.x, ry: r.y, rw: r.width, rh: r.height }; });
        const sx = info.rx + info.rw * 0.30, sy = info.ry + info.rh * 0.40;
        await draw(a.p, vp, cdp, sx, sy);
        const px = await a.p.evaluate(() => { const cv = document.getElementById('pe-canvas'), g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let sx = 0, sy = 0, n = 0; for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const i = (y * cv.width + x) * 4; if (d[i] > 180 && d[i + 1] < 110 && d[i + 2] < 110) { n++; sx += x; sy += y; } } return { n, cx: n ? sx / n : null, cy: n ? sy / n : null }; });
        const expected = [info.cw * 0.30, info.ch * 0.40];
        const dist = px.cx != null ? Math.hypot(px.cx - expected[0], px.cy - expected[1]) : 9999;
        rec(`pointer-${state}-${tag}`, dist <= 2 && px.n > 20, { canvas: [info.cw, info.ch], expected: expected.map(Math.round), actual: px.cx != null ? [Math.round(px.cx), Math.round(px.cy)] : null, dist: +dist.toFixed(2), pixels: px.n });
        if (state === 'rot90' || state === 'flip') await snap(a.p, `${tag}-${state}.png`);
      }
      // resize viewport mid-state
      await openEditor(a.p); await applyState(a.p, 'flip');
      await a.p.setViewportSize({ width: vp.mobile ? 430 : 1280, height: vp.mobile ? 780 : 820 });
      await a.p.waitForTimeout(450);
      const ri = await a.p.evaluate(() => { const cv = document.getElementById('pe-canvas'); const r = cv.getBoundingClientRect(); return { cw: cv.width, ch: cv.height, rx: r.x, ry: r.y, rw: r.width, rh: r.height }; });
      await draw(a.p, vp, cdp, ri.rx + ri.rw * 0.3, ri.ry + ri.rh * 0.4);
      const rp = await a.p.evaluate(() => { const cv = document.getElementById('pe-canvas'), g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let sx = 0, sy = 0, n = 0; for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const i = (y * cv.width + x) * 4; if (d[i] > 180 && d[i + 1] < 110 && d[i + 2] < 110) { n++; sx += x; sy += y; } } return { cx: n ? sx / n : null, cy: n ? sy / n : null, n }; });
      const rd = rp.cx != null ? Math.hypot(rp.cx - ri.cw * 0.3, rp.cy - ri.ch * 0.4) : 9999;
      rec(`pointer-resize-${tag}`, rd <= 2, { canvas: [ri.cw, ri.ch], dist: +rd.toFixed(2), pixels: rp.n });
      rec(`console-${tag}`, a.errs.length === 0, a.errs.slice(0, 3));
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 240)); }
    finally { await a.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/bugfix-pointer-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
