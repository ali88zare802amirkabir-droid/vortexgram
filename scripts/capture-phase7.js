'use strict';
/* Phase 7 evidence: the six review findings, captured from the running build.

   Writes docs/parity/phase7-*.png and prints the measurements the report
   quotes, so the pictures and the numbers come from the same run:

     phase7-drawer-390.png    the phone drawer (stacking, one-row head, footer)
     phase7-title-390.png     the list header on the phone
     phase7-title-1280.png    the list header on the desktop column
     phase7-info-390.png      the info section the management page builds on
     phase7-manage-390.png    the management page, open over it
     phase7-manage-1280.png   the management page beside the list
     phase7-manage-channel-390.png  channel edit — the same page, different noun

   Run: node scripts/capture-phase7.js
*/
const path = require('path'), fs = require('fs'), http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3606);
const BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-phase7-db.json');
const OUT = path.join(root, 'docs', 'parity');

function req(method, p, body, token) {
  return new Promise((res, rej) => {
    const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, (x) => {
      let b = ''; x.on('data', (c) => (b += c));
      x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); });
    });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}

function start() {
  try { fs.unlinkSync(DB); } catch (e) {}
  const env = {
    ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB,
    RATE_LIMIT_MAX: '10000000', AUTH_RATE_LIMIT_MAX: '10000000',
  };
  const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 30000);
    c.stdout.on('data', (d) => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } });
    c.stderr.on('data', (d) => process.stderr.write(d));
    c.on('error', reject);
  });
}

const INIT = ([t, m]) => {
  localStorage.setItem('ft_token', t);
  localStorage.setItem('ft_me', JSON.stringify(m));
  localStorage.setItem('ft_me_ts', String(Date.now()));
  localStorage.setItem('vx_theme', 'night');
  localStorage.setItem('theme', 'night');
  localStorage.setItem('vx_pwa_dismissed', '1');
};

async function context(browser, w, h) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'fa-IR', serviceWorkers: 'block' });
  return c;
}

async function boot(page, url) {
  await page.goto(BASE + url, { waitUntil: 'load' });
  await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
  await page.waitForTimeout(1500);
}

(async () => {
  const proc = await start();
  const tag = Date.now().toString(36).slice(-6);
  const A = await req('POST', '/api/register', { username: 'p7cap' + tag, password: 'Test12345!', displayName: 'آلیس پارادایم' });
  const tok = A.json.token, me = A.json.me;
  const g = await req('POST', '/api/groups', { name: 'تیم پارادایم', description: 'گروه آزمون برای بررسی پنل مدیریت' }, tok);
  const gid = g.json.group.id;
  const ch = await req('POST', '/api/groups', { name: 'کانال پارادایم', description: 'کانال آزمون', type: 'channel' }, tok);
  const cid = ch.json.group.id;

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const shots = [];

  /* 390 — the drawer */
  {
    const c = await context(browser, 390, 844);
    await c.addInitScript(INIT, [tok, me]);
    const page = await c.newPage();
    await boot(page, '/app');
    await page.click('#cl-menu');
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const dr = document.getElementById('nav-sidebar'), sc = document.getElementById('scrim');
      const pill = document.querySelector('.vx-pill');
      const r = dr.getBoundingClientRect();
      return {
        drawerZ: getComputedStyle(dr).zIndex, scrimZ: sc && getComputedStyle(sc).zIndex,
        drawer: { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) },
        pillOpacity: pill ? getComputedStyle(pill).opacity : null,
        logo: (() => { const b = document.querySelector('#nav-sidebar .nav-logo b'); if (!b) return null; const q = b.getBoundingClientRect(); return { x: Math.round(q.x), w: Math.round(q.width), display: getComputedStyle(b).display }; })(),
        foot: [...document.querySelectorAll('#nav-foot .nav-foot-btn')].map((b) => {
          const q = b.getBoundingClientRect(), cs = getComputedStyle(b);
          return { h: Math.round(q.height), fd: cs.flexDirection, just: cs.justifyContent };
        }),
      };
    });
    await page.screenshot({ path: path.join(OUT, 'phase7-drawer-390.png') });
    shots.push({ file: 'phase7-drawer-390.png', measure: m });
    await c.close();
  }

  /* 390 — title row, info page, management page, channel edit */
  {
    const c = await context(browser, 390, 844);
    await c.addInitScript(INIT, [tok, me]);
    const page = await c.newPage();
    await boot(page, '/app');
    const title = await page.evaluate(() => {
      const t = document.querySelector('#chat-list-column .cl-title').getBoundingClientRect();
      const col = document.querySelector('#chat-list-column').getBoundingClientRect();
      const look = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x), w: Math.round(q.width) }; };
      return { fs: getComputedStyle(document.querySelector('#chat-list-column .cl-title')).fontSize, title: { x: Math.round(t.x), w: Math.round(t.width) }, column: { x: Math.round(col.x), w: Math.round(col.width) }, new: look('#cl-new'), menu: look('#cl-menu') };
    });
    await page.screenshot({ path: path.join(OUT, 'phase7-title-390.png'), clip: { x: 0, y: 0, width: 390, height: 150 } });
    await page.evaluate((id) => window.VXGroupInfo.open('group:' + id), gid);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(OUT, 'phase7-info-390.png') });
    await page.evaluate(() => { const b = document.querySelector('.vx-info-panel [data-act="manage"]'); if (b) b.click(); });
    await page.waitForTimeout(1500);
    const manage = await page.evaluate(() => {
      const p = document.querySelector('.gm-panel');
      const bar = p.querySelector('.gm-topbar'), hero = p.querySelector('.vx-hero');
      const card = p.querySelector('.vx-form-group');
      const bc = bar.getBoundingClientRect();
      return {
        topbar: { h: Math.round(bc.height) },
        hero: { y: Math.round(hero.getBoundingClientRect().y) },
        card: card && { radius: getComputedStyle(card).borderRadius, bg: getComputedStyle(card).backgroundColor },
        sections: [...p.querySelectorAll('.vx-form-sec')].map((e) => (e.textContent || '').trim()),
        saveIcon: (() => { const s = p.querySelector('.gm-save svg'); if (!s) return null; const q = s.getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height) }; })(),
        infoUnderneath: !!document.querySelector('.vx-info-panel.is-open'),
      };
    });
    await page.screenshot({ path: path.join(OUT, 'phase7-manage-390.png') });
    shots.push({ file: 'phase7-title-390.png', measure: title });
    shots.push({ file: 'phase7-manage-390.png', measure: manage });

    /* Esc returns to the info page; a second Esc closes it */
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    const esc1 = await page.evaluate(() => ({ gm: !!document.querySelector('.gm-panel'), info: !!document.querySelector('.vx-info-panel.is-open') }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const esc2 = await page.evaluate(() => ({ gm: !!document.querySelector('.gm-panel'), info: !!document.querySelector('.vx-info-panel.is-open') }));
    shots.push({ file: '(esc)', measure: { esc1, esc2 } });

    /* channel edit is the same page */
    await page.evaluate((id) => window.VXGroupInfo.open('group:' + id), cid);
    await page.waitForTimeout(1300);
    await page.evaluate(() => { const b = document.querySelector('.vx-info-panel [data-act="manage"]'); if (b) b.click(); });
    await page.waitForTimeout(1500);
    const chan = await page.evaluate(() => {
      const p = document.querySelector('.gm-panel');
      return {
        title: (p.querySelector('.gm-topbar-title') || {}).textContent.replace(/\s+/g, ' ').trim(),
        nameLabel: (p.querySelector('label[for="gm-name"]') || {}).textContent.trim(),
        sections: [...p.querySelectorAll('.vx-form-sec')].map((e) => (e.textContent || '').trim()),
      };
    });
    await page.screenshot({ path: path.join(OUT, 'phase7-manage-channel-390.png') });
    shots.push({ file: 'phase7-manage-channel-390.png', measure: chan });
    await c.close();
  }

  /* 1280 — the title row and the management page beside the list */
  {
    const c = await context(browser, 1280, 900);
    await c.addInitScript(INIT, [tok, me]);
    const page = await c.newPage();
    await page.goto(BASE + '/app?room=group%3A' + gid, { waitUntil: 'load' });
    await page.waitForSelector('#app:not(.hidden)', { timeout: 20000 });
    await page.waitForTimeout(1700);
    const title = await page.evaluate(() => {
      const t = document.querySelector('#chat-list-column .cl-title').getBoundingClientRect();
      const col = document.querySelector('#chat-list-column').getBoundingClientRect();
      return { fs: getComputedStyle(document.querySelector('#chat-list-column .cl-title')).fontSize, title: { x: Math.round(t.x), w: Math.round(t.width) }, column: { x: Math.round(col.x), w: Math.round(col.width) }, gapStart: Math.round(t.x - col.x), gapEnd: Math.round(col.right - t.right) };
    });
    await page.screenshot({ path: path.join(OUT, 'phase7-title-1280.png'), clip: { x: Math.max(0, Math.round(title.column.x) - 4), y: 0, width: Math.min(1280, 420), height: 150 } });
    await page.evaluate((id) => window.VXGroupInfo.open('group:' + id), gid);
    await page.waitForTimeout(1300);
    const between = await page.evaluate(() => {
      const t = document.querySelector('#chat-list-column .cl-title').getBoundingClientRect();
      const n = document.querySelector('#cl-new').getBoundingClientRect();
      const m = document.querySelector('#cl-menu').getBoundingClientRect();
      const hit = (a, b) => !!(a.x < b.right - 0.5 && a.right > b.x + 0.5 && a.y < b.bottom - 0.5 && a.bottom > b.y + 0.5);
      return { overlapsNew: hit(t, n), overlapsMenu: hit(t, m) };
    });
    await page.evaluate(() => { const b = document.querySelector('.vx-info-panel [data-act="manage"]'); if (b) b.click(); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, 'phase7-manage-1280.png') });
    shots.push({ file: 'phase7-title-1280.png', measure: { ...title, ...between } });
    await c.close();
  }

  await browser.close();
  proc.kill();
  console.log(JSON.stringify(shots, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
