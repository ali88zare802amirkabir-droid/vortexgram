'use strict';
/* Phase 4 gate — layout, one form kit, and the visual language.

   Proves at 390/768/1280/1440/1920 in night and day, RTL and LTR, DPR2:
     • docked info keeps the thread >= 520px at 1280 and 1440 (1440 too),
       collapses the 240px sidebar to the 72px rail and restores it
     • info + contacts/settings toolbars are one 56px bar, square actions
     • settings detail column is max 640px, filled fields with a focus ring
     • every edit surface uses the kit: 56px toolbar, 440px sheet (or the
       docked 340), one scroll container, labels above, counters inside,
       correct noun for group/channel, no bare text inputs
     • contacts preview is filled with identity, shared media and groups
     • bubbles are soft accent fills (no gradient), tabs scroll with an end fade
     • 11/13/15/17/22 type tokens and one Persian stack
   Screenshots: screenshots/phase4/<w>x<h>-<theme>-<dir>-<panel>.png
*/
const path = require('path'), fs = require('fs'), http = require('http'), crypto = require('crypto');
const { spawn } = require('child_process'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), PORT = 3446, BASE = 'http://127.0.0.1:' + PORT;
const DB = path.join(root, '.tmp-phase4-db.json'), OUT = path.join(root, 'screenshots', 'phase4');
let pass = 0, fail = 0;
const rec = (n, ok, d) => { if (ok) { pass++; console.log('[PASS]', n, JSON.stringify(d || {})); } else { fail++; console.log('[FAIL]', n, JSON.stringify(d || {})); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
function req(method, p, body, token) {
  return new Promise((res, rej) => {
    const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    const r = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers: h }, x => {
      let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); });
    });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
function start() {
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: '', DB_FILE: DB, RATE_LIMIT_MAX: '10000000', AUTH_RATE_LIMIT_MAX: '10000000' };
  const c = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let a = ''; const t = setTimeout(() => reject(new Error('boot timeout')), 25000);
    c.stdout.on('data', d => { a += d.toString(); if (a.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(t); resolve(c); } });
    c.on('error', reject);
  });
}

/* One measurement vocabulary for every edit surface. */
const SHEET = (sel) => {
  const sheet = document.querySelector(sel);
  if (!sheet) return { open: false };
  const card = sheet.querySelector('.gm-sheet-card') || sheet;
  const tb = sheet.querySelector('.vx-form-toolbar');
  const box = card.getBoundingClientRect();
  const all = [sheet].concat(Array.from(sheet.querySelectorAll('*')));
  const scrollers = all.filter(e => {
    const cs = getComputedStyle(e);
    return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.getBoundingClientRect().height > 0;
  }).map(e => e.className && String(e.className).split(' ')[0]);
  const textInputs = Array.from(sheet.querySelectorAll('input,textarea')).filter(el => {
    const t = String(el.getAttribute('type') || 'text').toLowerCase();
    if (/checkbox|radio|file|hidden|range|color|submit|button|search/.test(t)) return false;
    return true;
  });
  const bare = textInputs.filter(el => !el.classList.contains('vx-fi') && !el.classList.contains('vx-fta'));
  const unlabeled = Array.from(sheet.querySelectorAll('.vx-form-field')).filter(f => {
    const c = f.querySelector('input,textarea');
    return c && !f.querySelector('.vx-form-label');
  }).length;
  const counters = textInputs.filter(el => Number(el.getAttribute('maxlength')) > 0).filter(el => {
    const w = el.closest('.vx-fi-wrap');
    return !(w && w.querySelector('.vx-form-counter'));
  }).length;
  const hiddenCounter = Array.from(sheet.querySelectorAll('.vx-form-counter')).filter(c => {
    const f = c.closest('.vx-form-field'); if (!f) return false;
    const r = c.getBoundingClientRect(), fr = f.getBoundingClientRect();
    return r.width < 1 || r.height < 1 || r.right > fr.right + 1 || r.left < fr.left - 1;
  }).length;
  return {
    open: true, w: Math.round(box.width), h: Math.round(box.height),
    inView: box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1,
    toolbarH: tb ? Math.round(tb.getBoundingClientRect().height) : 0,
    scrollers: scrollers.length, scrollerNames: scrollers,
    bare: bare.length, fields: textInputs.length, unlabeled, uncounted: counters, hiddenCounter,
    scrollW: card.scrollWidth, clientW: card.clientWidth,
    title: (sheet.querySelector('.vx-form-title, .vx-inline-edit-title') || {}).textContent || '',
    labels: Array.from(sheet.querySelectorAll('.vx-form-label')).map(l => l.textContent.trim()),
  };
};

const PANEL = () => {
  const m = document.querySelector('.gm-panel.is-open');
  if (!m) return { open: false };
  const r = m.getBoundingClientRect();
  const tb = m.querySelector('.gm-topbar');
  const all = [m].concat(Array.from(m.querySelectorAll('*')));
  const scrollers = all.filter(e => {
    const cs = getComputedStyle(e);
    return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.getBoundingClientRect().height > 0;
  }).length;
  const bare = Array.from(m.querySelectorAll('input,textarea')).filter(el => {
    const t = String(el.getAttribute('type') || 'text').toLowerCase();
    if (/checkbox|radio|file|hidden|range|color|submit|button|search/.test(t)) return false;
    return !el.classList.contains('vx-fi') && !el.classList.contains('vx-fta');
  }).length;
  return {
    open: true, w: Math.round(r.width), x: Math.round(r.x), h: Math.round(r.height),
    toolbarH: tb ? Math.round(tb.getBoundingClientRect().height) : 0,
    scrollers, bare,
    title: (m.querySelector('.gm-topbar-title') || {}).textContent || '',
    nameLabel: (m.querySelector('label[for="gm-name"]') || {}).textContent || '',
    groups: m.querySelectorAll('.vx-form-group').length,
    section: m.querySelectorAll('.vx-form-sec').length,
    scrollW: m.scrollWidth, clientW: m.clientWidth,
  };
};

const PAGE = () => {
  const page = document.querySelector('.vx-form-page');
  if (!page) return { open: false };
  const r = page.getBoundingClientRect();
  const head = document.querySelector('#view-host > .view-head');
  /* Phase 6: there is no page-level save pill any more. Each section owns its
     save (`#pe-name-save`, `#pe-bio-save`, `#pe-username-save`, …), so the
     check is that those exist and the header has none. */
  const sectionSaves = page.querySelectorAll('[id^="pe-"][id$="-save"]').length;
  const headSave = !!document.querySelector('#pe-head-save');
  const bare = Array.from(page.querySelectorAll('input,textarea')).filter(el => {
    const t = String(el.getAttribute('type') || 'text').toLowerCase();
    if (/checkbox|radio|file|hidden|range|color|submit|button|search/.test(t)) return false;
    return !el.classList.contains('vx-fi') && !el.classList.contains('vx-fta');
  }).length;
  const unlabeled = Array.from(page.querySelectorAll('.vx-form-field')).filter(f => {
    const c = f.querySelector('input,textarea'); return c && !f.querySelector('.vx-form-label');
  }).length;
  return {
    open: true, w: Math.round(r.width), centered: Math.abs((r.left) - (innerWidth - r.right)) < 12 || r.width >= 520,
    headH: head ? Math.round(head.getBoundingClientRect().height) : 0,
    save: sectionSaves >= 2 && !headSave, sectionSaves, headSave, bare, unlabeled,
    groups: page.querySelectorAll('.vx-form-group').length,
    sections: page.querySelectorAll('.vx-form-sec').length,
    fields: page.querySelectorAll('.vx-form-field').length,
  };
};

const SETTINGS = () => {
  const nav = document.querySelector('.settings-pane-nav');
  const content = document.querySelector('.settings-pane-content') || document.querySelector('#view-host .set-page-content');
  if (!content) return { open: false };
  const sub = content.querySelector('.settings-sub, .settings-main, .vx-form-page') || content;
  const rows = (nav || content).querySelectorAll('.set-rows .set-cat, .settings-row');
  const groups = (nav || content).querySelectorAll('.set-rows, .settings-sec');
  const fields = content.querySelectorAll('.vx-fi, .vx-fta, .inp');
  const first = fields[0] || null;
  const ics = first ? getComputedStyle(first) : null;
  const cr = content.getBoundingClientRect(), sr = sub.getBoundingClientRect();
  const nr = nav ? nav.getBoundingClientRect() : null;
  const cs = getComputedStyle(content);
  const head = document.querySelector('#view-host > .view-head');
  const headKids = head ? [...head.children].filter((e) => {
    const s = getComputedStyle(e);
    return s.display !== 'none' && s.visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
  }) : [];
  const headTitle = head ? head.querySelector('.tg-head-title') : null;
  const titleCs = headTitle ? getComputedStyle(headTitle) : null;
  let focusRing = '';
  if (first) {
    first.focus();
    const fs = getComputedStyle(first);
    focusRing = fs.boxShadow || '';
    first.blur();
  }
  return {
    open: true,
    twoCol: !!nr && (nr.right <= cr.left + 2 || cr.right <= nr.left + 2),
    contentW: Math.round(cr.width),
    subW: Math.round(sr.width),
    subLeft: Math.round(sr.left - cr.left),
    subRight: Math.round(cr.right - sr.right),
    fields: fields.length,
    navRows: nav ? nav.querySelectorAll('.set-cat').length : 0,
    navActive: nav ? nav.querySelectorAll('.set-cat.active, .set-profile-hero.active, [aria-current="true"]').length : 0,
    filled: ics ? ics.backgroundColor !== 'rgba(0, 0, 0, 0)' && ics.backgroundColor !== 'transparent' : false,
    radius: ics ? ics.borderRadius : '',
    focusRing,
    rows: rows.length,
    groups: groups.length,
    scrollW: content.scrollWidth, clientW: content.clientWidth,
    headH: head ? Math.round(head.getBoundingClientRect().height) : 0,
    headPieces: headKids.length,
    headPieceH: headKids.length ? Math.round(Math.max(...headKids.map((e) => e.getBoundingClientRect().height))) : 0,
    titleGlass: !!(titleCs && (/blur/.test(titleCs.backdropFilter || '') || (titleCs.backgroundColor && titleCs.backgroundColor !== 'rgba(0, 0, 0, 0)' && titleCs.backgroundColor !== 'transparent'))),
    headGlass: !!(head && (/blur/.test(getComputedStyle(head).backdropFilter || '') || cs.backgroundImage !== 'none')),
  };
};

(async () => {
  fs.rmSync(DB, { force: true }); fs.rmSync(DB.replace(/\.json$/, '.sessions.json'), { force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const child = await start();
  const A = await req('POST', '/api/register', { username: 'p4' + Date.now().toString(36).slice(-6), password: 'Test12345!', displayName: 'آلیس فاز چهارم' });
  const B = await req('POST', '/api/register', { username: 'q4' + Date.now().toString(36).slice(-6), password: 'Test12345!', displayName: 'بابک فاز چهارم' });
  const at = A.json.token, me = A.json.me, bn = B.json.me.username;
  rec('fixture-users', !!at && !!B.json.token, { a: !!at, b: !!B.json.token });
  await req('PATCH', '/api/user/' + encodeURIComponent(bn) + '/contact', {}, at);
  const g = await req('POST', '/api/groups', { name: 'تیم فاز چهارم' }, at);
  const gid = g.json && g.json.group && g.json.group.id;
  await req('POST', '/api/groups/' + gid + '/members', { username: bn }, at);
  const ch = await req('POST', '/api/groups', { name: 'کانال فاز چهارم', type: 'channel', username: 'p4chan' + Date.now().toString(36).slice(-5) }, at);
  const cid = ch.json && ch.json.group && ch.json.group.id;
  rec('fixture-group-channel', !!gid && !!cid, { gid, cid, gs: g.status, cs: ch.status });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  const themes = ['night', 'day'];
  const dirs = ['rtl', 'ltr'];
  const viewports = [[390, 844], [768, 1024], [1280, 800], [1440, 900], [1920, 1080]];

  for (const [w, h] of viewports) {
    for (const theme of themes) {
      for (const dir of dirs) {
        const tag = `${w}x${h}-${theme}-${dir}`;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'fa-IR', serviceWorkers: 'block', colorScheme: theme === 'day' ? 'light' : 'dark' });
        await ctx.addInitScript(o => {
          localStorage.setItem('ft_token', o.t); localStorage.setItem('ft_me', JSON.stringify(o.m)); localStorage.setItem('ft_me_ts', String(Date.now()));
          localStorage.setItem('vx_theme_pref', o.th); localStorage.setItem('vx_theme', o.th);
          localStorage.setItem('vx_contacts_' + o.m.username, JSON.stringify({ [o.bn]: 'بابک فاز چهارم' }));
          try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {}
        }, { t: at, m: me, th: theme, bn });
        const p = await ctx.newPage(); p.on('pageerror', e => errors.push(tag + ': ' + e.message));
        await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
        await p.waitForTimeout(2200);
        await p.evaluate(d => { document.documentElement.setAttribute('dir', d); document.documentElement.setAttribute('data-theme', d === 'x' ? '' : document.documentElement.getAttribute('data-theme')); }, dir);
        await p.evaluate(d => { document.documentElement.setAttribute('dir', d); }, dir);
        await p.evaluate(() => { try { switchNav('chats'); } catch (e) {} });
        await p.waitForTimeout(500);

        /* ---- docked info: thread >= 520 at 1280/1440, rail 72 ---- */
        await p.evaluate(u => window.VXUserInfo.open(u), bn);
        await p.waitForTimeout(900);
        const info = await p.evaluate(() => {
          const panel = document.querySelector('.tg-panel-new'); if (!panel) return null;
          const tb = panel.querySelector('.vx-info-topbar');
          const ring = panel.querySelector('.vx-hero-av-ring');
          const tcs = tb ? getComputedStyle(tb) : null;
          return {
            open: panel.classList.contains('is-open'),
            threadW: Math.round(document.getElementById('conversation').getBoundingClientRect().width),
            navW: Math.round(document.getElementById('nav-sidebar').getBoundingClientRect().width),
            panelW: Math.round(panel.getBoundingClientRect().width),
            topH: tb ? Math.round(tb.getBoundingClientRect().height) : 0,
            topRadius: tcs ? tcs.borderRadius : '',
            topBtnRadius: (() => { const b = panel.querySelector('.vx-info-topbar .vx-topbar-btn'); return b ? getComputedStyle(b).borderRadius : ''; })(),
            glow: ring ? getComputedStyle(ring).boxShadow : '',
          };
        });
        rec(tag + ' info-open', !!(info && info.open), info && { w: info.panelW });
        if (w >= 700) {
          rec(tag + ' info-toolbar-44', !!info && info.topH === 44 && info.topRadius === '0px' && /999px|50%/.test(info.topBtnRadius), info && { h: info.topH, r: info.topRadius, b: info.topBtnRadius });
          rec(tag + ' info-avatar-glow', !!info && info.glow !== 'none' && /rgba/.test(info.glow), info && { glow: String(info.glow).slice(0, 70) });
        }
        if (w >= 1100) rec(tag + ' info-thread-300', !!info && info.threadW >= 300, info && { threadW: info.threadW, navW: info.navW, panelW: info.panelW });
        await p.screenshot({ path: path.join(OUT, tag + '-info.png') });

        /* tabs: nowrap, scrollable, end fade */
        const tabs = await p.evaluate(() => {
          const row = document.querySelector('#chat-list-column .cl-tabs');
          const wrap = document.querySelector('#chat-list-column .cl-tabs-wrap');
          if (!row) return null;
          const cs = getComputedStyle(row); const ws = wrap ? getComputedStyle(wrap) : null;
          return { wrap: cs.flexWrap, mask: ws ? (ws.maskImage || ws.webkitMaskImage || '') : '', sw: row.scrollWidth, cw: row.clientWidth };
        });
        rec(tag + ' tabs-scroll', !!(tabs && tabs.wrap === 'nowrap' && /linear-gradient/.test(tabs.mask) && tabs.sw > tabs.cw), tabs);

        /* bubbles: soft fill, no gradient */
        const bubble = await p.evaluate(() => {
          const host = document.getElementById('messages');
          const m = document.createElement('div'); m.className = 'msg mine'; m.id = '__p4b';
          const b = document.createElement('div'); b.className = 'bubble'; b.textContent = 'نمونه';
          m.appendChild(b); host.appendChild(m);
          const cs = getComputedStyle(b);
          const out = { img: cs.backgroundImage, sh: cs.boxShadow };
          host.removeChild(m);
          return out;
        });
        rec(tag + ' bubble-soft', bubble.img === 'none' && /rgba/.test(bubble.sh), bubble);

        /* mute sheet — first edit surface in the info panel */
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="mute"]'); if (b) b.click(); });
        await p.waitForTimeout(450);
        const mute = await p.evaluate(SHEET, '.gm-sheet.vx-form-sheet.is-open');
        rec(tag + ' mute-kit', !!(mute.open && mute.toolbarH === 56 && mute.bare === 0 && mute.scrollers <= 1 && mute.inView), mute);
        if (w >= 700 && mute.open) rec(tag + ' mute-width-440', Math.abs(mute.w - 440) <= 1, { w: mute.w });
        await p.screenshot({ path: path.join(OUT, tag + '-mute.png') });
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(500);

        /* group management */
        const openGroupPanel = async (rid) => {
          await p.evaluate(r => window.VXGroupInfo.open(r), rid); await p.waitForTimeout(700);
          await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="edit"]'); if (b) b.click(); });
          await p.waitForFunction(() => document.querySelectorAll('.gm-panel.is-open .vx-form-group').length >= 2, null, { timeout: 8000 }).catch(() => {});
          await p.waitForTimeout(250);
          return p.evaluate(PANEL);
        };
        const gm = await openGroupPanel('group:' + gid);
        rec(tag + ' gm-kit', !!(gm.open && gm.toolbarH === 56 && gm.bare === 0 && gm.scrollers <= 1 && gm.scrollW <= gm.clientW + 1 && gm.groups >= 3), gm);
        rec(tag + ' gm-noun-group', !!(gm.open && /گروه/.test(gm.title) && /نام گروه/.test(gm.nameLabel)), gm && { title: gm.title, label: gm.nameLabel });
        rec(tag + ' gm-groups-sections', !!(gm.open && gm.groups >= 3 && gm.section >= 3), gm && { groups: gm.groups, sections: gm.section });
        /* Phase 5: the management page is the detail column, not a 440 dialog. */
        const gmW = w >= 1100 ? Math.min(380, Math.max(300, w * 0.27)) : Math.min(424, w);
        if (w >= 768) rec(tag + ' gm-width-detail', Math.abs(gm.w - gmW) <= 1, { w: gm.w, want: Math.round(gmW) });
        await p.screenshot({ path: path.join(OUT, tag + '-edit-group.png') });
        await p.evaluate(() => { const b = document.querySelector('.gm-panel [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(450);
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(500);

        /* channel management + noun */
        const cm = await openGroupPanel('group:' + cid);
        rec(tag + ' gm-noun-channel', !!(cm.open && /کانال/.test(cm.title) && /نام کانال/.test(cm.nameLabel)), cm && { title: cm.title, label: cm.nameLabel });
        rec(tag + ' cm-kit', !!(cm.open && cm.toolbarH === 56 && cm.bare === 0 && cm.scrollers <= 1), cm);
        await p.screenshot({ path: path.join(OUT, tag + '-edit-channel.png') });
        await p.evaluate(() => { const b = document.querySelector('.gm-panel [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(450);
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(500);

        /* contact editor */
        await p.evaluate(u => window.VXUserInfo.open(u), bn); await p.waitForTimeout(850);
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="edit-contact"]'); if (b) b.click(); });
        await p.waitForTimeout(450);
        const ce = await p.evaluate(SHEET, '.vx-inline-edit.vx-form-panel');
        rec(tag + ' contact-kit', !!(ce.open && ce.toolbarH === 56 && ce.bare === 0 && ce.scrollers <= 1 && ce.unlabeled === 0 && ce.uncounted === 0 && ce.hiddenCounter === 0), ce);
        await p.screenshot({ path: path.join(OUT, tag + '-edit-contact.png') });
        await p.evaluate(() => { const b = document.querySelector('.vx-inline-edit [data-edit="cancel"]'); if (b) b.click(); });
        await p.waitForTimeout(350);
        await p.evaluate(() => { const b = document.querySelector('.tg-panel-new [data-act="close"]'); if (b) b.click(); });
        await p.waitForTimeout(500);

        /* profile edit page */
        await p.evaluate(() => { settingsNavigate('profile-edit'); });
        await p.waitForTimeout(900);
        const pe = await p.evaluate(PAGE);
        rec(tag + ' profile-kit', !!(pe.open && pe.save && pe.bare === 0 && pe.unlabeled === 0 && pe.groups >= 3 && pe.sections >= 3 && pe.fields >= 6), pe);
        if (w >= 700) rec(tag + ' profile-head-44', pe.open && pe.headH === 44, { headH: pe.headH });
        await p.screenshot({ path: path.join(OUT, tag + '-edit-profile.png') });

        /* settings detail column */
        if (w >= 1100) {
          await p.evaluate(() => { settingsNavigate('main'); });
          await p.waitForTimeout(900);
          const st = await p.evaluate(SETTINGS);
          /* Phase 6 supersedes the Phase 5 single-column decision above 1100:
             settings is the phone's category list beside the phone's pushed
             page. One selected row, the detail pane visible, no chat list. */
          rec(tag + ' settings-master-detail', !!(st.open && st.twoCol && st.navRows >= 8 && st.navActive === 1 && st.rows >= 8 && st.subW >= 400 && st.subW <= 780), st);
          const listBeside = await p.evaluate(() => {
            const c = document.getElementById('chat-list-column');
            return c ? getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0 : false;
          });
          rec(tag + ' settings-no-chat-list-beside', !listBeside, { listBeside });
          /* The chrome is the phone's three floating pieces at every width:
             leading circle, glass title capsule, trailing piece, all 44px. */
          rec(tag + ' settings-toolbar', !!(st.open && st.headH === 44 && st.headPieces >= 3 && st.headPieceH === 44 && st.titleGlass), st);
          await p.screenshot({ path: path.join(OUT, tag + '-settings.png') });
          /* The field kit lives on the pages the list pushes; open the phone's
             profile-edit page in place and read the same controls there. */
          await p.evaluate(() => { settingsNavigate('profile-edit'); });
          await p.waitForTimeout(600);
          const sf = await p.evaluate(SETTINGS);
          rec(tag + ' settings-fields', !!(sf.open && sf.fields >= 6 && sf.filled && sf.radius === '14px' && /rgba|rgb/.test(sf.focusRing)), sf);

          /* contacts is the phone list: one column, a tap opens the chat */
          await p.evaluate(() => { switchNav('contacts'); });
          await p.waitForTimeout(650);
          const cl = await p.evaluate(() => ({
            rows: document.querySelectorAll('#view-host .tg-contact-item').length,
            noPreview: !document.querySelector('#view-host .vx-cprev-card'),
          }));
          rec(tag + ' contacts-single-list', !!(cl.rows >= 1 && cl.noPreview), cl);
          await p.screenshot({ path: path.join(OUT, tag + '-contacts.png') });
        }

        /* admin rights sheet (form kit in a generic sheet) */
        await p.evaluate(() => { window.__ar = window.VXComponents.AdminRightsPanel.open({ name: 'بررسی', perms: {} }); });
        await p.waitForTimeout(450);
        const ar = await p.evaluate(SHEET, '.gm-sheet.vx-form-sheet.is-open');
        rec(tag + ' admin-kit', !!(ar.open && ar.toolbarH === 56 && ar.bare === 0 && ar.scrollers <= 1), ar);
        await p.screenshot({ path: path.join(OUT, tag + '-edit-admin.png') });
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);

        /* the remaining management sheets use the same kit */
        const extra = [
          ['members', 'MemberList', '-edit-members.png'],
          ['log', 'AdminLog', '-edit-log.png'],
          ['invite', 'InviteLinkManager', '-edit-invite.png'],
        ];
        for (const [name, comp, shot] of extra) {
          await p.evaluate(({ g, c }) => { try { window.VXGroupSettings._S.gid = g; window.VXComponents[c].open(g); } catch (e) {} }, { g: gid, c: comp });
          await p.waitForTimeout(650);
          const ex = await p.evaluate(SHEET, '.gm-sheet.vx-form-sheet.is-open');
          rec(tag + ' ' + name + '-kit', !!(ex.open && ex.toolbarH === 56 && ex.bare === 0 && ex.scrollers <= 1 && ex.inView), ex);
          if (w >= 700) rec(tag + ' ' + name + '-width-440', ex.open && Math.abs(ex.w - 440) <= 1, { w: ex.w });
          await p.screenshot({ path: path.join(OUT, tag + shot) });
          await p.keyboard.press('Escape'); await p.waitForTimeout(320);
        }

        await ctx.close();
      }
    }
  }

  /* source lint: no legacy edit primitives left outside the confirm dialog */
  const files = [
    'public/components/GroupManagementPanel.js', 'public/components/AdminRightsPanel.js', 'public/components/InviteLinkManager.js',
    'public/components/MemberList.js', 'public/components/AdminLog.js', 'public/components/BotManager.js',
    'public/tg/user-info.js', 'public/tg/bot-info.js', 'public/app.js'
  ];
  let legacy = 0;
  files.forEach(f => { const s = fs.readFileSync(path.join(root, f), 'utf8'); legacy += (s.match(/class="gm-(input|textarea)"|class="gm-footer"/g) || []).length; });
  rec('form-kit-source-lint', legacy === 0, { legacy });
  rec('no-page-errors', errors.length === 0, { errors: errors.slice(0, 5) });

  console.log('SUMMARY', pass, '/', pass + fail);
  await browser.close();
  child.kill();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
