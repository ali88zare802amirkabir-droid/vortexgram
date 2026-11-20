'use strict';
/** Z-index scale + nested editor blocking tests (elementFromPoint, not DOM presence). */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'layer-stack');
const RUN = 'lz' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 280) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const fixture = fs.readFileSync(path.join('tests', 'fixtures', 'landscape-4x3.jpg')).toString('base64');
async function snap(p, name) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, name), animations: 'disabled' }); shots.push(name); } catch (e) {} }
async function mkCtx(browser, tok, me, theme, vp) {
  const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' });
  await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme });
  const p = await c.newPage(); return { c, p };
}
const hit = (p, sel) => p.evaluate(s => {
  const e = document.querySelector(s); if (!e) return { found: false };
  const r = e.getBoundingClientRect(); if (!r.width || !r.height) return { found: true, visible: false };
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { found: true, visible: true, hitSelf: e === top || e.contains(top), topTag: top ? top.tagName + '.' + (top.className || '') : null };
}, sel);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'A' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'B' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const theme of THEMES) for (const vp of VIEWS) {
    const tag = vp.tag + '-' + theme, errs = [];
    const a = await mkCtx(browser, A.json.token, A.json.me, theme, vp);
    const b = await mkCtx(browser, B.json.token, B.json.me, theme, vp);
    a.p.on('pageerror', e => errs.push(String(e))); a.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    try {
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
      await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.waitForTimeout(1000);
      await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
      await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
      await a.p.waitForTimeout(250);
      // open composer with real fixture
      await a.p.evaluate(async (b64) => { const bin = atob(b64), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([arr], 'landscape-4x3.jpg', { type: 'image/jpeg' })], 'gallery'); }, fixture);
      await a.p.waitForTimeout(600);
      const beforeDims = await a.p.evaluate(() => { const im = document.querySelector('.attach-pv-cell.big img'); return { w: im.naturalWidth, h: im.naturalHeight, src: im.src.slice(0, 20) }; });
      // open editor
      await a.p.evaluate(() => { const e = document.querySelector('[data-edit-id]'); if (e) e.click(); });
      await a.p.waitForSelector('.pe-ov', { timeout: 6000 }); await a.p.waitForTimeout(700);
      // elementFromPoint on 4 controls
      const hits = {};
      for (const sel of ['#pe-ok', '#pe-cancel', '#pe-rotate', '#pe-reset']) hits[sel] = await hit(a.p, sel);
      const reachable = Object.values(hits).every(h => h.found && h.visible && h.hitSelf);
      rec(`controls-hittable-${tag}`, reachable, hits);
      // readability: opacity 1 and computed z-index matches nested token; parent inert
      const layers = await a.p.evaluate(() => {
        const pe = document.querySelector('.pe-ov'), parent = document.querySelector('.attach-preview-ov'), parentModal = document.querySelector('.attach-preview-modal');
        const cs = getComputedStyle(pe);
        const token = getComputedStyle(document.documentElement).getPropertyValue('--z-modal-nested').trim();
        return { opacity: cs.opacity, z: cs.zIndex, token, parentInert: parent.inert && parentModal.inert, parentHidden: parent.getAttribute('aria-hidden') && parentModal.getAttribute('aria-hidden'), backdropOverEditor: (() => { const r = pe.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + 40); return !pe.contains(t); })() };
      });
      rec(`editor-readable-${tag}`, layers.opacity === '1' && layers.z === layers.token && layers.parentInert === true && layers.parentHidden === 'true' && !layers.backdropOverEditor, layers);
      await snap(a.p, `${tag}-editor-open.png`);
      // real rotate 90
      await a.p.locator('#pe-rotate').click(); await a.p.waitForTimeout(700);
      const rotated = await a.p.evaluate(() => !!document.querySelector('.pe-ov'));
      rec(`rotate-reopens-editor-${tag}`, rotated, { rotated });
      // choose 1:1 ratio from the crop panel
      await a.p.evaluate(() => { const g = document.querySelector('#pe-g-crop'); if (g) g.click(); });
      await a.p.waitForTimeout(200);
      const ratioClicked = await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱:۱')); if (b) { b.click(); return true; } return false; });
      await a.p.waitForTimeout(250);
      rec(`crop-1-1-selected-${tag}`, ratioClicked, { ratioClicked });
      // apply
      await a.p.locator('#pe-ok').click(); await a.p.waitForTimeout(900);
      const after = await a.p.evaluate(() => {
        const im = document.querySelector('.attach-pv-cell.big img'); const pe = document.querySelector('.pe-ov'); const parent = document.querySelector('.attach-preview-modal');
        const active = document.activeElement;
        return { editorGone: !pe, dims: { w: im.naturalWidth, h: im.naturalHeight }, srcChanged: im.src !== 'data:,' , parentInert: parent.inert, focusOnEdit: !!(active && active.dataset && active.dataset.editId) };
      });
      const square = Math.abs(after.dims.w - after.dims.h) <= 2 && after.dims.w !== beforeDims.w;
      rec(`apply-square-preview-focus-${tag}`, after.editorGone && !after.parentInert && after.focusOnEdit && square, { before: beforeDims, ...after, square });
      await snap(a.p, `${tag}-editor-applied.png`);
      // send edited image, receiver sees same dimensions
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click();
            await a.p.waitForTimeout(3000); await b.p.waitForTimeout(2200);
      const recv = await b.p.evaluate(async () => {
        const r = state.rooms[state.room], msgs = r && r.messages || [], m = msgs[msgs.length - 1];
        const src = m && (m.src || m.url); if (!src) return null;
        try {
          const res = await fetch(src, { headers: { Authorization: 'Bearer ' + (state.token || '') } });
          const blob = await res.blob(); const bmp = await createImageBitmap(blob);
          return { w: bmp.width, h: bmp.height, kind: m.kind };
        } catch (e) { return { error: String(e) }; }
      });
      rec(`receiver-gets-edited-${tag}`, !!recv && recv.w > 0 && Math.abs(recv.w - recv.h) <= 2, recv);
      // two-stage Escape (fresh composer)
      await a.p.evaluate(async (b64) => { const bin = atob(b64), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([arr], 'x.jpg', { type: 'image/jpeg' })], 'gallery'); }, fixture);
      await a.p.waitForTimeout(500);
      await a.p.evaluate(() => { const e = document.querySelector('[data-edit-id]'); if (e) e.click(); });
      await a.p.waitForSelector('.pe-ov'); await a.p.waitForTimeout(300);
      await a.p.keyboard.press('Escape'); await a.p.waitForTimeout(400);
      const esc1 = await a.p.evaluate(() => ({ editor: !!document.querySelector('.pe-ov'), composer: !!document.querySelector('.attach-preview-modal'), focus: !!(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.editId) }));
      await a.p.keyboard.press('Escape'); await a.p.waitForTimeout(400);
      const esc2 = await a.p.evaluate(() => !!document.querySelector('.attach-preview-modal'));
      rec(`escape-two-stage-${tag}`, esc1.editor === false && esc1.composer === true && esc1.focus === true && esc2 === false, { esc1, composerAfterSecond: esc2 });
      // regression: menus / viewer / toast / confirm / conn-bar
      await a.p.evaluate(async (b64) => { const bin = atob(b64), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([arr], 'y.jpg', { type: 'image/jpeg' })], 'gallery'); }, fixture);
      await a.p.waitForTimeout(450);
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="menu"]').click(); await a.p.waitForTimeout(250);
      const menuHit = await hit(a.p, '#attach-pv-menu');
      rec(`menu-above-dialog-${tag}`, menuHit.hitSelf, menuHit);
      // selection toolbar + viewer
      await a.p.evaluate(() => { try { enterSelectMode(); } catch (e) {} });
      await a.p.waitForTimeout(200);
      await a.p.evaluate(() => { try { openViewer('/uploads/nonexistent.jpg', 'image'); } catch (e) {} });
      await a.p.waitForTimeout(350);
      const viewerHit = await hit(a.p, '.viewer, .lightbox');
      const stackVals = await a.p.evaluate(() => { const g = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return { viewer: g('--z-viewer'), sticky: g('--z-sticky'), conn: g('--z-conn-bar'), modal: g('--z-modal'), toast: g('--z-toast') }; });
      rec(`viewer-above-selection-${tag}`, viewerHit.hitSelf, { viewerHit, stackVals });
      // connection bar: above page chrome, below modal
      await a.p.evaluate(() => { try { showConnBar('متصل شد', 'connected', { persistent: true }); } catch (e) {} });
      await a.p.waitForTimeout(200);
      const connCheck = await a.p.evaluate(() => {
        const cb = document.getElementById('conn-bar'); const cs = getComputedStyle(cb);
        const token = getComputedStyle(document.documentElement).getPropertyValue('--z-conn-bar').trim();
        const modalToken = getComputedStyle(document.documentElement).getPropertyValue('--z-modal').trim();
        return { z: cs.zIndex, token, modalToken, modalAbove: Number(modalToken) > Number(cs.zIndex), visible: !cb.classList.contains('hidden') };
      });
      rec(`conn-bar-scale-${tag}`, connCheck.z === connCheck.token && connCheck.modalAbove, connCheck);
      await a.p.evaluate(() => { document.querySelectorAll('.viewer, .lightbox').forEach(x => x.remove()); try { exitSelectMode(); } catch (e) {} });
      // toast above all
      await a.p.evaluate(() => { toast('تست لایه'); const t = document.querySelector('#toast .toast'); if (t) t.style.pointerEvents = 'auto'; });
      await a.p.waitForTimeout(200);
      const toastHit = await hit(a.p, '#toast .toast');
      rec(`toast-on-top-${tag}`, toastHit.hitSelf, toastHit);
      // delete confirm above parent modal
      await a.p.evaluate(() => { uConfirm('تست حذف'); });
      await a.p.waitForTimeout(200);
      const confirmHit = await hit(a.p, '.u-pop');
      rec(`confirm-above-parent-${tag}`, confirmHit.hitSelf, confirmHit);
      const realErrs = errs.filter(e => !/403 \(Forbidden\)|404 \(Not Found\)/.test(e)); rec(`console-${tag}`, realErrs.length === 0, realErrs.slice(0, 4));
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 260)); }
    finally { await a.c.close(); await b.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/layer-stack-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
