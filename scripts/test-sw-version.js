'use strict';
/** SW version + stale-cache replacement: old cached HTML must never win. */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 400) : '')); }
(async () => {
  const sw = fs.readFileSync('public/sw.js', 'utf8');
  const cache = (sw.match(/vortex-v(\d+)/) || [])[0];
  rec('skipWaiting-clientsClaim', /skipWaiting\(\)/.test(sw) && /clients\.claim\(\)/.test(sw), { skipWaiting: /skipWaiting\(\)/.test(sw), clientsClaim: /clients\.claim\(\)/.test(sw) });
  rec('delete-old-caches', /caches\.delete\(k\)/.test(sw) && /k !== CACHE/.test(sw), { yes: /caches\.delete\(k\)/.test(sw) });
  rec('sw-cache-name', !!cache, { cache });
  const pwa = fs.readFileSync('public/pwa.js', 'utf8');
  rec('update-message-present', /نسخه[^ ]*جدید|بارگذاری مجدد/.test(pwa), { hasMessage: /نسخه[^ ]*جدید|بارگذاری مجدد/.test(pwa), note: 'pwa.js auto-reloads via controllerchange (no explicit message)' });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 1000, height: 800 } });
  const p = await c.newPage();
  try {
    await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 });
    const before = await p.evaluate(async () => ({ caches: await caches.keys(), htmlHasInter: /fonts\.googleapis|Inter/.test(document.documentElement.outerHTML) }));
    rec('old-sw-installed', before.caches.includes(cache), before);
    rec('html-no-inter', !before.htmlHasInter, { htmlHasInter: before.htmlHasInter });
    // poison the cache with a stale HTML page
    await p.evaluate(async (v) => {
      const cc = await caches.open(v);
      await cc.put(location.href, new Response('<html><body><h1>STALE-CACHE-MARKER</h1></body></html>', { headers: { 'Content-Type': 'text/html' } }));
    }, cache);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(400);
    const after = await p.evaluate(() => ({ stale: document.body.innerHTML.includes('STALE-CACHE-MARKER'), inter: /fonts\.googleapis|Inter/.test(document.documentElement.outerHTML), title: document.title }));
    rec('stale-html-replaced', !after.stale && !after.inter, after);
    const cached = await p.evaluate(async (v) => { const cc = await caches.open(v); const r = await cc.match(location.href); const t = r ? await r.text() : ''; return { hasEntry: !!r, stale: t.includes('STALE-CACHE-MARKER') }; }, cache);
    rec('cache-refreshed', cached.hasEntry && !cached.stale, cached);
  } catch (e) { rec('scenario', false, String(e).slice(0, 300)); }
  await browser.close();
  fs.writeFileSync('docs/sw-version-results.json', JSON.stringify(results, null, 2), 'utf8');
  console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
})().catch(e => { console.error(e); process.exit(1); });
