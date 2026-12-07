'use strict';
/* Media players verification — Telegram-style music player, video viewer and
   photo viewer. Runs against an already-running server (default :3100) because
   it needs the seeded fixture account. Screenshots land in
   artifacts/screenshots/media. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.VX_BASE || 'http://127.0.0.1:3100';
const USER = process.env.VX_USER || 'glaqrmsq';
const PASS = process.env.VX_PASS || 'Test12345!';
const ROOM = process.env.VX_ROOM || 'dm:gbaqu11y|glaqrmsq';
const OUT = path.join(__dirname, '..', 'artifacts', 'screenshots', 'media');
const TMP = process.env.VX_TMP || 'C:/Users/PC-ali/AppData/Local/Temp/opencode';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const errors = [];
const rec = (name, ok, detail) => {
  if (ok) { pass++; console.log('[PASS]', name, detail ? JSON.stringify(detail) : ''); }
  else { fail++; console.log('[FAIL]', name, detail ? JSON.stringify(detail) : ''); }
};

async function login() {
  const r = await fetch(BASE + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USER, password: PASS })
  });
  const j = await r.json();
  if (!j.token) throw new Error('login failed: ' + JSON.stringify(j));
  return j;
}

function b64(p) { return fs.readFileSync(p).toString('base64'); }

const AUDIO_B64 = b64(path.join(TMP, 'vx-tone.wav'));
const VIDEO_B64 = b64(path.join(TMP, 'vx-clip.webm'));

const VIEWPORTS = [
  { tag: '390x844', w: 390, h: 844, mobile: true },
  { tag: '360x800', w: 360, h: 800, mobile: true },
  { tag: '1360x886', w: 1360, h: 886, mobile: false }
];
const THEMES = [
  { tag: 'night', theme: 'night', pref: 'dark' },
  { tag: 'day', theme: 'day', pref: 'light' },
  { tag: 'amoled', theme: 'amoled', pref: 'dark' }
];

async function inject(page) {
  return page.evaluate(({ ab, vb }) => {
    function toUrl(b, type) {
      const bin = atob(b); const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([u8], { type }));
    }
    window.__vxA = toUrl(ab, 'audio/wav');
    window.__vxV = toUrl(vb, 'video/webm');
    const rid = state.room;
    if (!rid || !state.rooms[rid]) return { ok: false, rid };
    const now = Date.now();
    const names = [['Midnight Drive', 'Aria'], ['Neon Sky', 'Vortex'], ['Slow Motion', 'Aria']];
    const msgs = names.map(([name, artist], i) => ({
      id: 'vxt-a' + i, roomId: rid, from: state.me.username, fromName: artist,
      kind: 'audio', src: window.__vxA, url: window.__vxA, name,
      duration: 12, time: now - 60000 * (3 - i), reactions: {}
    }));
    const c = document.createElement('canvas'); c.width = 720; c.height = 480;
    const g = c.getContext('2d');
    const urls = [];
    for (let i = 0; i < 3; i++) {
      const gr = g.createLinearGradient(0, 0, 720, 480);
      gr.addColorStop(0, ['#1b2a5a', '#4a1d52', '#0d3b36'][i]);
      gr.addColorStop(1, ['#0a1030', '#2a0a30', '#062a24'][i]);
      g.fillStyle = gr; g.fillRect(0, 0, 720, 480);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '900 128px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(i + 1), 360, 240);
      urls.push(c.toDataURL('image/png'));
    }
    const album = {
      id: 'vxt-album', roomId: rid, from: state.me.username, fromName: 'Aria',
      kind: 'album', album: urls, urls, content: 'کپشن آلبوم — سه عکس از سفر',
      time: now - 30000, reactions: {}
    };
    state.rooms[rid].messages.push(...msgs, album);
    renderMessagesBatch(msgs);
    window.__vxAlbum = urls;
    window.__vxTrackNames = names.map((n) => n[0]);
    return { ok: true, rid, count: state.rooms[rid].messages.length };
  }, { ab: AUDIO_B64, vb: VIDEO_B64 });
}

async function box(page, sel) {
  const el = await page.$(sel);
  if (!el) return null;
  return el.boundingBox();
}

async function runCombo(browser, auth, vp, th, deep) {
  const tag = vp.tag + '-' + th.tag;
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    isMobile: vp.mobile, hasTouch: vp.mobile,
    locale: 'fa-IR', colorScheme: th.theme === 'day' ? 'light' : 'dark'
  });
  await ctx.addInitScript((o) => {
    localStorage.setItem('ft_token', o.t);
    localStorage.setItem('ft_me', JSON.stringify(o.me));
    localStorage.setItem('ft_me_ts', String(Date.now()));
    localStorage.setItem('vx_theme', o.theme);
    localStorage.setItem('vx_theme_pref', o.pref);
    try { localStorage.removeItem('vx_skin'); } catch (e) {}
    try { navigator.serviceWorker.register = () => Promise.reject(new Error('sw')); } catch (e) {}
  }, { t: auth.token, me: auth.me, theme: th.theme, pref: th.pref });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(tag + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' console: ' + m.text()); });
  try {
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof openRoom === 'function' && typeof state !== 'undefined' && !!state.me, null, { timeout: 15000 });
    await page.evaluate((r) => openRoom(r), ROOM);
    await page.waitForFunction(() => state.room && state.rooms[state.room] && Array.isArray(state.rooms[state.room].messages), null, { timeout: 15000 });
    await wait(700);
    const injected = await inject(page);
    rec(tag + ' inject media', !!injected.ok, injected);
    if (!injected.ok) return;

    /* ---------- music: play from a chat audio card ---------- */
    await page.evaluate(() => {
      const card = Array.from(document.querySelectorAll('.audio-card'))
        .find((c) => (c.querySelector('.audio-title') || {}).textContent === 'Midnight Drive');
      if (card) card.querySelector('.audio-play').click();
    });
    await wait(700);
    const plate = await page.evaluate(() => {
      const p = document.getElementById('vx-music-plate');
      if (!p) return null;
      const head = document.querySelector('.conv-head');
      const pr = p.getBoundingClientRect();
      const hr = head ? head.getBoundingClientRect() : null;
      const banner = document.getElementById('pwa-banner');
      const br = banner ? banner.getBoundingClientRect() : null;
      return {
        visible: !p.classList.contains('hidden'),
        playing: p.classList.contains('is-playing'),
        title: (p.querySelector('.vxm-title') || {}).textContent,
        top: pr.top, bottom: pr.bottom, width: pr.width,
        headBottom: hr ? hr.bottom : null,
        bannerTop: br ? Math.round(br.top) : null,
        bannerOverlap: !!(br && br.top < pr.bottom && br.bottom > pr.top),
        bg: getComputedStyle(p).backgroundImage,
        border: getComputedStyle(p).borderTopWidth
      };
    });
    rec(tag + ' music plate visible', !!(plate && plate.visible), plate);
    rec(tag + ' music plate is-playing', !!(plate && plate.playing && plate.title === 'Midnight Drive'), plate);
    rec(tag + ' music plate under chat header', !!(plate && plate.headBottom != null && plate.top >= plate.headBottom - 2), plate && { top: plate.top, headBottom: plate.headBottom });
    rec(tag + ' install pill clears the plate', !!(plate && !plate.bannerOverlap), plate && { bannerTop: plate.bannerTop, plateBottom: plate.bottom });
    rec(tag + ' music plate styled', !!(plate && plate.bg !== 'none' && parseFloat(plate.border) >= 1), plate && { bg: plate.bg.slice(0, 60), border: plate.border });
    await page.screenshot({ path: path.join(OUT, tag + '-music-plate.png') });

    /* ---------- music: full overlay ---------- */
    await page.evaluate(() => { const c = document.querySelector('#vx-music-plate .vxm-cover'); if (c) c.click(); });
    await wait(500);
    const full = await page.evaluate(() => {
      const f = document.getElementById('vx-music-full');
      if (!f) return null;
      const r = f.getBoundingClientRect();
      const disc = f.querySelector('.vxm-disc');
      const cover = f.querySelector('.vxm-disc-cover');
      return {
        open: f.classList.contains('is-open') && !f.classList.contains('hidden'),
        lock: document.body.classList.contains('vxm-lock'),
        w: r.width, h: r.height,
        queue: f.querySelectorAll('.vxm-qitem').length,
        title: (f.querySelector('.vxm-full-title') || {}).textContent,
        discAnim: disc ? getComputedStyle(disc).animationName + '/' + getComputedStyle(disc).animationPlayState : '',
        coverSize: cover ? Math.round(cover.getBoundingClientRect().width) : 0,
        bg: getComputedStyle(f).backgroundColor
      };
    });
    rec(tag + ' music overlay open', !!(full && full.open && full.lock), full);
    rec(tag + ' music overlay covers viewport', !!(full && Math.abs(full.w - vp.w) < 2 && Math.abs(full.h - vp.h) < 2), full && { w: full.w, h: full.h });
    rec(tag + ' music queue populated', !!(full && full.queue >= 3), full && { queue: full.queue });
    rec(tag + ' music disc rotating', !!(full && /vxmSpin/.test(full.discAnim) && /running/.test(full.discAnim)), full && { discAnim: full.discAnim, cover: full.coverSize });
    if (deep) {
      await page.evaluate(() => {
        const f = document.getElementById('vx-music-full');
        f.querySelector('[data-vxm="shuffle"]').click();
        f.querySelector('[data-vxm="repeat"]').click();
        const v = f.querySelector('.vxm-volume input');
        v.value = '55'; v.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await wait(250);
      const modes = await page.evaluate(() => {
        const f = document.getElementById('vx-music-full');
        return {
          shuffle: f.querySelector('[data-vxm="shuffle"]').classList.contains('on'),
          repeat: f.querySelector('[data-vxm="repeat"]').classList.contains('on'),
          vol: localStorage.getItem('vx_music_volume')
        };
      });
      rec(tag + ' shuffle/repeat/volume persist', modes.shuffle && modes.repeat && modes.vol === '0.55', modes);
    }
    await page.screenshot({ path: path.join(OUT, tag + '-music-full.png') });
    await page.evaluate(() => { const b = document.querySelector('#vx-music-full [data-vxm="collapse"]'); if (b) b.click(); });
    await wait(400);
    rec(tag + ' music overlay collapses', await page.evaluate(() => !document.getElementById('vx-music-full').classList.contains('is-open')), null);

    /* ---------- video ---------- */
    await page.evaluate(() => {
      openVideoPlayer(window.__vxV, 'clip.webm', { sender: 'Aria', date: 'امروز، ۱۲:۳۰', caption: 'نمای شبانه از شهر — کپشن کامل' });
    });
    await wait(800);
    const vinfo = await page.evaluate(() => {
      const v = document.querySelector('.vxp');
      if (!v) return null;
      const st = v.querySelector('.vxp-stage').getBoundingClientRect();
      const top = v.querySelector('.vxp-top').getBoundingClientRect();
      const bar = v.querySelector('.vxp-controls').getBoundingClientRect();
      const cap = v.querySelector('.vxp-caption');
      const vd = v.querySelector('video');
      return {
        w: st.width, h: st.height, topY: top.top, barBottom: Math.round(bar.bottom),
        caption: cap ? cap.textContent : '', name: (v.querySelector('.vxp-name') || {}).textContent,
        paused: vd.paused, error: vd.error ? vd.error.code : 0,
        acts: v.querySelectorAll('.vxp-bottom .vxp-ib').length,
        actsScroll: (() => { const a = v.querySelector('.vxp-bottom'); return a.scrollWidth > a.clientWidth + 1; })(),
        hasTime: !!v.querySelector('.vxp-time .vxp-cur') && !!v.querySelector('.vxp-time .vxp-dur'),
        hasProg: !!v.querySelector('.vxp-controls .vxp-prog'),
        /* Telegram keeps the media controls LTR even in an RTL interface:
           play/volume/time on the left, rate/PiP/fullscreen on the right. */
        dir: (() => { const b = v.querySelector('.vxp-bottom'); return b ? getComputedStyle(b).direction : ''; })(),
        leftX: (() => { const g = v.querySelector('.vxp-left'); return g ? Math.round(g.getBoundingClientRect().x) : -1; })(),
        rightR: (() => { const g = v.querySelector('.vxp-right'); return g ? Math.round(g.getBoundingClientRect().right) : -1; })(),
        vw: innerWidth,
        progAbove: (() => {
          const p = v.querySelector('.vxp-prog'), b = v.querySelector('.vxp-bottom');
          if (!p || !b) return false;
          return p.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1;
        })(),
        leftHasPlay: !!(v.querySelector('.vxp-left [data-a="pp"]') || v.querySelector('.vxp-left [data-a="pp2"]')),
        leftHasTime: !!(v.querySelector('.vxp-left .vxp-time')),
        rightHasFs: !!v.querySelector('.vxp-right [data-a="fs"]')
      };
    });
    rec(tag + ' video viewer covers viewport', !!(vinfo && Math.abs(vinfo.w - vp.w) < 2 && Math.abs(vinfo.h - vp.h) < 2), vinfo);
    rec(tag + ' video top bar and caption', !!(vinfo && vinfo.topY <= 1 && /کپشن کامل/.test(vinfo.caption)), vinfo && { topY: vinfo.topY, cap: vinfo.caption });
    rec(tag + ' video bar at bottom', !!(vinfo && Math.abs(vinfo.barBottom - vp.h) <= 2), vinfo && { barBottom: vinfo.barBottom, vh: vp.h });
    rec(tag + ' video controls match Telegram (single row, progress + time)', !!(vinfo && vinfo.hasProg && vinfo.hasTime && vinfo.acts >= 4 && !vinfo.actsScroll), vinfo && { acts: vinfo.acts, scroll: vinfo.actsScroll, prog: vinfo.hasProg, time: vinfo.hasTime });
    rec(tag + ' video controls stay LTR (play/time left, rate/PiP/FS right)',
      !!(vinfo && vinfo.dir === 'ltr' && vinfo.leftX >= 0 && vinfo.leftX <= 30 && vinfo.rightR <= vinfo.vw && vinfo.rightR >= vinfo.vw - 30 && vinfo.leftHasPlay && vinfo.leftHasTime && vinfo.rightHasFs),
      vinfo && { dir: vinfo.dir, leftX: vinfo.leftX, rightR: vinfo.rightR, vw: vinfo.vw, play: vinfo.leftHasPlay, time: vinfo.leftHasTime, fs: vinfo.rightHasFs });
    rec(tag + ' video progress line sits above the control row', !!(vinfo && vinfo.progAbove), vinfo && { progAbove: vinfo.progAbove });
    await page.evaluate(() => { const v = document.querySelector('.vxp'); v.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); });
    await wait(150);
    await page.screenshot({ path: path.join(OUT, tag + '-video.png') });
    if (deep) {
      const before = await page.evaluate(() => document.querySelector('.vxp video').paused);
      await page.mouse.click(Math.round(vp.w / 2), Math.round(vp.h / 2));
      await wait(300);
      const after = await page.evaluate(() => document.querySelector('.vxp video').paused);
      rec(tag + ' single tap toggles exactly once', before !== after, { before, after });
      await page.keyboard.press('Space');
      await wait(250);
      const kb = await page.evaluate(() => document.querySelector('.vxp video').paused);
      rec(tag + ' keyboard space toggles once', kb !== after, { after, kb });
      /* auto-hide while playing */
      await page.evaluate(() => { const vd = document.querySelector('.vxp video'); vd.play().catch(() => {}); });
      await page.mouse.move(10, 10);
      await wait(3500);
      rec(tag + ' video controls auto-hide', await page.evaluate(() => { const v = document.querySelector('.vxp'); return v.classList.contains('vxp-idle'); }), null);
      await page.evaluate(() => { document.querySelector('.vxp video').pause(); });
      /* more menu: open, inspect, rotate through it */
      await page.evaluate(() => { document.querySelector('.vxp [data-a="more"]').click(); });
      await wait(220);
      const menuState = await page.evaluate(() => {
        const m = document.querySelector('.vxp .vxp-menu');
        if (!m) return null;
        const r = m.getBoundingClientRect();
        return { hidden: m.hidden, items: m.querySelectorAll('[data-m]').length, x: r.x, y: r.y, w: r.width, h: r.height, inView: r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight };
      });
      rec(tag + ' video more menu opens', !!(menuState && !menuState.hidden && menuState.items >= 6 && menuState.inView), menuState);
      await page.screenshot({ path: path.join(OUT, tag + '-video-menu.png') });
      const rot = await page.evaluate(() => {
        document.querySelector('.vxp [data-m="rot"]').click();
        document.querySelector('.vxp [data-a="more"]').click();
        document.querySelector('.vxp [data-m="rot"]').click();
        return { deg: document.querySelector('.vxp').dataset.deg, tf: document.querySelector('.vxp video').style.transform, menu: document.querySelector('.vxp .vxp-menu').hidden };
      });
      rec(tag + ' rotate via more menu', rot.deg === '180' && /rotate\(180deg\)/.test(rot.tf) && rot.menu, rot);
      await page.evaluate(() => { document.querySelector('.vxp [data-a="more"]').click(); });
      await wait(150);
      await page.keyboard.press('Escape');
      await wait(200);
      rec(tag + ' Escape closes menu before viewer', await page.evaluate(() => { const v = document.querySelector('.vxp'); return !!(v && document.querySelector('.vxp .vxp-menu').hidden); }), null);
      await page.keyboard.press('Escape');
      await wait(250);
      rec(tag + ' video closes on Escape', await page.evaluate(() => !document.querySelector('.vxp')), null);
    } else {
      await page.evaluate(() => { const c = document.querySelector('.vxp [data-a="close"]'); if (c) c.click(); });
      await wait(200);
    }

    /* ---------- photo viewer ---------- */
    await page.evaluate(() => {
      const u = window.__vxAlbum[0];
      openViewer(u, 'image', u);
    });
    await wait(700);
    const lb = await page.evaluate(() => {
      const v = document.querySelector('.lightbox');
      if (!v) return null;
      const header = v.querySelector('.lightbox-header').getBoundingClientRect();
      const bottom = v.querySelector('.lightbox-bottom').getBoundingClientRect();
      const thumbs = v.querySelectorAll('.lightbox-thumb');
      const headActs = [...v.querySelectorAll('.lb-head-actions button')].map((b) => b.dataset.act);
      return {
        sender: (v.querySelector('.lb-sender') || {}).textContent,
        date: (v.querySelector('.lb-date') || {}).textContent,
        caption: (v.querySelector('.lightbox-caption') || {}).textContent,
        capHidden: v.querySelector('.lightbox-caption').hidden,
        thumbs: thumbs.length,
        thumbsHidden: v.querySelector('.lightbox-thumbs').hidden,
        actions: headActs.length,
        actionSet: headActs.sort().join(','),
        bottomActionsGone: !v.querySelector('.lightbox-actions'),
        headerTop: header.top, bottomBottom: Math.round(bottom.bottom),
        imgLoaded: !!v.querySelector('.lightbox-img').complete,
        counter: (v.querySelector('.lb-counter') || {}).textContent,
        inlineDate: (v.querySelector('.lb-date-inline') || {}).textContent,
        zoomPill: !!v.querySelector('.lightbox-zoom')
      };
    });
    rec(tag + ' photo header shows sender/date', !!(lb && lb.sender && lb.date), lb);
    rec(tag + ' photo caption shown', !!(lb && lb.caption && !lb.capHidden), lb && { caption: lb.caption });
    rec(tag + ' album thumbs built', !!(lb && lb.thumbs === 3 && !lb.thumbsHidden), lb && { thumbs: lb.thumbs });
    rec(tag + ' photo header actions match Telegram', !!(lb && lb.actions === 7 && lb.actionSet === 'copy,delete,download,edit,forward,rotate,zoomin'), lb && { actions: lb.actions, set: lb.actionSet });
    rec(tag + ' photo bottom action row removed', !!(lb && lb.bottomActionsGone), lb);
    rec(tag + ' photo meta counter/date present', !!(lb && /[0-9۰-۹]/.test(lb.counter || '') && (lb.inlineDate || '').length > 3), lb && { counter: lb.counter, date: lb.inlineDate });
    rec(tag + ' photo zoom pill present', !!(lb && lb.zoomPill), lb);
    rec(tag + ' photo header/bottom inside viewport', !!(lb && lb.headerTop >= 0 && lb.bottomBottom <= vp.h + 1), lb);
    await page.screenshot({ path: path.join(OUT, tag + '-photo.png') });
    if (deep) {
      const c0 = await page.evaluate(() => document.querySelector('.lb-counter').textContent);
      await page.keyboard.press('ArrowRight');
      await wait(400);
      const c1 = await page.evaluate(() => ({ c: document.querySelector('.lb-counter').textContent, cap: document.querySelector('.lightbox-caption').hidden }));
      rec(tag + ' photo keyboard navigation', c0 !== c1.c, { c0, c1 });
      await page.evaluate(() => { const t = document.querySelector('.lightbox-thumb[data-idx="0"]'); if (t) t.click(); });
      await wait(300);
      await page.keyboard.press('Escape');
      await wait(250);
      rec(tag + ' photo closes on Escape', await page.evaluate(() => !document.querySelector('.lightbox')), null);
    } else {
      await page.evaluate(() => { const c = document.querySelector('.lightbox .lb-close'); if (c) c.click(); });
      await wait(250);
    }
  } catch (e) {
    fail++;
    console.log('[FAIL]', tag, 'exception', e.message);
  } finally {
    await ctx.close();
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const auth = await login();
  rec('fixture login', !!auth.token, { user: auth.me && auth.me.username });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (let vi = 0; vi < VIEWPORTS.length; vi++) {
      for (let ti = 0; ti < THEMES.length; ti++) {
        await runCombo(browser, auth, VIEWPORTS[vi], THEMES[ti], ti === 0);
      }
    }
  } finally {
    await browser.close();
  }
  const unique = Array.from(new Set(errors));
  if (unique.length) console.log('\nPage errors:\n' + unique.slice(0, 20).join('\n'));
  console.log('\n' + (fail ? 'FAILED' : 'OK') + ' — pass ' + pass + ', fail ' + fail + ', page errors ' + unique.length);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
