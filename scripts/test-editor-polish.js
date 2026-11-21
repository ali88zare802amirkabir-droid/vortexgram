'use strict';
/** Photo editor phase-1 polish: tokens, tiles, WYSIWYG, compare, white frame, chip, toolbar, censor fixture. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'editor-polish');
const RUN = 'pl' + Date.now().toString(36).slice(-5);
const VIEWS = [{ tag: 'd1440', w: 1440, h: 900, mobile: false }, { tag: 'm390', w: 390, h: 844, mobile: true }].filter(v => !process.env.VIEW_FILTER || v.tag === process.env.VIEW_FILTER);
const THEMES = ['light', 'dark'].filter(t => !process.env.THEME_FILTER || t === process.env.THEME_FILTER);
const CHUNK = (process.env.THEME_FILTER || 'all') + '-' + (process.env.VIEW_FILTER || 'all');
const results = [], shots = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 320) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
const B64 = (name) => fs.readFileSync(path.join('tests', 'fixtures', name)).toString('base64');
async function snap(p, name) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, name), animations: 'disabled' }); shots.push(name); } catch (e) {} }
async function saveRegion(p, name) {
  const b64 = await p.evaluate(() => {
    const cv = document.getElementById('pe-canvas'), g = cv.getContext('2d');
    const sz = Math.min(160, cv.width >> 2, cv.height >> 2);
    const sx = (cv.width >> 1) - (sz >> 1), sy = (cv.height >> 1) - (sz >> 1);
    const tmp = document.createElement('canvas'); tmp.width = sz; tmp.height = sz;
    tmp.getContext('2d').putImageData(g.getImageData(sx, sy, sz, sz), 0, 0);
    const out = document.createElement('canvas'); out.width = sz * 4; out.height = sz * 4;
    const ox = out.getContext('2d'); ox.imageSmoothingEnabled = false; ox.drawImage(tmp, 0, 0, sz * 4, sz * 4);
    return out.toDataURL('image/png').split(',')[1];
  });
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.from(b64, 'base64')); shots.push(name);
}
async function mk(browser, tok, me, theme, vp) { const c = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_theme_auto', 'off'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); return { c, p }; }
async function openEditor(p, fixture) {
  const b64 = B64(fixture);
  await p.evaluate(b64 => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); openAttachPreviewModal([new File([a], 'x.jpg', { type: 'image/jpeg' })], 'gallery'); }, b64);
  await p.waitForTimeout(450);
  await p.evaluate(() => { const e = document.querySelector('[data-edit-id]'); if (e) e.click(); });
  await p.waitForSelector('.pe-ov', { timeout: 8000 }); await p.waitForTimeout(650);
}
const CONTRAST = `(() => {
  function rgb(c){ const m=String(c).match(/[0-9.]+/g); return m?m.slice(0,3).map(Number):[0,0,0]; }
  function lum(c){ const v=rgb(c).map(x=>{ x/=255; return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4); }); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; }
  function ratio(a,b){ const l1=lum(a),l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); }
  return { ratio };
})()`;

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
      await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await a.p.waitForTimeout(1400);
      await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.waitForTimeout(900);
      await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
      await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room);
      await a.p.waitForTimeout(250);
      await openEditor(a.p, 'landscape-4x3.jpg');

      // 1 + 2 + contrast + chip + white frame in one computed pass
      const ui = await a.p.evaluate('(() => { const H = ' + CONTRAST + '; const ratio = H.ratio; return ' + `(() => {
        document.getElementById('pe-g-draw').click();
        const g = s => getComputedStyle(document.querySelector(s));
        const modal = g('.pe-modal'), top = g('.pe-top'), dock = g('.pe-dock'), stage = g('.pe-stage'), dims = g('.pe-dims'), tool = g('.pe-tool'), canvas = g('#pe-canvas');
        const ttl = document.querySelector('.pe-top-ttl'), ib = document.querySelector('.pe-ib'), toolEl = document.querySelector('.pe-tool');
        return {
          modalBg: modal.backgroundColor, topBg: top.backgroundColor, dockBg: dock.backgroundColor, stageBg: stage.backgroundImage + '|' + stage.backgroundColor,
          dimsBg: dims.backgroundColor, dimsColor: dims.color, dimsDir: dims.direction, dimsBidi: dims.unicodeBidi, dimsSpacing: dims.letterSpacing, dimsText: document.querySelector('#pe-dims').textContent,
          textContrast: +ratio(getComputedStyle(ttl).color, top.backgroundColor).toFixed(2),
          iconContrast: +ratio(getComputedStyle(ttl.querySelector('.icon')).color, top.backgroundColor).toFixed(2),
          ibContrast: +ratio(getComputedStyle(ib).color, top.backgroundColor).toFixed(2),
          toolContrast: +ratio(getComputedStyle(toolEl).color, g('.pe-panel').backgroundColor).toFixed(2),
          canvasBorder: canvas.borderTopWidth + '/' + canvas.borderTopStyle,
          tools: [...document.querySelectorAll('.pe-tool')].map(x => ({ icon: x.querySelector('[data-lucide]').dataset.lucide, label: x.querySelector('span').textContent, w: Math.round(x.getBoundingClientRect().width), h: Math.round(x.getBoundingClientRect().height), iconTop: x.querySelector('.icon').getBoundingClientRect().bottom < x.querySelector('span').getBoundingClientRect().top })),
          colors: [...document.querySelectorAll('.pe-color')].map(x => x.offsetTop),
          paletteCols: getComputedStyle(document.querySelector('.pe-colors')).gridTemplateColumns.split(' ').length
        };
      })()` + '; })()');
      await a.p.evaluate(() => document.getElementById('pe-g-crop').click()); await a.p.waitForTimeout(150);
      rec(`editor-tokens-dark-${tag}`, ui.modalBg !== 'rgba(0, 0, 0, 0)' && ui.topBg === ui.dockBg && ui.stageBg.includes('rgb(6, 10, 20)'), { modal: ui.modalBg, top: ui.topBg, dock: ui.dockBg, stage: ui.stageBg.slice(-30) });
      rec(`contrast-${tag}`, ui.textContrast >= 4.5 && ui.iconContrast >= 3 && ui.ibContrast >= 4.5 && ui.toolContrast >= 4.5, { text: ui.textContrast, icon: ui.iconContrast, ib: ui.ibContrast, tool: ui.toolContrast });
      const uniq = new Set(ui.tools.map(x => x.icon));
      rec(`pen-tiles-${tag}`, ui.tools.length === 7 && uniq.size === 7 && ui.tools.every(x => x.iconTop && Math.abs(x.w - ui.tools[0].w) <= 1 && Math.abs(x.h - ui.tools[0].h) <= 1), { count: ui.tools.length, uniqueIcons: uniq.size, icons: ui.tools.map(x => x.icon), tile: [ui.tools[0].w, ui.tools[0].h] });
      const rows = [...new Set(ui.colors)];
      rec(`palette-5x2-${tag}`, ui.colors.length === 10 && ui.paletteCols === 5 && rows.length === 2 && rows.every(r => ui.colors.filter(t => t === r).length === 5), { count: ui.colors.length, cols: ui.paletteCols, rows: rows.length });
      rec(`dims-chip-${tag}`, ui.dimsDir === 'ltr' && ui.dimsBidi === 'isolate' && ui.dimsSpacing === 'normal' && /^۱۲۰۰ × ۹۰۰$/.test(ui.dimsText), { dir: ui.dimsDir, bidi: ui.dimsBidi, spacing: ui.dimsSpacing, text: ui.dimsText });
      rec(`no-white-frame-${tag}`, /^0px\//.test(ui.canvasBorder), { canvasBorder: ui.canvasBorder });
      await snap(a.p, `${tag}-editor.png`);

      // 4) compare button + label only while holding
      const cmpInit = await a.p.evaluate(() => ({ title: document.getElementById('pe-compare-btn').title, labelHidden: document.getElementById('pe-compare-label').hidden }));
      await a.p.evaluate(() => { const b = document.getElementById('pe-compare-btn'); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, isPrimary: true, bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); });
      await a.p.waitForTimeout(200);
      const cmpHold = await a.p.evaluate(() => document.getElementById('pe-compare-label').hidden);
      await snap(a.p, `${tag}-compare-hold.png`);
      await a.p.evaluate(() => document.getElementById('pe-compare-btn').dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, isPrimary: true, bubbles: true })));
      await a.p.waitForTimeout(200);
      const cmpAfter = await a.p.evaluate(() => document.getElementById('pe-compare-label').hidden);
      rec(`compare-button-${tag}`, /نگه دارید/.test(cmpInit.title) && cmpInit.labelHidden === true && cmpHold === false && cmpAfter === true, { ...cmpInit, labelDuringHold: cmpHold, labelAfter: cmpAfter });

      // 3) WYSIWYG: crop 1:1 -> pen tab shows same square
      await a.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-ratio')].find(x => x.textContent.includes('۱:۱')); if (b) b.click(); });
      await a.p.waitForTimeout(300);
      const cropChip = await a.p.evaluate(() => document.getElementById('pe-dims').textContent);
      await a.p.evaluate(() => document.getElementById('pe-g-draw').click());
      await a.p.waitForTimeout(400);
      const penView = await a.p.evaluate(() => { const cv = document.getElementById('pe-canvas'); const r = cv.getBoundingClientRect(); return { w: cv.width, h: cv.height, aspect: +(r.width / r.height).toFixed(3), chip: document.getElementById('pe-dims').textContent, cropVisible: getComputedStyle(document.getElementById('pe-crop')).display !== 'none' }; });
      rec(`wysiwyg-crop-to-pen-${tag}`, /۹۰۰ × ۹۰۰/.test(cropChip) && penView.w === 900 && penView.h === 900 && Math.abs(penView.aspect - 1) < .02 && penView.chip === cropChip && !penView.cropVisible, { cropChip, ...penView });
      await snap(a.p, `${tag}-pen-tab.png`);

      // 8) censor fixture: std-dev drop + pen color on path + zoomed before/after
      {
        const ctx2 = await mk(browser, A.json.token, A.json.me, theme, vp);
        try {
          await ctx2.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await ctx2.p.waitForTimeout(1300);
          await ctx2.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await ctx2.p.waitForTimeout(200);
          await openEditor(ctx2.p, 'censor-detail.png');
          await ctx2.p.evaluate(() => document.getElementById('pe-g-draw').click()); await ctx2.p.waitForTimeout(250);
          const stats = () => ctx2.p.evaluate(() => {
            const cv = document.getElementById('pe-canvas'), g = cv.getContext('2d');
            const sz = Math.min(160, cv.width >> 2, cv.height >> 2);
            const d = g.getImageData((cv.width >> 1) - (sz >> 1), (cv.height >> 1) - (sz >> 1), sz, sz).data;
            const v = []; for (let i = 0; i < d.length; i += 4) v.push((d[i] + d[i + 1] + d[i + 2]) / 3);
            const mean = v.reduce((a, b) => a + b, 0) / v.length;
            const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) * (x - mean), 0) / v.length);
            let reds = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 140 && d[i + 1] < 130 && d[i + 2] < 130) reds++;
            return { sd: +sd.toFixed(2), reds };
          });
          await saveRegion(ctx2.p, `${tag}-censor-before.png`);
          const before = await stats();
          // censor stroke
          await ctx2.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-tool')].find(x => x.textContent.includes('سانسور')); if (b) b.click(); });
          await ctx2.p.evaluate(() => { const cv = document.getElementById('pe-canvas'), r = cv.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
            const ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
            ev('pointerdown', cx - 50, cy - 10);
            for (let i = 1; i <= 12; i++) ev('pointermove', cx - 50 + (100 * i / 12), cy - 10 + (20 * i / 12));
            window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true }));
          });
          await ctx2.p.waitForTimeout(350);
          await saveRegion(ctx2.p, `${tag}-censor-after.png`);
          const afterCensor = await stats();
          // pen stroke with selected red color (index 2 = #e53935)
          await ctx2.p.evaluate(() => { const b = [...document.querySelectorAll('.pe-tool')].find(x => x.textContent.includes('مداد')); if (b) b.click(); const c = document.querySelectorAll('.pe-color')[2]; if (c) c.click(); });
          await ctx2.p.evaluate(() => { const cv = document.getElementById('pe-canvas'), r = cv.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
            const ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 11, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
            ev('pointerdown', cx - 60, cy + 12);
            for (let i = 1; i <= 12; i++) ev('pointermove', cx - 60 + (120 * i / 12), cy + 12);
            window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, pointerType: 'touch', isPrimary: true, bubbles: true }));
            ev('pointerdown', cx - 50, cy - 25);
            for (let i = 1; i <= 10; i++) ev('pointermove', cx - 50 + (100 * i / 10), cy - 25);
            window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 12, pointerType: 'touch', isPrimary: true, bubbles: true }));
          });
          await ctx2.p.waitForTimeout(350);
          const afterPen = await stats();
          rec(`censor-blur-${tag}`, afterCensor.sd < before.sd * .85, { beforeSd: before.sd, afterSd: afterCensor.sd });
          rec(`pen-color-${tag}`, afterPen.reds > before.reds + 20, { beforeReds: before.reds, afterReds: afterPen.reds });
        } catch (e) { rec(`censor-fixture-${tag}`, false, String(e).slice(0, 220)); }
        finally { await ctx2.c.close(); }
      }

      // 7) dialog item toolbar inset/token + apply screenshot
      const tb = await a.p.evaluate(() => { const t = document.querySelector('.attach-pv-acts'); if (!t) return null; const cell = t.closest('.attach-pv-cell').getBoundingClientRect(); const r = t.getBoundingClientRect(); const act = getComputedStyle(t.querySelector('.attach-pv-act')); return { top: +(r.top - cell.top).toFixed(1), right: +(cell.right - r.right).toFixed(1), left: +(r.left - cell.left).toFixed(1), bg: act.backgroundColor, border: act.borderTopColor, danger: getComputedStyle(t.querySelector('.danger')).backgroundColor }; });
      rec(`dialog-toolbar-${tag}`, !!tb && Math.abs(tb.top - 8) < 1.5 && (Math.abs(tb.right - 8) < 1.5 || Math.abs(tb.left - 8) < 1.5) && /(rgba?\(|color\()/.test(tb.bg), tb);
      await a.p.evaluate(() => document.getElementById('pe-ok').click()); await a.p.waitForTimeout(800);
      await snap(a.p, `${tag}-after-apply.png`);
      await a.p.locator('.attach-preview-modal').last().locator('[data-act="send"]').click(); await a.p.waitForTimeout(4200);
      const recv = await b.p.evaluate(async () => { const r = state.rooms[state.room], ms = r && r.messages || [], m = ms[ms.length - 1]; if (!m) return null; const res = await fetch(m.src, { headers: { Authorization: 'Bearer ' + (state.token || '') } }); const bmp = await createImageBitmap(await res.blob()); return { w: bmp.width, h: bmp.height }; });
      const dbg = await a.p.evaluate(() => { const im = document.querySelector('.attach-pv-cell.big img'); const r = state.rooms[state.room], ms = r && r.messages || [], m = ms[ms.length - 1]; return { preview: im ? { w: im.naturalWidth, h: im.naturalHeight } : null, last: m ? { kind: m.kind, src: m.src, size: m.size } : null, count: ms.length }; });
      rec(`receiver-square-${tag}`, !!recv && recv.w === 900 && recv.h === 900, { recv, dbg });
      rec(`console-${tag}`, errs.length === 0, errs.slice(0, 4));
    } catch (e) { rec(`scenario-${tag}`, false, String(e).slice(0, 260)); }
    finally { await a.c.close(); await b.c.close(); }
  }
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
  fs.writeFileSync('docs/editor-polish-' + CHUNK + '-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
