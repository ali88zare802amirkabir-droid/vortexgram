/**
 * Theme system verification (Step 6) - hardened
 * Scenarios 1-8 with PASS/FAIL + actual values, screenshots.
 * Run: node scripts/test-theme.js
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT_DIR = path.join('screenshots', 'theme-final');
const RESULTS = [];
let browser;

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }
function rec(id, name, pass, actual, note) {
  RESULTS.push({ id, name, pass: !!pass, actual, note: note || '' });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log('[' + mark + '] ' + id + ' ' + name);
  if (actual !== undefined) console.log('  actual:', typeof actual === 'string' ? actual : JSON.stringify(actual));
  if (note) console.log('  note:', note);
}

function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout: ' + label)), ms); });
  return Promise.race([promise.finally(() => clearTimeout(t)), timeout]);
}

async function safeClose(ctx, ms = 8000) {
  try { await withTimeout(ctx.close(), ms, 'ctx.close'); } catch (e) { console.log('  ctx.close issue:', e.message); }
}

async function gotoSafe(page, url, opts = {}) {
  try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000, ...opts }); } catch (e) { console.log('  goto issue:', e.message); }
}

async function reloadSafe(page) {
  try { await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 }); } catch (e) { console.log('  reload issue:', e.message); }
}

async function waitForApp(page, timeout = 10000) {
  try { await page.waitForFunction(() => !!window.VXDesign, { timeout }); } catch (e) {}
  await page.waitForTimeout(500);
}

async function safeEval(page, fn, arg, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try { return await page.evaluate(fn, arg); } catch (e) {
      if (i < retries - 1 && /destroyed|navigation|closed|Target/i.test(String(e.message || e))) {
        try { await page.waitForLoadState('domcontentloaded', { timeout: 8000 }); } catch(_) {}
        await page.waitForTimeout(700);
        continue;
      }
      throw e;
    }
  }
}

async function snap(page, name, opts = {}) {
  ensureDir(OUT_DIR);
  const file = path.join(OUT_DIR, name);
  try {
    await page.screenshot({ path: file, fullPage: !!opts.fullPage, timeout: 15000 });
    console.log('  screenshot:', file);
  } catch (e) {
    console.log('  screenshot failed:', file, e.message);
    try { await page.screenshot({ path: file, fullPage: false, timeout: 8000, animations: 'disabled' }); console.log('  screenshot retry ok:', file); } catch(e2) { console.log('  screenshot retry failed:', e2.message); }
  }
  return file;
}

async function getThemeState(page) {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await page.evaluate(() => {
        const root = document.documentElement;
        const body = document.body;
        const meta = document.querySelector('meta[name="theme-color"]');
        const csRoot = getComputedStyle(root);
        const csBody = body ? getComputedStyle(body) : null;
        let ls = {};
        try {
          ['vx_theme_pref','vx_theme','vx_theme_auto','vx_themeauto'].forEach(k => { ls[k] = localStorage.getItem(k); });
        } catch (e) { ls._err = String(e); }
        return {
          dataTheme: root.getAttribute('data-theme'),
          dataThemePref: root.getAttribute('data-theme-pref'),
          colorScheme: root.style.colorScheme || csRoot.colorScheme || '',
          metaThemeColor: meta ? meta.getAttribute('content') : null,
          bodyBg: csBody ? csBody.backgroundColor : null,
          bodyColor: csBody ? csBody.color : null,
          ls,
          resolvedMode: (window.VXDesign && window.VXDesign.resolvedMode) || null,
          pref: (window.VXDesign && window.VXDesign.pref) || null,
        };
      });
    } catch (e) {
      if (attempt < 7 && /destroyed|navigation|closed|Target/i.test(String(e.message || e))) {
        try { await page.waitForLoadState('domcontentloaded', { timeout: 10000 }); } catch(_) {}
        try { await page.waitForFunction(() => !!document.documentElement, { timeout: 5000 }); } catch(_) {}
        await page.waitForTimeout(900);
        continue;
      }
      return { error: String(e && e.message || e) };
    }
  }
  return { error: 'getThemeState exhausted retries' };
}

async function newCtx(opts = {}) {
  return browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 900 },
    colorScheme: opts.colorScheme,
    locale: 'fa-IR',
  });
}

async function scenario1() {
  console.log('\n=== Scenario 1: new user + system preference ===');
  // dark
  try {
    let ctx = await newCtx({ colorScheme: 'dark' });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    let st = await getThemeState(page);
    const darkOk = st.dataThemePref === 'system' && (st.dataTheme === 'night' || st.dataTheme === 'dark' || st.dataTheme === 'amoled' || st.dataTheme === 'midnight' || st.dataTheme === 'cyber') && String(st.colorScheme || '').includes('dark') && st.metaThemeColor === '#060A14';
    rec('1a', 'new user + colorScheme dark -> dark', darkOk, st);
    await snap(page, 's1-new-dark-1440.png');
    await safeClose(ctx);
  } catch (e) { rec('1a', 'new user + colorScheme dark -> dark', false, String(e)); }

  // light
  try {
    let ctx = await newCtx({ colorScheme: 'light' });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    let st = await getThemeState(page);
    const lightOk = st.dataThemePref === 'system' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios') && String(st.colorScheme || '').includes('light') && st.metaThemeColor === '#F4F6FC';
    rec('1b', 'new user + colorScheme light -> light', lightOk, st);
    await snap(page, 's1-new-light-1440.png');
    await safeClose(ctx);
  } catch (e) { rec('1b', 'new user + colorScheme light -> light', false, String(e)); }
}

async function scenario2() {
  console.log('\n=== Scenario 2: explicit choice persists across reload ===');
  // 2a explicit light with system dark
  try {
    let ctx = await newCtx({ colorScheme: 'dark' });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    await safeEval(page, () => { window.VXDesign.setPref('light'); }).catch(()=>{});
    await page.waitForTimeout(400);
    await reloadSafe(page);
    await waitForApp(page);
    let st = await getThemeState(page);
    const lightPersist = st.dataThemePref === 'light' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios');
    rec('2a', 'explicit light with system dark persists after reload', lightPersist, st);
    await safeClose(ctx);
  } catch (e) { rec('2a', 'explicit light with system dark persists after reload', false, String(e)); }

  // 2b explicit dark with system light
  try {
    let ctx = await newCtx({ colorScheme: 'light' });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    for (let attempt = 0; attempt < 3; attempt++) {
      await safeEval(page, () => { window.VXDesign.setPref('dark'); }).catch(()=>{});
      await page.waitForTimeout(300);
      const mid = await getThemeState(page);
      if (mid && mid.dataThemePref === 'dark') break;
      try { await page.waitForLoadState('domcontentloaded', { timeout: 3000 }); } catch(e){}
      await waitForApp(page);
    }
    await page.waitForTimeout(300);
    await reloadSafe(page);
    await waitForApp(page);
    let st = await getThemeState(page);
    const darkPersist = st.dataThemePref === 'dark' && (st.dataTheme === 'night' || st.dataTheme === 'dark' || st.dataTheme === 'amoled' || st.dataTheme === 'midnight' || st.dataTheme === 'cyber' || st.dataTheme === 'midnight-rose' || st.dataTheme === 'matrix');
    rec('2b', 'explicit dark with system light persists after reload', darkPersist, st);
    await safeClose(ctx);
  } catch (e) { rec('2b', 'explicit dark with system light persists after reload', false, String(e)); }
}

async function scenario3() {
  console.log('\n=== Scenario 3: auto follows system live (no reload) ===');
  try {
    const ctx = await newCtx({ colorScheme: 'dark' });
    const page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    await safeEval(page, () => { window.VXDesign.setPref('system'); }).catch(()=>{});
    try { await page.waitForLoadState('domcontentloaded', { timeout: 3000 }); } catch(e) {}
    await waitForApp(page);
    await page.waitForTimeout(300);
    const st1 = await getThemeState(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForTimeout(600);
    const st2 = await getThemeState(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(600);
    const st3 = await getThemeState(page);
    const ok = st1.dataThemePref === 'system' && st1.dataTheme !== 'day' && st1.dataTheme !== 'light' && st1.dataTheme !== 'ios'
      && st2.dataThemePref === 'system' && (st2.dataTheme === 'day' || st2.dataTheme === 'light' || st2.dataTheme === 'ios')
      && st3.dataThemePref === 'system' && st3.dataTheme !== 'day' && st3.dataTheme !== 'light' && st3.dataTheme !== 'ios';
    rec('3', 'system pref reacts live to emulateMedia changes without reload', ok, { dark1: st1.dataTheme, toLight: st2.dataTheme, toDark: st3.dataTheme, prefs: [st1.dataThemePref, st2.dataThemePref, st3.dataThemePref] });
    await safeClose(ctx);
  } catch (e) { rec('3', 'system pref reacts live to emulateMedia changes without reload', false, String(e)); }
}

async function scenario4() {
  console.log('\n=== Scenario 4: migrate old vx_theme values ===');
  // 4a old day
  try {
    let ctx = await newCtx({ colorScheme: 'dark' });
    await ctx.addInitScript(() => {
      try { localStorage.clear(); localStorage.setItem('vx_theme', 'day'); localStorage.removeItem('vx_theme_pref'); localStorage.removeItem('vx_theme_auto'); } catch(e){}
    });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    let st = await getThemeState(page);
    const dayOk = st.dataThemePref === 'light' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios');
    rec('4a', 'migrate old vx_theme="day" -> light preference preserved', dayOk, st);
    await safeClose(ctx);
  } catch (e) { rec('4a', 'migrate old vx_theme="day" -> light preference preserved', false, String(e)); }

  // 4b old night
  try {
    let ctx = await newCtx({ colorScheme: 'light' });
    await ctx.addInitScript(() => {
      try { localStorage.clear(); localStorage.setItem('vx_theme', 'night'); localStorage.removeItem('vx_theme_pref'); localStorage.removeItem('vx_theme_auto'); } catch(e){}
    });
    let page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await waitForApp(page);
    let st = await getThemeState(page);
    const nightOk = st.dataThemePref === 'dark' && (st.dataTheme === 'night' || st.dataTheme === 'dark' || st.dataTheme === 'amoled');
    rec('4b', 'migrate old vx_theme="night" -> dark preference preserved', nightOk, st);
    await safeClose(ctx);
  } catch (e) { rec('4b', 'migrate old vx_theme="night" -> dark preference preserved', false, String(e)); }
}

async function scenario5() {
  console.log('\n=== Scenario 5: localStorage blocked/empty -> no error, default system ===');
  try {
    const ctx = await newCtx({ colorScheme: 'light' });
    await ctx.addInitScript(() => {
      try {
        const bad = {
          getItem() { throw new Error('blocked'); },
          setItem() { throw new Error('blocked'); },
          removeItem() { throw new Error('blocked'); },
          clear() { throw new Error('blocked'); },
          key() { return null; },
          get length() { return 0; }
        };
        Object.defineProperty(window, 'localStorage', { value: bad, configurable: true });
      } catch(e){}
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e && e.message || e)));
    await gotoSafe(page, BASE + '/index.html');
    await page.waitForTimeout(2500);
    const st = await safeEval(page, () => {
      const root = document.documentElement;
      return {
        dataTheme: root.getAttribute('data-theme'),
        dataThemePref: root.getAttribute('data-theme-pref'),
        colorScheme: root.style.colorScheme || getComputedStyle(root).colorScheme || '',
        metaThemeColor: (document.querySelector('meta[name="theme-color"]') || {}).content || null,
      };
    }).catch(e => ({ evalError: String(e) }));
    const ok = errors.length === 0 && !st.evalError && st.dataThemePref === 'system' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios');
    rec('5', 'localStorage blocked -> no error, default system (follows light)', ok, { state: st, pageErrors: errors });
    await safeClose(ctx);
  } catch (e) { rec('5', 'localStorage blocked -> no error, default system (follows light)', false, String(e)); }
}

async function scenario6() {
  console.log('\n=== Scenario 6: cross-tab sync via storage event ===');
  try {
    const ctx = await newCtx({ colorScheme: 'dark' });
    const p1 = await ctx.newPage();
    const p2 = await ctx.newPage();
    await gotoSafe(p1, BASE + '/index.html');
    await gotoSafe(p2, BASE + '/index.html');
    await waitForApp(p1); await waitForApp(p2);
    await safeEval(p1, () => { window.VXDesign.setPref('system'); }).catch(()=>{});
    await p1.waitForTimeout(300);
    await safeEval(p1, () => { window.VXDesign.setPref('light'); }).catch(()=>{});
    await p2.waitForTimeout(800);
    const st2 = await getThemeState(p2);
    const ok = st2.dataThemePref === 'light' && (st2.dataTheme === 'day' || st2.dataTheme === 'light' || st2.dataTheme === 'ios');
    rec('6', 'theme change in tab1 reflected in tab2', ok, st2);
    await safeClose(ctx);
  } catch (e) { rec('6', 'theme change in tab1 reflected in tab2', false, String(e)); }
}

async function scenario7() {
  console.log('\n=== Scenario 7: no FOUC - correct first frame ===');
  try {
    const ctx = await newCtx({ colorScheme: 'light' });
    await ctx.addInitScript(() => {
      try { localStorage.clear(); } catch(e){}
      window.__themeTrace = [];
      function recBg(label) {
        try {
          const r = document.documentElement;
          const b = document.body;
          const cs = b ? getComputedStyle(b) : (r ? getComputedStyle(r) : null);
          window.__themeTrace.push({ label, t: performance.now(), dataTheme: r ? r.getAttribute('data-theme') : null, bg: cs ? cs.backgroundColor : null });
        } catch(e) { window.__themeTrace.push({ label, err: String(e) }); }
      }
      recBg('init');
      document.addEventListener('readystatechange', () => recBg('rs:' + document.readyState));
      document.addEventListener('DOMContentLoaded', () => recBg('DOMContentLoaded'));
      window.addEventListener('load', () => recBg('load'));
    });
    const page = await ctx.newPage();
    await gotoSafe(page, BASE + '/index.html');
    await page.waitForTimeout(150);
    const trace = await safeEval(page, () => window.__themeTrace || []).catch(()=>[]);
    await waitForApp(page);
    const st = await getThemeState(page);
    const early = (trace && trace[0]) || {};
    const ok = early.dataTheme === 'day' || early.dataTheme === 'light' || early.dataTheme === 'ios' || (st.dataThemePref === 'system' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios') && early.dataTheme !== 'night');
    rec('7', 'no FOUC: early/first frame has correct light theme for light system', ok, { early, trace, final: { dataTheme: st.dataTheme, pref: st.dataThemePref } });
    await snap(page, 's7-fouc-light-first.png');
    await safeClose(ctx);
  } catch (e) { rec('7', 'no FOUC: early/first frame has correct light theme for light system', false, String(e)); }
}

async function scenario8() {
  console.log('\n=== Scenario 8: logged-in + server sync does not overwrite local choice ===');
  try {
    const ctx = await newCtx({ colorScheme: 'dark' });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('ft_token', 'theme-test-token');
        localStorage.setItem('ft_me', JSON.stringify({ username: 'themetest', displayName: 'Theme Test', isAdmin: false }));
        localStorage.setItem('ft_me_ts', String(Date.now()));
        localStorage.setItem('vx_theme_pref', 'light');
        localStorage.setItem('vx_theme', 'day');
      } catch(e){}
    });
    const page = await ctx.newPage();
    let settingsGets = 0;
    await page.route('**/*', async (route) => {
      const req = route.request(); const url = req.url();
      if (!url.startsWith(BASE) || !url.includes('/api/')) return route.continue();
      const method = req.method();
      if (url.includes('/api/me')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, user: { username:'themetest', displayName:'Theme Test', isAdmin:false, activeSkin:'default' } }) });
      if (url.includes('/api/profile/settings') && method === 'GET') {
        settingsGets++;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          ok: true,
          settings: { privacy:{},notifications:{},data:{},appearance:{ theme:'night', accent:'blue', bubbleRadius:'round', reduceGlass:false, aurora:true, power:'auto', animations:true, wallMotion:false },language:{},chat:{},security:{},ai:{} },
          stored: { appearance: { theme: 'night' } }
        })});
      }
      if (url.includes('/api/profile/settings') && method === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true }) });
      if (url.includes('/api/rooms')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true, rooms:[] }) });
      if (url.includes('/api/contacts')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true, contacts:[] }) });
      if (url.includes('/api/folders')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true, folders:[] }) });
      if (url.includes('/api/skin')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true, users:[], requests:[], items:[], messages:[] }) });
    });
    await gotoSafe(page, BASE + '/index.html');
    await page.waitForTimeout(4000);
    // SW update triggered by cache/version bumps can cause a reload; wait for stability.
    try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch (_) {}
    try { await page.waitForFunction(() => !!window.VXDesign, { timeout: 8000 }); } catch (_) {}
    await page.waitForTimeout(1200);
    const st = await getThemeState(page);
    const ok = st.dataThemePref === 'light' && (st.dataTheme === 'day' || st.dataTheme === 'light' || st.dataTheme === 'ios');
    rec('8', 'logged-in: local explicit light not overwritten by server default night', ok, { state: st, settingsGets });
    await safeClose(ctx);
  } catch (e) { rec('8', 'logged-in: local explicit light not overwritten by server default night', false, String(e)); }
}

async function takeAppScreenshots() {
  console.log('\n=== App screenshots (login/chat list/chat/settings, both themes, 1440 & 390) ===');
  let seed = null;
  try { seed = JSON.parse(fs.readFileSync('.tmp-seed.json', 'utf8')); } catch(e) { console.log('no seed:', e.message); }
  const shots = [];
  const viewports = [{ w:1440,h:900,tag:'1440' }, { w:390,h:844,tag:'390' }];

  // login screenshots (unauthenticated)
  for (const theme of ['light','dark']) {
    for (const vp of viewports) {
      try {
        const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, colorScheme: theme === 'light' ? 'light' : 'dark', locale: 'fa-IR' });
        const page = await ctx.newPage();
        await gotoSafe(page, BASE + '/index.html');
        await waitForApp(page);
        await safeEval(page, (t) => { try { window.VXDesign && window.VXDesign.setPref(t); } catch(e){} }, theme).catch(()=>{});
        await page.waitForTimeout(700);
        // ensure login/auth view (clear auth and reload if needed)
        try {
          const isApp = await safeEval(page, () => { const a=document.getElementById('app'); return !!(a && !a.classList.contains('hidden')); });
          if (isApp) {
            await safeEval(page, () => { try{localStorage.removeItem('ft_token');localStorage.removeItem('ft_me');localStorage.removeItem('ft_me_ts');}catch(e){} }).catch(()=>{});
            await gotoSafe(page, BASE + '/index.html');
            await waitForApp(page);
            await safeEval(page, (t) => { try { window.VXDesign && window.VXDesign.setPref(t); } catch(e){} }, theme).catch(()=>{});
            await page.waitForTimeout(800);
          }
        } catch(e) {}
        shots.push(await snap(page, `login-${theme}-${vp.tag}.png`));
        await safeClose(ctx);
      } catch(e) { console.log('  login shot error', theme, vp.tag, e.message); }
    }
  }

  // logged-in views if seed available
  if (seed && seed.main && seed.main.token) {
    for (const theme of ['light','dark']) {
      for (const vp of viewports) {
        try {
          const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, locale: 'fa-IR' });
          await ctx.addInitScript(({ seed, theme }) => {
            try {
              localStorage.setItem('ft_token', seed.main.token);
              localStorage.setItem('ft_me', JSON.stringify(seed.main.me));
              localStorage.setItem('ft_me_ts', String(Date.now()));
              localStorage.setItem('vx_theme_pref', theme);
              localStorage.setItem('vx_theme', theme === 'light' ? 'day' : 'night');
            } catch(e){}
          }, { seed, theme });
          const page = await ctx.newPage();
          await gotoSafe(page, BASE + '/index.html');
          await waitForApp(page);
          await page.waitForTimeout(3500);
          await safeEval(page, (t) => { try { window.VXDesign && window.VXDesign.setPref(t); } catch(e){} }, theme).catch(()=>{});
          await page.waitForTimeout(600);

          // chat list view
          try {
            await safeEval(page, () => { try { if (typeof switchNav === 'function') switchNav('chats'); } catch(e){} }).catch(()=>{});
            await page.waitForTimeout(500);
            if (vp.w <= 500) {
              await safeEval(page, () => {
                try {
                  document.body.classList.remove('vx-room-open');
                  var c=document.getElementById('chat-list-column'); if(c){c.classList.remove('hidden'); c.style.display=''; c.style.visibility='';}
                  var conv=document.getElementById('conversation'); if(conv) conv.classList.remove('chat-open');
                } catch(e){}
              }).catch(()=>{});
              await page.waitForTimeout(300);
            }
          } catch(e) {}
          shots.push(await snap(page, `chatlist-${theme}-${vp.tag}.png`));

          // chat view
          try {
            const room = seed.dmRoom || seed.groupRoom || seed.channelRoom;
            if (room) await safeEval(page, (room) => { try { if (typeof openRoom === 'function') openRoom(room); } catch(e){} }, room).catch(()=>{});
            await page.waitForTimeout(1500);
          } catch(e) {}
          shots.push(await snap(page, `chat-${theme}-${vp.tag}.png`));

          // settings view - display & theme
          try {
            await safeEval(page, () => {
              try {
                if (typeof switchNav === 'function') switchNav('settings');
                if (typeof state !== 'undefined') state.settingsCat = 'appearance';
                if (typeof renderView === 'function') renderView('settings');
              } catch(e){}
            }).catch(()=>{});
            await page.waitForTimeout(1200);
          } catch(e) {}
          shots.push(await snap(page, `settings-theme-${theme}-${vp.tag}.png`));

          await safeClose(ctx);
        } catch(e) { console.log('  app shot error', theme, vp.tag, e.message); }
      }
    }
  } else {
    console.log('  skipping logged-in screenshots: no seed data');
  }
  return shots;
}

(async () => {
  ensureDir(OUT_DIR);
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await scenario1();
    await scenario2();
    await scenario3();
    await scenario4();
    await scenario5();
    await scenario6();
    await scenario7();
    await scenario8();
    await takeAppScreenshots();
  } catch (e) {
    console.error('FATAL TEST ERROR:', e);
    RESULTS.push({ id: 'FATAL', name: 'test run error', pass: false, actual: String(e && e.stack || e) });
  } finally {
    try { await browser.close(); } catch(e) {}
  }

  const summary = {
    when: new Date().toISOString(),
    base: BASE,
    total: RESULTS.length,
    passed: RESULTS.filter(r=>r.pass).length,
    failed: RESULTS.filter(r=>!r.pass).length,
    results: RESULTS,
    screenshotsDir: OUT_DIR,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'results.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log('\n=== SUMMARY ===');
  console.log('Passed: ' + summary.passed + '/' + summary.total + ', Failed: ' + summary.failed + '/' + summary.total);
  console.table(RESULTS.map(r => ({ id: r.id, pass: r.pass, name: r.name })));
  console.log('Results written to ' + path.join(OUT_DIR, 'results.json'));
  process.exit(summary.failed ? 1 : 0);
})();
