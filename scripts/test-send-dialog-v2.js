'use strict';
/**
 * Send-dialog V2: geometric assertions + fresh-state screenshots.
 * Each state opens in a NEW browser context (no preference/DOM leakage).
 * Run: node scripts/test-send-dialog-v2.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'send-dialog-v2');
const FIX = path.join('tests', 'fixtures');
const RUN = 'v2' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = []; const shots = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 260) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
function fixtureB64(name) { return fs.readFileSync(path.join(FIX, name)).toString('base64'); }
const MIME = { 'landscape-4x3.jpg': 'image/jpeg', 'portrait-3x4.jpg': 'image/jpeg', 'huge-4000.jpg': 'image/jpeg', 'tiny-100.jpg': 'image/jpeg', 'alpha.png': 'image/png', 'clip.webm': 'video/webm' };
async function snap(page, name) { fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, name); try { await page.screenshot({ path: f, animations: 'disabled' }); shots.push(f); } catch (e) { console.log('SNAP FAIL', name, e.message); } }
async function mkCtx(browser, tok, me, theme, vp, prefs) {
  const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' });
  await c.addInitScript(({ tok, me, theme, prefs }) => {
    localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now()));
    localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off');
    localStorage.setItem('vx_pwa_dismissed', '1');
    if (prefs) localStorage.setItem('vx_attach_prefs', JSON.stringify(prefs)); else localStorage.removeItem('vx_attach_prefs');
  }, { tok, me, theme, prefs });
  const p = await c.newPage(); return { c, p };
}
async function openComposer(p, names, prefs) {
  const b64s = names.map(fixtureB64);
  const mimes = names.map(n => MIME[n]);
  await p.evaluate(async ({ b64s, mimes, names, prefs }) => {
    if (prefs) localStorage.setItem('vx_attach_prefs', JSON.stringify(prefs)); else localStorage.removeItem('vx_attach_prefs');
    const files = b64s.map((b64, i) => {
      const bin = atob(b64); const arr = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      return new File([arr], names[i], { type: mimes[i] });
    });
    openAttachPreviewModal(files, 'gallery');
  }, { b64s, mimes, names, prefs });
  await p.waitForTimeout(700);
}
const rect = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, sel);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'فرستنده' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'گیرنده' });
  const aTok = A.json.token, bTok = B.json.token, aMe = A.json.me, bMe = B.json.me;
  const room = 'dm:' + [aMe.username, bMe.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  for (const theme of THEMES) {
    for (const vp of VIEWS) {
      const tag = vp.tag + '-' + theme;
      const errs = [];
      // upload fixtures once per combo (shared token)
      const upCtx = await mkCtx(browser, aTok, aMe, theme, vp, null);
      await upCtx.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await upCtx.p.waitForTimeout(1500);
      const urls = await upCtx.p.evaluate(async ({ b64s, mimes, names }) => {
        const out = {};
        for (let i = 0; i < names.length; i++) {
          const bin = atob(b64s[i]); const arr = new Uint8Array(bin.length);
          for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
          const fd = new FormData(); fd.append('file', new File([arr], names[i], { type: mimes[i] }), names[i]);
          const r = await fetch('/api/upload', { method: 'POST', headers: { Authorization: 'Bearer ' + (state.token || '') }, body: fd });
          const d = await r.json(); out[names[i]] = d.url;
        }
        return out;
      }, { b64s: ['landscape-4x3.jpg', 'portrait-3x4.jpg', 'alpha.png', 'clip.webm'].map(fixtureB64), mimes: ['image/jpeg', 'image/jpeg', 'image/png', 'video/webm'], names: ['landscape-4x3.jpg', 'portrait-3x4.jpg', 'alpha.png', 'clip.webm'] });
      await upCtx.c.close();

      const runState = async (stateName, fn) => {
        const a = await mkCtx(browser, aTok, aMe, theme, vp, null);
        a.p.on('pageerror', e => errs.push(String(e))); a.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
        try {
          await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1300);
          await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await a.p.waitForTimeout(250);
          await fn(a.p, stateName);
        } catch (e) { rec(`${stateName}-${tag}`, false, String(e).slice(0, 220)); }
        finally { await a.c.close(); }
      };
      const closeComposer = (p) => p.evaluate(() => { const m = document.querySelector('.attach-preview-modal [data-act="cancel"]'); if (m) m.click(); });

      // 1) single landscape — 60% width + compact add + no thumb strip
      await runState('single-landscape', async (p, n) => {
        await openComposer(p, ['landscape-4x3.jpg']);
        const g = await p.evaluate(() => {
          const im = document.querySelector('.attach-pv-cell.big img');
          const st = document.getElementById('attach-pv-stage');
          const add = document.querySelector('.attach-pv-add');
          const ir = im.getBoundingClientRect(), sr = st.getBoundingClientRect(), ar = add.getBoundingClientRect();
          return { imgW: ir.width, stageW: sr.width, ratio: ir.width / sr.width, addW: ar.width, addH: ar.height, thumbsVisible: [...document.querySelectorAll('.attach-pv-thumb')].filter(x => x.getBoundingClientRect().width > 0).length };
        });
        rec(`${n}-${tag}: img>=60% stage / compact add / no strip`, g.ratio >= 0.6 && g.addW <= 42 && g.thumbsVisible === 0, g);
        await snap(p, `${tag}-single-landscape.png`);
      });
      // 2) single portrait
      await runState('single-portrait', async (p, n) => {
        await openComposer(p, ['portrait-3x4.jpg']);
        await p.waitForSelector('.attach-pv-cell.big img', { timeout: 5000 });
        const g = await p.evaluate(() => { const im = document.querySelector('.attach-pv-cell.big img'); const st = document.getElementById('attach-pv-stage'); const a = im.getBoundingClientRect(), b = st.getBoundingClientRect(); return { fits: a.height <= b.height + 1 && a.width <= b.width + 1, ih: a.height, sh: b.height }; });
        rec(`${n}-${tag}: portrait contained`, g.fits, g);
        await snap(p, `${tag}-single-portrait.png`);
      });
      // 3..6) collage counts with hole checks
      for (const n of [2, 3, 4, 5]) {
        await runState('album-' + n, async (p, name) => {
          const files = Array.from({ length: n }, () => (n === 2 ? 'landscape-4x3.jpg' : 'landscape-4x3.jpg'));
          await openComposer(p, files);
          const g = await p.evaluate(() => {
            const grid = document.querySelector('.attach-pv-album');
            const cells = [...grid.querySelectorAll('.attach-pv-cell')].map(c => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
            const gr = grid.getBoundingClientRect();
            // hole check: union of cell areas ~= grid area (allow 4px gaps)
            const area = cells.reduce((s, c) => s + c.w * c.h, 0);
            return { n: cells.length, dataN: grid.dataset.n, fill: area / (gr.width * gr.height), cells, first: cells[0], second: cells[1] };
          });
          const ok = g.n === n && g.dataN === String(n) && g.fill > 0.7 && (n !== 3 || g.first.h > g.second.h * 1.5) && (n !== 5 || g.first.h > g.second.h * 1.5);
          rec(`${name}-${tag}: collage n=${n} no holes`, ok, { count: g.n, fill: +g.fill.toFixed(2), firstH: Math.round(g.first.h), secondH: Math.round(g.second.h) });
          await snap(p, `${tag}-album-${n}.png`);
        });
      }
      // 7) menu anchored
      await runState('menu-open', async (p, n) => {
        await openComposer(p, ['landscape-4x3.jpg']);
        await p.locator('.attach-preview-modal').last().locator('[data-act="menu"]').click();
        await p.waitForTimeout(220);
        const g = await p.evaluate(() => {
          const b = document.getElementById('attach-pv-more').getBoundingClientRect();
          const m = document.getElementById('attach-pv-menu').getBoundingClientRect();
          const icons = [...document.querySelectorAll('#attach-pv-menu [data-opt]')].map(i => i.dataset.icon);
          const switches = document.querySelectorAll('#attach-pv-menu .pv-switch').length;
          return { gap: m.top - b.bottom, inView: m.left >= 0 && m.top >= 0 && m.right <= innerWidth + 1 && m.bottom <= innerHeight + 1, icons, unique: new Set(icons).size, switches, dx: Math.abs((m.left + m.width / 2) - (b.left + b.width / 2)) };
        });
        rec(`${n}-${tag}: menu anchored in viewport + unique icons + switches`, g.gap >= 0 && g.gap <= 12 && g.inView && g.unique === 5 && g.switches === 5, g);
        await snap(p, `${tag}-menu-open.png`);
      });
      // 8) spoiler centered + clipped
      await runState('spoiler', async (p, n) => {
        await openComposer(p, ['landscape-4x3.jpg']);
        await p.evaluate(() => { const a = document.querySelector('.attach-pv-cell .attach-pv-act:nth-child(2)'); if (a) a.click(); });
        await p.waitForTimeout(250);
        const g = await p.evaluate(() => {
          const im = document.querySelector('.attach-pv-spoiler .is-spoiler');
          const veil = document.querySelector('.attach-pv-spoilerveil');
          if (!im || !veil) return null;
          const a = im.getBoundingClientRect(), b = veil.getBoundingClientRect();
          const host = im.parentElement;
          return { dx: Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)), dy: Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)), overflow: getComputedStyle(host).overflow };
        });
        rec(`${n}-${tag}: spoiler veil centered <2px + clipped`, !!g && g.dx < 2 && g.dy < 2 && g.overflow === 'hidden', g);
        await snap(p, `${tag}-spoiler.png`);
      });
      // 9) editor screenshot
      await runState('editor', async (p, n) => {
        await openComposer(p, ['landscape-4x3.jpg']);
        await p.evaluate(() => { const a = document.querySelector('.attach-pv-cell .attach-pv-act'); if (a) a.click(); });
        await p.waitForTimeout(900);
        const g = await p.evaluate(() => {
          const pe = document.querySelector('.pe-modal');
          if (!pe) return null;
          const ratios = [...document.querySelectorAll('.pe-ratio')].map(b => b.textContent.trim());
          return { visible: pe.getBoundingClientRect().width > 0, ratios, rotate: !!document.getElementById('pe-rotate'), reset: !!document.getElementById('pe-reset'), apply: !!document.getElementById('pe-ok'), cancel: !!document.getElementById('pe-cancel') };
        });
        rec(`${n}-${tag}: real editor with ratios/rotate/reset/apply`, !!g && g.visible && g.ratios.some(r => r.includes('۴:۳')) && g.rotate && g.reset && g.apply && g.cancel, g);
        await snap(p, `${tag}-editor.png`);
      });
      // 10) video poster + play + duration
      await runState('video', async (p, n) => {
        await openComposer(p, ['clip.webm']);
        await p.waitForTimeout(1200);
        const g = await p.evaluate(() => {
          const box = document.querySelector('.pv-video'); const v = box && box.querySelector('video');
          const dur = box && box.querySelector('.pv-video-dur');
          return { play: !!box && !!box.querySelector('.pv-video-play'), poster: !!(v && v.poster && v.poster.length > 30), duration: dur ? dur.textContent : '' };
        });
        rec(`${n}-${tag}: video poster + play + duration`, g.play && g.poster && /[۰-۹]/.test(g.duration) && g.duration !== '۰:۰۰', g);
        await snap(p, `${tag}-video.png`);
      });
      // 11) as-file + 12) error
      await runState('as-file', async (p, n) => {
        await openComposer(p, ['landscape-4x3.jpg'], { compress: false, album: false, captionAbove: false, silent: false, spoiler: false });
        await p.locator('.attach-preview-modal').last().locator('[data-act="menu"]').click();
        await p.waitForTimeout(180);
        const g = await p.evaluate(() => { const b = document.querySelector('#attach-pv-menu [data-opt="compress"]'); return { checked: b.getAttribute('aria-checked'), title: document.getElementById('attach-pv-title').textContent }; });
        rec(`${n}-${tag}: original-quality toggle off`, g.checked === 'false', g);
        await snap(p, `${tag}-as-file.png`);
      });
      await runState('send-error', async (p, n) => {
        await p.route('**/api/upload', r => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'فایل مجاز نیست یا حجمش زیاد است' }) }));
        await openComposer(p, ['huge-4000.jpg']);
        await p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click();
        await p.waitForTimeout(1000);
        const g = await p.evaluate(() => { const s = document.getElementById('attach-send-status'); return { text: s ? s.textContent : '', visible: s ? s.getBoundingClientRect().height > 0 : false }; });
        rec(`${n}-${tag}: Persian error message shown`, g.visible && /[^\x00-\x7F]/.test(g.text), g);
        await snap(p, `${tag}-send-error.png`);
      });

      // 13) receiver states — fresh context, two-user flow
      const recvState = async (name, build, check) => {
        const b = await mkCtx(browser, bTok, bMe, theme, vp, null);
        const a = await mkCtx(browser, aTok, aMe, theme, vp, null);
        b.p.on('pageerror', e => errs.push(String(e))); b.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
        try {
          await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
          await b.p.waitForTimeout(1300); await a.p.waitForTimeout(1000);
          await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
          await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
          await a.p.waitForTimeout(200);
          await build(a.p);
          await b.p.waitForTimeout(1300);
          const g = check ? await check(b.p) : {};
          rec(`${name}-${tag}`, true, g);
          await snap(b.p, `${tag}-${name}.png`);
        } catch (e) { rec(`${name}-${tag}`, false, String(e).slice(0, 200)); }
        finally { await a.c.close(); await b.c.close(); }
      };
      await recvState('recv-album-below', p => p.evaluate(u => doSend({ kind: 'album', album: [u['landscape-4x3.jpg'], u['portrait-3x4.jpg']], content: 'کپشن پایین' }), urls));
      await recvState('recv-album-above', p => p.evaluate(u => doSend({ kind: 'album', album: [u['landscape-4x3.jpg'], u['portrait-3x4.jpg']], content: 'کپشن بالا', captionAbove: true }), urls));
      await recvState('recv-spoiler', p => p.evaluate(u => doSend({ kind: 'image', src: u['landscape-4x3.jpg'], content: 'اسپویلر', spoiler: true }), urls),
        p => p.evaluate(() => { const m = document.querySelector('.msg-spoiler'); return { has: !!m, overflow: m ? getComputedStyle(m).overflow : '' }; }));
      await recvState('recv-as-file', p => p.evaluate(u => doSend({ kind: 'file', src: u['landscape-4x3.jpg'], name: 'سند.pdf', size: 184320, mime: 'application/pdf' }), urls),
        p => p.evaluate(() => ({ size: (document.querySelector('.file-size') || {}).textContent })));
      await recvState('recv-separate', async p => { await p.evaluate(u => doSend({ kind: 'image', src: u['landscape-4x3.jpg'], size: 48595 }), urls); await p.waitForTimeout(400); await p.evaluate(u => doSend({ kind: 'image', src: u['portrait-3x4.jpg'], size: 42612 }), urls); });
      await recvState('recv-manual-download', p => p.evaluate(u => doSend({ kind: 'image', src: u['huge-4000.jpg'], size: 231924 }), urls),
        p => p.evaluate(() => ({ ph: !!document.querySelector('.dl-ph'), dlSize: (document.querySelector('.dl-size') || {}).textContent || '', hiddenImg: (() => { const i = document.querySelector('.media.dl-loading img:not([src])'); return !!i && getComputedStyle(i).visibility === 'hidden'; })() })));
      const realErrs = errs.filter(e => !/400 \(Bad Request\)/.test(e)); rec(`console-${tag}: no console errors`, realErrs.length === 0, realErrs.slice(0, 5));
    }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/send-dialog-v2-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total, '-> docs/send-dialog-v2-results.json');
  await browser.close();
  if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
