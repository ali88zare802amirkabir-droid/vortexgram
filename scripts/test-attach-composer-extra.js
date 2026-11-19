'use strict';
/** Extra option checks: send-as-file (no compression), separate sends, spoiler reveal, add/delete. */
const fs = require('fs'); const http = require('http'); const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const RUN = 'ax' + Date.now().toString(36).slice(-5);
const results = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}` + (actual !== undefined ? ' ' + JSON.stringify(actual).slice(0, 240) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function mk(browser, tok, me, theme) { const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' }); await c.addInitScript(({ tok, me, theme }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_theme_pref', theme); localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day'); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok, me, theme }); const p = await c.newPage(); return { c, p }; }
const mkFiles = (page) => page.evaluate(async () => { const mk1 = (c) => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 30; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 50, 30); cv.toBlob(bb => r(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9); }); return [await mk1('red'), await mk1('green')]; });

(async () => {
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'A' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'B' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const a = await mk(browser, A.json.token, A.json.me, 'light');
  const b = await mk(browser, B.json.token, B.json.me, 'light');
  const errs = []; a.p.on('pageerror', e => errs.push(String(e))); a.p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await a.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await b.p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await a.p.waitForTimeout(1800); await b.p.waitForTimeout(1200);
  await a.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await b.p.evaluate(r => { try { openRoom(r); } catch (e) {} }, room); await a.p.waitForTimeout(500);

  // --- send as file (compression off) ---
  await a.p.evaluate(() => { try { localStorage.setItem('vx_attach_prefs', JSON.stringify({ compress: false, album: false, captionAbove: false, silent: false, spoiler: false })); } catch (e) {} });
  await a.p.evaluate(async () => { const mk1 = (c) => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 30; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 50, 30); cv.toBlob(bb => r(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9); }); openAttachPreviewModal([await mk1('red'), await mk1('green')], 'gallery'); });
  await a.p.waitForTimeout(400);
  await a.p.locator('[data-act="send"]').click();
  await a.p.waitForTimeout(3000);
  await b.p.waitForTimeout(1200);
  const asFile = await b.p.evaluate(() => { const r = state.rooms[state.room]; const m = r && r.messages && r.messages[r.messages.length - 1]; return { kind: m && m.kind, asFile: m && m.asFile, hasFileRow: !!document.querySelector('.file-row') }; });
  rec('send-as-file: compress off sends document (kind=file+asFile)', asFile.kind === 'file' || asFile.asFile, asFile);

  // --- separate sends (album off) ---
  await a.p.evaluate(() => { try { localStorage.setItem('vx_attach_prefs', JSON.stringify({ compress: true, album: false, captionAbove: false, silent: false, spoiler: false })); } catch (e) {} });
  const before = await b.p.evaluate(() => (state.rooms[state.room]?.messages || []).length);
  await a.p.evaluate(async () => { const mk1 = (c) => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 30; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 50, 30); cv.toBlob(bb => r(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9); }); openAttachPreviewModal([await mk1('red'), await mk1('green')], 'gallery'); });
  await a.p.waitForTimeout(400);
  await a.p.locator('[data-act="send"]').click();
  await a.p.waitForTimeout(3500);
  await b.p.waitForTimeout(1500);
  const afterCount = await b.p.evaluate(() => (state.rooms[state.room]?.messages || []).length);
  rec('separate send: album off sends 2 distinct messages', afterCount - before >= 2, { before, after: afterCount });

  // --- spoiler reveal on receiver ---
  await a.p.evaluate(() => { try { localStorage.setItem('vx_attach_prefs', JSON.stringify({ compress: true, album: false, captionAbove: false, silent: false, spoiler: true })); } catch (e) {} });
  await a.p.evaluate(async () => { const mk1 = (c) => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 30; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 50, 30); cv.toBlob(bb => r(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9); }); openAttachPreviewModal([await mk1('red'), await mk1('green')], 'gallery'); });
  await a.p.waitForTimeout(400);
  await a.p.locator('[data-act="send"]').click();
  await a.p.waitForTimeout(3000);
  await b.p.waitForTimeout(1500);
  const spoilState = await b.p.evaluate(() => {
    const veils = [...document.querySelectorAll('.msg-spoiler .spoiler-veil')];
    const before = veils.length > 0 && !!document.querySelector('.msg-spoiler .spoiler-target');
    veils.forEach((v) => v.click());
    const after = !!document.querySelector('.msg-spoiler .spoiler-target');
    return { beforeBlur: before, afterClickBlur: after, veils: veils.length };
  });
  rec('spoiler reveal: receiver click removes blur', spoilState.beforeBlur === true && spoilState.afterClickBlur === false, spoilState);

  // --- add + delete items in composer ---
  await a.p.evaluate(async () => { const mk1 = (c) => new Promise(r => { const cv = document.createElement('canvas'); cv.width = 50; cv.height = 30; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 50, 30); cv.toBlob(bb => r(new File([bb], c + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9); }); openAttachPreviewModal([await mk1('red'), await mk1('green')], 'gallery'); });
  await a.p.waitForTimeout(300);
  const t1 = await a.p.evaluate(() => document.querySelectorAll('.attach-pv-thumb').length);
  await a.p.setInputFiles('#attach-pv-add-input', { name: 'extra.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('ffd8ffdb', 'hex') }).catch(() => {});
  await a.p.waitForTimeout(300);
  const tAdd = await a.p.evaluate(() => document.querySelectorAll('.attach-pv-thumb').length);
  await a.p.evaluate(() => { const rm = document.querySelector('.attach-pv-cell .attach-pv-act.danger'); if (rm) rm.click(); });
  await a.p.waitForTimeout(200);
  const t2 = await a.p.evaluate(() => document.querySelectorAll('.attach-pv-thumb').length);
  rec('add/delete items updates thumbnail count', tAdd === t1 + 1 && t2 === t1, { before: t1, afterAdd: tAdd, afterDelete: t2 });
  await a.p.evaluate(() => { let b = document.querySelector('.attach-preview-modal [data-act="cancel"]'); if (b) b.click(); });

  rec('no console errors (extra)', errs.length === 0, errs.slice(0, 4));
  const summary = { run: RUN, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results };
  fs.mkdirSync('docs', { recursive: true }); fs.writeFileSync('docs/attach-composer-extra-results.json', JSON.stringify(summary, null, 2), 'utf8');
  console.log('\nSUMMARY', summary.passed, '/', summary.total);
  await browser.close(); if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
