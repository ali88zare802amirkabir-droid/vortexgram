'use strict';
/** Photo editor V2 — geometric assertions, elementFromPoint, real output checks. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'editor-v3');
const RUN = 'pe' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 300) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const FIX = (n) => fs.readFileSync(path.join('tests', 'fixtures', n)).toString('base64');
const MIME = { 'landscape-4x3.jpg': 'image/jpeg', 'portrait-3x4.jpg': 'image/jpeg', 'huge-4000.jpg': 'image/jpeg', 'tiny-100.jpg': 'image/jpeg', 'alpha.png': 'image/png', 'clip.webm': 'video/webm' };
async function snap(p, name) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, name), animations: 'disabled' }); shots.push(name); } catch (e) {} }
async function mk(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); return { c, p }; }
async function openEditor(p, fixture) {
  const b64 = FIX(fixture);
  await p.evaluate(async (b64) => { const bin = atob(b64), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([arr], 'x.jpg', { type: 'image/jpeg' })], 'gallery'); }, b64);
  await p.waitForTimeout(500);
  await p.evaluate(() => { const e = document.querySelector('[data-edit-id]'); if (e) e.click(); });
  await p.waitForSelector('.pe-ov', { timeout: 8000 }); await p.waitForTimeout(700);
}
const hit = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return { found: false }; const r = e.getBoundingClientRect(); if (!r.width) return { found: true, visible: false }; const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { found: true, visible: true, hitSelf: e === t || e.contains(t), r: { x: r.x, y: r.y, w: r.width, h: r.height } }; }, sel);
async function dims(p) { return p.evaluate(() => { const d = document.getElementById('pe-dims'); return { text: d ? d.textContent : '', dir: d ? getComputedStyle(d).direction : '' }; }); }
async function cropOf(p) { return p.evaluate(() => { const c = document.querySelector('.pe-crop'); const r = c.getBoundingClientRect(); const s = document.querySelector('.pe-stage').getBoundingClientRect(); return { x1: (r.x - s.x) / s.width, y1: (r.y - s.y) / s.height, x2: (r.right - s.x) / s.width, y2: (r.bottom - s.y) / s.height }; }); }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'A' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'B' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of THEMES) for (const vp of VIEWS) {
    const tag = vp.tag + '-' + theme, errs = [];
    const a = await mk(browser, A.json.token, A.json.me, theme, vp);
    const b = await mk(browser, B.json.token, B.json.me, theme, vp);
    a.p.on('pageerror', e => errs.push(String(e))); a.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1500);
      await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.waitForTimeout(1000);
      await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
      await a.p.waitForTimeout(250);
      await openEditor(a.p, 'landscape-4x3.jpg');
      await snap(a.p, `${tag}-editor-open.png`);

      // handles clickable + inside viewport
      const handles = await a.p.evaluate(() => [...document.querySelectorAll('.pe-h')].map(h => { const r = h.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { h: h.dataset.h, size: [r.width, r.height], inView: r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, hit: h === t || h.contains(t) }; }));
      rec(`handles-${tag}`, handles.length === 8 && handles.every(x => x.hit && x.inView && x.size[0] >= 44 && x.size[1] >= 44), handles);

      // dock separate from image
      const layout = await a.p.evaluate(() => { const cv = document.querySelector('#pe-canvas').getBoundingClientRect(); const dk = document.querySelector('.pe-dock').getBoundingClientRect(); const st = document.querySelector('.pe-stage').getBoundingClientRect(); return { cv: { top: cv.top, bottom: cv.bottom, left: cv.left, right: cv.right }, dk: { top: dk.top, bottom: dk.bottom }, stage: { top: st.top, bottom: st.bottom, left: st.left, right: st.right }, separate: cv.bottom <= dk.top + 1 }; });
      rec(`dock-not-overlap-${tag}`, layout.separate, layout);

      // dimensions chip: dir ltr, correct order, outside image
      const d0 = await dims(a.p);
      const chip = await a.p.evaluate(() => { const c = document.getElementById('pe-dims').getBoundingClientRect(); const cv = document.querySelector('#pe-canvas').getBoundingClientRect(); return { overlapsImage: !(c.right < cv.left || c.left > cv.right || c.bottom < cv.top || c.top > cv.bottom) }; });
      rec(`dims-chip-${tag}`, d0.dir === 'ltr' && /۱۲۰۰ × ۹۰۰/.test(d0.text) && !chip.overlapsImage, { ...d0, ...chip });

      // mid-drag grid + scrim screenshot
      const hb = await a.p.evaluate(() => { const h = document.querySelector('.pe-h[data-h="se"]'); const r = h.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await a.p.mouse.move(hb.x, hb.y); await a.p.mouse.down(); await a.p.mouse.move(hb.x - 90, hb.y - 60, { steps: 6 }); await a.p.waitForTimeout(150);
      const midDrag = await a.p.evaluate(() => ({ grid: document.getElementById('pe-grid').classList.contains('on'), cropVisible: getComputedStyle(document.getElementById('pe-crop')).display !== 'none' }));
      rec(`drag-grid-scrim-${tag}`, midDrag.grid && midDrag.cropVisible, midDrag);
      await snap(a.p, `${tag}-mid-drag.png`);
      await a.p.mouse.up(); await a.p.waitForTimeout(150);

      // reset then 1:1 crop, apply
      await a.p.evaluate(() => document.getElementById('pe-reset').click()); await a.p.waitForTimeout(300);
      await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱:۱')); if (b) b.click(); }); await a.p.waitForTimeout(300);
      const d11 = await dims(a.p);
      rec(`crop-1-1-dims-${tag}`, /۹۰۰ × ۹۰۰/.test(d11.text), d11);
      await a.p.evaluate(() => document.getElementById('pe-ok').click()); await a.p.waitForTimeout(900);
      await snap(a.p, `${tag}-after-apply.png`);
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click(); await a.p.waitForTimeout(2600);
      const recv11 = await b.p.evaluate(async () => { const r = state.rooms[state.room], msgs = r && r.messages || [], m = msgs[msgs.length - 1]; if (!m) return null; const res = await fetch(m.src, { headers: { Authorization: 'Bearer ' + (state.token || '') } }); const bl = await res.blob(); const bmp = await createImageBitmap(bl); return { w: bmp.width, h: bmp.height }; });
      rec(`apply-1-1-receiver-${tag}`, !!recv11 && Math.abs(recv11.w - recv11.h) <= 1, recv11);

      // 16:9 crop
      await openEditor(a.p, 'landscape-4x3.jpg');
      await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱۶:۹')); if (b) b.click(); }); await a.p.waitForTimeout(300);
      const d169 = await dims(a.p);
      await a.p.evaluate(() => document.getElementById('pe-ok').click()); await a.p.waitForTimeout(900);
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click(); await a.p.waitForTimeout(2600);
      const recv169 = await b.p.evaluate(async () => { const r = state.rooms[state.room], msgs = r && r.messages || [], m = msgs[msgs.length - 1]; const res = await fetch(m.src, { headers: { Authorization: 'Bearer ' + (state.token || '') } }); const bl = await res.blob(); const bmp = await createImageBitmap(bl); return { w: bmp.width, h: bmp.height }; });
      rec(`crop-16-9-${tag}`, !!recv169 && Math.abs((recv169.w / recv169.h) - 16 / 9) < 0.05, { dims: d169.text, out: recv169 });

      // fine rotation 10° → no empty corners
      await openEditor(a.p, 'landscape-4x3.jpg');
      await a.p.evaluate(() => { const s = document.getElementById('pe-angle'); s.value = '10'; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }); await a.p.waitForTimeout(400);
      await snap(a.p, `${tag}-fine-rotate.png`);
      await a.p.evaluate(() => document.getElementById('pe-ok').click()); await a.p.waitForTimeout(1000);
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click(); await a.p.waitForTimeout(2600);
      const rot = await b.p.evaluate(async () => { const r = state.rooms[state.room], msgs = r && r.messages || [], m = msgs[msgs.length - 1]; const res = await fetch(m.src, { headers: { Authorization: 'Bearer ' + (state.token || '') } }); const bl = await res.blob(); const bmp = await createImageBitmap(bl); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; const cx = cv.getContext('2d'); cx.drawImage(bmp, 0, 0); const pts = [[0, 0], [cv.width - 1, 0], [0, cv.height - 1], [cv.width - 1, cv.height - 1]].map(([x, y]) => { const d = cx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; }); const empty = pts.filter(p => p[0] === 0 && p[1] === 0 && p[2] === 0).length; return { w: cv.width, h: cv.height, emptyCorners: empty }; });
      rec(`fine-rotate-no-empty-${tag}`, !!rot && rot.emptyCorners === 0, rot);

      // undo / redo
      await openEditor(a.p, 'landscape-4x3.jpg');
      await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱:۱')); if (b) b.click(); }); await a.p.waitForTimeout(250);
      const before = await dims(a.p);
      await a.p.evaluate(() => document.getElementById('pe-undo').click()); await a.p.waitForTimeout(250);
      const undoD = await dims(a.p);
      await a.p.evaluate(() => document.getElementById('pe-redo').click()); await a.p.waitForTimeout(250);
      const redoD = await dims(a.p);
      rec(`undo-redo-${tag}`, /۱۲۰۰ × ۹۰۰/.test(undoD.text) && /۹۰۰ × ۹۰۰/.test(redoD.text), { before: before.text, undo: undoD.text, redo: redoD.text });

      // compare original on hold
      const cvs = await a.p.evaluate(() => { const r = document.getElementById('pe-canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await a.p.mouse.move(cvs.x, cvs.y); await a.p.mouse.down(); await a.p.waitForTimeout(480);
      const comp = await a.p.evaluate(() => ({ visible: !document.getElementById('pe-compare').hidden }));
      await snap(a.p, `${tag}-compare.png`);
      await a.p.mouse.up(); await a.p.waitForTimeout(250);
      const comp2 = await a.p.evaluate(() => document.getElementById('pe-compare').hidden);
      rec(`compare-hold-${tag}`, comp.visible && comp2, { visibleDuring: comp.visible, hiddenAfter: comp2 });

      // pen + censor actually draw
      await a.p.evaluate(() => { const g = document.getElementById('pe-g-draw'); if (g) g.click(); }); await a.p.waitForTimeout(150);
      await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-tool')].find(x => x.textContent.includes('سانسور')); if (b) b.click(); }); await a.p.waitForTimeout(150);
      const px0 = await a.p.evaluate(() => { const c = document.getElementById('pe-canvas'); const g = c.getContext('2d'); const d = g.getImageData((c.width >> 1) - 4, (c.height >> 1) - 4, 9, 9).data; let r = 0, gg = 0, bb = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; } return [r / 81, gg / 81, bb / 81]; });
      const cvs2 = await a.p.evaluate(() => { const r = document.getElementById('pe-canvas').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await a.p.evaluate(({ cx, cy }) => {
        const cv = document.getElementById('pe-canvas');
        const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
        ev('pointerdown', cx - 40, cy - 20);
        for (let i = 1; i <= 10; i++) ev('pointermove', cx - 40 + (80 * i / 10), cy - 20 + (40 * i / 10));
        window.dispatchEvent(new PointerEvent('pointerup', { clientX: cx + 40, clientY: cy + 20, pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true }));
      }, { cx: cvs2.x, cy: cvs2.y });
      await a.p.waitForTimeout(300);
      const px1 = await a.p.evaluate(() => { const c = document.getElementById('pe-canvas'); const g = c.getContext('2d'); const d = g.getImageData((c.width >> 1) - 4, (c.height >> 1) - 4, 9, 9).data; let r = 0, gg = 0, bb = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; } return [r / 81, gg / 81, bb / 81]; });
      rec(`censor-paints-${tag}`, px0.some((v, i) => Math.abs(v - px1[i]) > 1), { before: px0, after: px1 });
      await snap(a.p, `${tag}-censor.png`);

      // reset screenshot + performance
      const perf = await a.p.evaluate(() => ({ ...window.__pePerf }));
      rec(`perf-${tag}`, perf.max < 120, perf);
      rec(`console-${tag}`, errs.length === 0, errs.slice(0, 4));
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 260)); }
    finally { await a.c.close(); await b.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/editor-v3-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });