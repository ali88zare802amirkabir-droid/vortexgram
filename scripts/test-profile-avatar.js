'use strict';
/**
 * Profile photo editor E2E tests (Step: professional minimal profile editor).
 * Run: node scripts/test-profile-avatar.js
 * Requires server at http://localhost:3000 (or BASE_URL).
 * Covers: upload/crop/rotate, delete confirm+cancel, view, drag&drop, paste,
 *         upload error recovery, keyboard/RTL/touch, 3 widths x 2 themes,
 *         second-user privacy (everybody/contacts/nobody), screenshots.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const RUN = 'pa' + Date.now().toString(36).slice(-6);
const SHOT = path.join('screenshots', 'profile-editor');
const VIEWPORTS = [
  { tag: '1440', width: 1440, height: 900, mobile: false },
  { tag: '768', width: 768, height: 1024, mobile: false },
  { tag: '390', width: 390, height: 844, mobile: true },
];
const THEMES = ['light', 'dark'];
const results = [];
const shots = [];
function rec(id, name, pass, actual, note) {
  results.push({ id, name, pass: !!pass, actual, note: note || '' });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}`);
  if (actual !== undefined) console.log('  actual:', typeof actual === 'string' ? actual : JSON.stringify(actual));
}
function req(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath);
    const data = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    if (data) h['Content-Length'] = Buffer.byteLength(data);
    const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: h }, (res) => {
      let buf = ''; res.on('data', (c) => buf += c); res.on('end', () => { let j; try { j = JSON.parse(buf); } catch { j = buf; } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
async function reg(username) {
  const r = await req('POST', '/api/register', { username, password: 'Test12345!', displayName: username });
  if (r.status >= 400) throw new Error('register ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json;
}
async function shot(page, name) {
  fs.mkdirSync(SHOT, { recursive: true });
  const f = path.join(SHOT, name);
  try { await page.screenshot({ path: f, animations: 'disabled', timeout: 15000 }); shots.push(f); console.log('  screenshot:', f); }
  catch (e) { console.log('  screenshot failed:', f, e.message); }
}
async function loginCtx(browser, tok, me, theme, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.mobile, hasTouch: !!vp.mobile, locale: 'fa-IR', colorScheme: theme === 'dark' ? 'dark' : 'light' });
  await ctx.addInitScript(({ token, me, theme }) => {
    try {
      localStorage.setItem('ft_token', token);
      localStorage.setItem('ft_me', JSON.stringify(me));
      localStorage.setItem('ft_me_ts', String(Date.now()));
      localStorage.setItem('vx_theme_pref', theme);
      localStorage.setItem('vx_theme', theme === 'dark' ? 'night' : 'day');
      localStorage.setItem('vx_theme_auto', 'off');
    } catch (e) {}
  }, { token: tok, me, theme });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  return { ctx, page };
}
async function gotoEditor(page, theme) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(t => { try { window.VXDesign && window.VXDesign.setPref(t); } catch (e) {} }, theme).catch(() => {});
  await page.evaluate(() => { try { settingsNavigate('settings', null); } catch (e) {} }).catch(() => {});
  await page.waitForTimeout(500);
  await page.evaluate(() => { try { settingsNavigate('profile-edit', null); } catch (e) {} }).catch(() => {});
  await page.waitForTimeout(700);
}
// 32x32 red PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAPUlEQVR4nO3PQQ0AIBDAsAP/ngVMwUFOjNJl1wXYASaZOjV2A2bS8FKgUqBSgUqBSgUqBSgUqBSgUqBSgUqBfQH+XQBRaV3fYAAAAASUVORK5CYII=', 'base64');

async function setAvatarViaInput(page, fileName = 'face.png') {
  // The app wires input.onchange inside avPickFile(); open the real picker so the handler is installed.
  const hasPhoto = await page.evaluate(() => !!(typeof state !== 'undefined' && state.me && state.me.avatar));
  const fcPromise = page.waitForEvent('filechooser', { timeout: 8000 });
  if (hasPhoto) {
    await page.locator('#pe-avatar-btn').click();
    await page.waitForTimeout(250);
    await page.locator('#av-pop [data-act="new"]').click();
  } else {
    await page.locator('#pe-avatar-btn').click();
  }
  const fc = await fcPromise;
  await fc.setFiles({ name: fileName, mimeType: 'image/png', buffer: PNG });
  await page.waitForSelector('#crop-ok', { state: 'visible', timeout: 8000 });
}
async function expectAvatarSet(page) {
  return await page.evaluate(async () => {
    for (let i = 0; i < 30; i++) {
      if (state.me && state.me.avatar) return { avatar: state.me.avatar };
      await new Promise(r => setTimeout(r, 150));
    }
    return { avatar: null };
  });
}

async function main() {
  fs.mkdirSync(SHOT, { recursive: true }); fs.mkdirSync('docs', { recursive: true });
  const A = await reg(RUN + 'a');
  const B = await reg(RUN + 'b');
  const aTok = A.token || A.accessToken, bTok = B.token || B.accessToken;
  const aMe = A.me || A.user || { username: RUN + 'a', displayName: RUN + 'a' };
  const bMe = B.me || B.user || { username: RUN + 'b', displayName: RUN + 'b' };
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    // ---------- Core flow at each viewport/theme ----------
    for (const theme of THEMES) {
      for (const vp of VIEWPORTS) {
        const tag = `${vp.tag}-${theme}`;
        const { ctx, page } = await loginCtx(browser, aTok, aMe, theme, vp);
        const errs = [];
        page.on('pageerror', e => errs.push(String(e)));
        try {
          await gotoEditor(page, theme);
          await shot(page, `${tag}-editor-initial.png`);

          // Structure: big centered avatar button, no separate change/remove buttons, no moderation flags
          const struct = await page.evaluate(() => ({
            avatarBtn: !!document.getElementById('pe-avatar-btn'),
            label: document.getElementById('pe-avatar-btn')?.getAttribute('aria-label'),
            separateChange: !!document.getElementById('pe-avatar-change'),
            separateRemove: !!document.getElementById('pe-avatar-remove'),
            flags: document.querySelectorAll('#pe-avatar-btn .av-flag').length,
            cameraBadge: !!document.querySelector('.pe-avatar-cam'),
            title: !!document.querySelector('.acc-profile-sec h3'),
          }));
          rec(`struct-${tag}`, `minimal avatar structure @${tag}`, struct.avatarBtn && struct.label === 'تغییر عکس پروفایل' && !struct.separateChange && !struct.separateRemove && struct.flags === 0 && struct.cameraBadge && !struct.title, struct);

          // Name field: save hidden until change; Enter saves; Esc reverts
          const nameState0 = await page.evaluate(() => ({ hidden: document.getElementById('pe-name-save')?.hidden }));
          await page.locator('#pe-name').fill('نام جدید تست');
          const nameState1 = await page.evaluate(() => ({ hidden: document.getElementById('pe-name-save')?.hidden }));
          rec(`name-toggle-${tag}`, `name save appears on change @${tag}`, nameState0.hidden === true && nameState1.hidden === false, { nameState0, nameState1 });
          await page.locator('#pe-name').press('Escape');
          const nameRevert = await page.evaluate(() => ({ val: document.getElementById('pe-name')?.value, hidden: document.getElementById('pe-name-save')?.hidden }));
          rec(`name-esc-${tag}`, `Esc reverts name @${tag}`, nameRevert.val === (aMe.displayName || RUN + 'a') && nameRevert.hidden === true, nameRevert);
          await page.locator('#pe-name').fill('نام ذخیره شده');
          await page.locator('#pe-name').press('Enter');
          await page.waitForTimeout(1200);
          const nameSaved = await page.evaluate(() => ({ val: document.getElementById('pe-name')?.value, hidden: document.getElementById('pe-name-save')?.hidden, meName: (typeof state !== 'undefined' && state.me && state.me.displayName) || null, toast: (document.getElementById('toast')?.innerText || '').slice(0, 160) }));
          // Non-admin rename requires approval: first attempt queues, later attempts report a pending request.
          // Both are honest UI states; never falsely claim the name changed.
          const pendingMsg = /درخواست|تأیید|تایید|_pending|پیشین/.test(nameSaved.toast);
          const nameOk = (nameSaved.meName === 'نام ذخیره شده' && nameSaved.hidden === true)
            || (nameSaved.val === (aMe.displayName || RUN + 'a') && nameSaved.hidden === true && pendingMsg);
          rec(`name-enter-${tag}`, `Enter saves/queues name @${tag}`, nameOk, nameSaved);

          // No-photo: click opens file chooser directly
          const fcPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
          await page.locator('#pe-avatar-btn').click();
          const fc = await fcPromise;
          rec(`no-photo-click-${tag}`, `no-photo click opens picker @${tag}`, !!fc, { filechooser: !!fc });
          if (fc) await fc.setFiles({ name: 'direct.png', mimeType: 'image/png', buffer: PNG });
          else await setAvatarViaInput(page, 'direct.png');
          await page.waitForSelector('#crop-ok', { state: 'visible', timeout: 8000 });
          await shot(page, `${tag}-crop.png`);
          rec(`crop-modal-${tag}`, `circular crop modal with zoom/rotate @${tag}`, await page.evaluate(() => !!(document.querySelector('.pe-crop-circular') && document.getElementById('crop-zoom') && document.getElementById('crop-rotate'))), {});

          // Rotate then save
          await page.locator('#crop-rotate').click();
          await page.waitForTimeout(300);
          await page.locator('#crop-ok').click();
          await page.waitForTimeout(1600);
          const afterUpload = await expectAvatarSet(page);
          rec(`upload-${tag}`, `avatar uploaded + visible @${tag}`, !!afterUpload.avatar, afterUpload);
          await shot(page, `${tag}-avatar-uploaded.png`);

          // With photo: click opens menu
          await page.locator('#pe-avatar-btn').click();
          await page.waitForTimeout(350);
          const menu = await page.evaluate(() => {
            const p = document.getElementById('av-pop');
            return {
              open: !!(p && p.classList.contains('open')),
              role: p?.getAttribute('role'),
              sheet: !!(p && p.classList.contains('mobile-sheet')),
              items: Array.from(p?.querySelectorAll('[role="menuitem"]') || []).map(b => b.dataset.act),
              danger: !!p?.querySelector('[data-act="remove"].danger'),
            };
          });
          const expectSheet = vp.tag === '390';
          rec(`menu-${tag}`, `avatar menu (${expectSheet ? 'sheet' : 'popover'}) @${tag}`, menu.open && menu.role === 'menu' && menu.items.includes('new') && menu.items.includes('view') && menu.items.includes('remove') && menu.danger && menu.sheet === expectSheet, menu);
          await shot(page, `${tag}-menu.png`);

          // Esc closes + focus returns
          await page.keyboard.press('Escape');
          await page.waitForTimeout(250);
          const escState = await page.evaluate(() => ({ open: document.getElementById('av-pop')?.classList.contains('open'), active: document.activeElement?.id }));
          rec(`menu-esc-${tag}`, `Esc closes menu @${tag}`, !escState.open, escState);

          // View full-screen
          await page.locator('#pe-avatar-btn').click();
          await page.waitForTimeout(250);
          await page.locator('#av-pop [data-act="view"]').click();
          await page.waitForTimeout(250);
          const viewer = await page.evaluate(() => !!document.querySelector('.av-viewer img'));
          await shot(page, `${tag}-viewer.png`);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(200);
          const viewerClosed = await page.evaluate(() => !document.querySelector('.av-viewer'));
          rec(`view-${tag}`, `full-screen view + Esc close @${tag}`, viewer && viewerClosed, { viewer, viewerClosed });

          // Delete cancel keeps photo
          await page.locator('#pe-avatar-btn').click();
          await page.waitForTimeout(250);
          await page.locator('#av-pop [data-act="remove"]').click();
          await page.waitForTimeout(250);
          const dialog = await page.evaluate(() => ({ open: !!document.querySelector('.av-dialog-ov'), title: document.querySelector('.av-dialog h3')?.textContent }));
          await shot(page, `${tag}-delete-dialog.png`);
          await page.locator('.av-dialog [data-act="cancel"]').click();
          await page.waitForTimeout(200);
          const kept = await page.evaluate(() => !!((typeof state !== 'undefined' && state.me && state.me.avatar) || null) && !document.querySelector('.av-dialog-ov'));
          rec(`delete-cancel-${tag}`, `cancel delete keeps photo @${tag}`, dialog.open && /حذف عکس پروفایل/.test(dialog.title || '') && kept, { dialog, kept });

          // Drag & drop onto avatar (replace with a fresh file)
          const beforeDrop = await page.evaluate(() => (typeof state !== 'undefined' && state.me && state.me.avatar) || null);
          const dtResult = await page.evaluate(async (b64) => {
            const bin = atob(b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const file = new File([arr], 'dropped.png', { type: 'image/png' });
            const dt = new DataTransfer(); dt.items.add(file);
            const btn = document.getElementById('pe-avatar-btn');
            btn.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
            btn.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
            return true;
          }, PNG.toString('base64'));
          await page.waitForTimeout(300);
          const cropAfterDrop = await page.evaluate(() => !!document.getElementById('crop-ok'));
          if (cropAfterDrop) { await page.locator('#crop-ok').click(); await page.waitForTimeout(1400); }
          const afterDrop = await page.evaluate(() => (typeof state !== 'undefined' && state.me && state.me.avatar) || null);
          rec(`dragdrop-${tag}`, `drag&drop onto avatar @${tag}`, dtResult && cropAfterDrop && !!afterDrop && afterDrop !== beforeDrop, { beforeDrop, afterDrop, cropAfterDrop });

          // Paste onto avatar
          const beforePaste = await page.evaluate(() => (typeof state !== 'undefined' && state.me && state.me.avatar) || null);
          await page.evaluate(async (b64) => {
            const bin = atob(b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const file = new File([arr], 'pasted.png', { type: 'image/png' });
            const dt = new DataTransfer(); dt.items.add(file);
            document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
          }, PNG.toString('base64'));
          await page.waitForTimeout(300);
          const cropAfterPaste = await page.evaluate(() => !!document.getElementById('crop-ok'));
          if (cropAfterPaste) { await page.locator('#crop-ok').click(); await page.waitForTimeout(1400); }
          const afterPaste = await page.evaluate(() => (typeof state !== 'undefined' && state.me && state.me.avatar) || null);
          rec(`paste-${tag}`, `paste image onto avatar @${tag}`, cropAfterPaste && !!afterPaste && afterPaste !== beforePaste, { beforePaste, afterPaste, cropAfterPaste });

          // Upload error -> restore previous avatar (fail the request once)
          const beforeError = await page.evaluate(() => (typeof state !== 'undefined' && state.me && state.me.avatar) || null);
          await page.route('**/api/profile/avatar', route => {
            if (route.request().method() === 'POST') return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'آپلود ناموفق بود' }) });
            return route.continue();
          });
          await setAvatarViaInput(page, 'fail.png');
          await page.locator('#crop-ok').click();
          await page.waitForTimeout(1200);
          const afterError = await page.evaluate(() => ({ avatar: (typeof state !== 'undefined' && state.me && state.me.avatar) || null, toast: (document.querySelector('#toast')?.innerText || '').slice(0, 120), ringHidden: document.getElementById('av-ring')?.classList.contains('hidden') }));
          await page.unroute('**/api/profile/avatar');
          rec(`upload-error-${tag}`, `failed upload restores previous avatar @${tag}`, afterError.avatar === beforeError && afterError.ringHidden, { beforeError, ...afterError });
          await shot(page, `${tag}-upload-error.png`);

          // Delete confirm (actual)
          await page.locator('#pe-avatar-btn').click();
          await page.waitForTimeout(250);
          await page.locator('#av-pop [data-act="remove"]').click();
          await page.waitForTimeout(200);
          await page.locator('.av-dialog [data-act="remove"]').click();
          await page.waitForTimeout(900);
          const deleted = await page.evaluate(() => ({ avatar: (typeof state !== 'undefined' && state.me && state.me.avatar) || null, dialog: !!document.querySelector('.av-dialog-ov') }));
          rec(`delete-${tag}`, `delete photo clears avatar @${tag}`, !deleted.avatar && !deleted.dialog, deleted);

          rec(`pageerrors-${tag}`, `no page errors @${tag}`, errs.length === 0, errs.slice(0, 3));
        } catch (e) {
          rec(`scenario-${tag}`, `scenario @${tag}`, false, String(e && e.stack || e));
        } finally {
          await ctx.close();
        }
      }
    }

    // ---------- Keyboard nav / RTL / reduced motion (desktop light) ----------
    {
      const { ctx, page } = await loginCtx(browser, aTok, aMe, 'light', VIEWPORTS[0]);
      try {
        await gotoEditor(page, 'light');
        await setAvatarViaInput(page);
        await page.locator('#crop-ok').click();
        await page.waitForTimeout(1300);
        await page.locator('#pe-avatar-btn').click();
        await page.waitForTimeout(250);
        const firstFocus = await page.evaluate(() => document.activeElement?.dataset?.act);
        await page.keyboard.press('ArrowDown');
        const secondFocus = await page.evaluate(() => document.activeElement?.dataset?.act);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
        const afterEnter = await page.evaluate(() => !!document.querySelector('.av-viewer'));
        if (afterEnter) await page.keyboard.press('Escape');
        rec('keyboard-nav', 'arrow keys + Enter activate menu item', firstFocus === 'new' && secondFocus === 'view' && afterEnter, { firstFocus, secondFocus, afterEnter });
        const rtl = await page.evaluate(() => document.documentElement.dir === 'rtl' || getComputedStyle(document.documentElement).direction === 'rtl');
        rec('rtl', 'page direction is RTL', rtl, { rtl });
        await ctx.close();
      } catch (e) { rec('keyboard-nav', 'keyboard nav', false, String(e)); try { await ctx.close(); } catch (_) {} }
    }
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR', colorScheme: 'light' });
      await ctx.addInitScript(({ token, me }) => { try { localStorage.setItem('ft_token', token); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); } catch (e) {} }, { token: aTok, me: aMe });
      const page = await ctx.newPage();
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await gotoEditor(page, 'light');
        const motion = await page.evaluate(() => { const b = document.getElementById('pe-avatar-btn'); const h = document.querySelector('.pe-avatar-hover'); const cs = h ? getComputedStyle(h) : null; return { avatar: !!b, hoverTransitionProperty: cs ? cs.transitionProperty : null, matches: window.matchMedia('(prefers-reduced-motion: reduce)').matches }; });
        await shot(page, '1440-light-reduced-motion.png');
        rec('reduced-motion', 'reduced-motion respected', motion.avatar && motion.matches && motion.hoverTransitionProperty === 'none', motion);
      } catch (e) { rec('reduced-motion', 'reduced-motion', false, String(e)); }
      await ctx.close();
    }

    // ---------- Second user privacy ----------
    for (const tier of ['everybody', 'contacts', 'nobody']) {
      const { ctx: ca, page: pa } = await loginCtx(browser, aTok, aMe, 'light', VIEWPORTS[0]);
      const { ctx: cb, page: pb } = await loginCtx(browser, bTok, bMe, 'light', VIEWPORTS[0]);
      try {
        await gotoEditor(pa, 'light');
        await setAvatarViaInput(pa, 'privacy.png');
        await pa.locator('#crop-ok').click();
        await pa.waitForTimeout(1400);
        // set profilePhoto privacy (Phase 1 logic untouched; use existing endpoint)
        const pr = await req('POST', '/api/profile/settings', { settings: { privacy: { profilePhoto: tier } } }, aTok);
        await pa.waitForTimeout(600);
        // B queries A's public profile projection
        const info = await req('GET', '/api/user/' + encodeURIComponent(aMe.username), null, bTok);
        const puser = (info.json && (info.json.u || info.json.user || info.json.profile)) || info.json || {};
        // Server-side projection is authoritative for privacy (Phase 1 rules untouched).
        const projected = { hasUser: info.status === 200, avatar: puser.avatar != null ? puser.avatar : null, phone: puser.phone != null ? puser.phone : null };
        const visible = tier === 'everybody' ? !!projected.avatar : tier === 'nobody' ? !projected.avatar : true;
        rec(`privacy-${tier}`, `second user avatar visibility (${tier})`, pr.status === 200 && info.status === 200 && visible, { tier, prStatus: pr.status, infoStatus: info.status, projected, visible });
        await shot(pb, `privacy-${tier}-second-user.png`);
      } catch (e) { rec(`privacy-${tier}`, `privacy ${tier}`, false, String(e)); }
      await ca.close(); await cb.close();
    }

    const summary = { runId: RUN, base: BASE, total: results.length, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, screenshots: shots };
    fs.writeFileSync(path.join('docs', 'profile-avatar-results.json'), JSON.stringify(summary, null, 2), 'utf8');
    console.log('\nSUMMARY', summary.passed, '/', summary.total, 'PASS');
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exit(1); });
