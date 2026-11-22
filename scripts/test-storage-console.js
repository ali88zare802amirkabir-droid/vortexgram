'use strict';
/** Storage durability signals + missing-file placeholders + CSP/font checks. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'storage-console');
const RUN = 'sc' + Date.now().toString(36).slice(-5);
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 420) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, headers: x.headers, body: b, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function snap(p, n) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, n), animations: 'disabled' }); } catch (e) {} }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'آلیس' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'باب' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const health = await req('GET', '/api/health');
  rec('health-storage-fields', health.status === 200 && health.json.mediaStorage && typeof health.json.durableMedia === 'boolean' && !!health.json.durableHint, health.json);
  const missing = await req('GET', '/uploads/__missing_probe__.jpg', null, A.json.token);
  rec('clean-404-json', missing.status === 404 && /error/.test(missing.body) && !/<html/i.test(missing.body), { status: missing.status, body: missing.body.slice(0, 120) });
  const csp = await req('GET', '/index.html');
  const cspv = csp.headers['content-security-policy'] || '';
  rec('csp-no-external-fonts', /font-src 'self'/.test(cspv) && !/fonts\.googleapis/.test(cspv), { csp: cspv.slice(0, 260) });
  const htmlFiles = fs.readdirSync('public').filter(f => f.endsWith('.html'));
  const fontRefs = [];
  for (const f of htmlFiles) { const t = fs.readFileSync(path.join('public', f), 'utf8'); if (/fonts\.googleapis|fonts\.gstatic/.test(t)) fontRefs.push(f); }
  rec('html-no-google-fonts', fontRefs.length === 0, { files: htmlFiles.length, offenders: fontRefs });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const route of ['/index.html', '/landing.html', '/privacy.html', '/terms.html']) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fa-IR' });
    await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok: A.json.token, me: A.json.me });
    const p = await c.newPage(); const errors = []; p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror:' + e.message));
    await p.goto(BASE + route, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
    const cspErr = errors.filter(x => /Content Security Policy|Refused to load|font/i.test(x));
    rec('console-csp-' + route.replace(/\W/g, ''), cspErr.length === 0, cspErr.slice(0, 3));
    await c.close();
  }
  // avatar 404 fallback
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fa-IR' });
  await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); }, { tok: A.json.token, me: A.json.me });
  const p = await c.newPage(); const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
  const av = await p.evaluate(() => { const el = avatarEl({ displayName: 'آلیس تست', avatar: '/uploads/__missing_avatar__.jpg' }, 'md'); document.body.appendChild(el); const img = el.querySelector('img'); if (img) img.onerror(); return { hasImg: !!el.querySelector('img'), text: el.textContent.trim(), cls: el.className }; });
  rec('avatar-404-fallback', !av.hasImg && av.text.length > 0 && /hg-/.test(av.cls), av);
  await snap(p, 'avatar-fallback.png');
  // media 404 placeholder
  await p.evaluate(r => { try { openRoom(r); } catch (e) {} doSend({ kind: 'image', src: '/uploads/__missing_media__.jpg', name: 'x.jpg', size: 1000 }); }, room);
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const b = document.querySelector('.dl-manual'); if (b) b.click(); });
  await p.waitForTimeout(1500);
  const ph = await p.evaluate(() => ({ text: document.querySelector('.dl-size') ? document.querySelector('.dl-size').textContent : '', hasPh: !!document.querySelector('.dl-ph') }));
  rec('media-404-placeholder', ph.hasPh && /در دسترس نیست/.test(ph.text), ph);
  await snap(p, 'media-placeholder.png');
  rec('console-no-repeat', errs.filter(x => /__missing/.test(x)).length <= 2, errs.slice(0, 3));
  await browser.close();
  fs.writeFileSync('docs/storage-console-results.json', JSON.stringify({ at: new Date().toISOString(), results }, null, 2), 'utf8');
  console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
})().catch(e => { console.error(e); process.exit(1); });
