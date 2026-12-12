/**
 * Floating-glass chrome parity check.
 *
 * Every expectation below is the value documented in docs/parity/*.spec.md and
 * traced to Telegram-iOS source; the script measures the live page at 390x844
 * @2x and reports the delta so the report can carry a real "zero diff" proof
 * instead of a claim.
 *
 *   node scripts/verify-glass-chrome.js            # night theme, thread + list
 *   node scripts/verify-glass-chrome.js --json out.json
 */
const { chromium } = require('D:/Projects/Vortex/messenger/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3100';
const TOKENS = 'C:/Users/PC-ali/AppData/Local/Temp/opencode/seed-tokens.json';
const GLA = 'glaqrmsq';
const RID = 'dm:' + [GLA, 'sara_test'].sort().join('|');
const TOL = 0.5;

const rows = [];
function check(name, expected, actual, tol) {
  const t = tol === undefined ? TOL : tol;
  let ok;
  if (typeof expected === 'number' && typeof actual === 'number') ok = Math.abs(expected - actual) <= t;
  else if (Array.isArray(expected)) ok = expected.every((v, i) => typeof v === 'number' && Math.abs(v - actual[i]) <= t);
  else ok = String(expected) === String(actual);
  rows.push({ name, expected, actual, tol: t, ok });
  return ok;
}

/* WCAG contrast, compositing any alpha onto white (the day page). */
function contrastRatio(fg, bg) {
  const parse = (s) => {
    const m = String(s).match(/[\d.]+/g);
    if (!m) return [0, 0, 0, 1];
    const n = m.map(Number);
    return [n[0] || 0, n[1] || 0, n[2] || 0, n[3] == null ? 1 : n[3]];
  };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const lum = (c) => {
    const a = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const bgc = over(parse(bg), [255, 255, 255]);
  const fgc = over(parse(fg), bgc);
  const l1 = lum(fgc), l2 = lum(bgc);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

(async () => {
  const tokens = JSON.parse(fs.readFileSync(TOKENS, 'utf8'));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'fa-IR',
  });
  await ctx.addCookies([{ name: 'ft_sess', value: tokens[GLA], url: BASE }]);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));

  await page.goto(BASE + '/app');
  await page.evaluate((tk) => {
    localStorage.setItem('ft_token', tk);
    localStorage.setItem('ft_me_ts', String(Date.now()));
    localStorage.setItem('vx_theme', 'night');
    localStorage.setItem('vx_theme_pref', 'night');
    localStorage.setItem('vx_pwa_dismissed', '1');
  }, tokens[GLA]);
  await page.goto(BASE + '/app');
  await page.waitForTimeout(4000);
  await page.waitForFunction(() => typeof switchNav === 'function', null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => {
    document.querySelectorAll('.pwa-banner').forEach((e) => e.remove());
    document.documentElement.setAttribute('data-theme', 'night');
  });

  /* ---------- chat list chrome ---------- */
  await page.evaluate(() => switchNav('chats'));
  await page.waitForTimeout(900);
  const listTop = await page.evaluate(() => {
    const col = document.getElementById('chat-list-column');
    const pre = getComputedStyle(col, '::before');
    const items = document.getElementById('cl-items');
    return {
      topH: document.querySelector('.cl-top').getBoundingClientRect().height,
      chromeH: parseFloat(getComputedStyle(col).getPropertyValue('--cl-chrome-h')),
      preAlpha: Number((pre.backgroundColor.match(/[\d.]+\)$/) || ['0)'])[0].replace(')', '')),
      preBlur: pre.backdropFilter,
      headAlpha: Number((getComputedStyle(document.querySelector('.cl-head')).backgroundColor.match(/[\d.]+\)$/) || ['0)'])[0].replace(')', '')),
      itemsTop: items.getBoundingClientRect().top,
      itemsPadTop: parseFloat(getComputedStyle(items).paddingTop),
    };
  });
  await page.evaluate(() => { document.getElementById('cl-items').scrollTop = 220; });
  await page.waitForTimeout(450);
  const listScrolled = await page.evaluate(() => {
    const col = document.getElementById('chat-list-column');
    const pre = getComputedStyle(col, '::before');
    return {
      cls: col.className,
      preAlpha: Number((pre.backgroundColor.match(/[\d.]+\)$/) || ['0)'])[0].replace(')', '')),
      preBlur: pre.backdropFilter,
    };
  });
  /* The list must clear the whole floating stack (header + search + chips)
     plus the same 8px inter-piece gap the header itself uses, so the first row
     never touches the chips capsule. */
  check('list chrome height', listTop.topH + 8, listTop.chromeH);
  check('list chrome transparent at top', 0, listTop.preAlpha);
  check('list head has no own sheet', 0, listTop.headAlpha);
  check('list rows start under the chrome', 0, listTop.itemsTop);
  check('list first row clears the chrome', listTop.chromeH, listTop.itemsPadTop);
  check('list chrome gets the scroll state', 'is-scrolled', listScrolled.cls);
  check('list chrome opaque after scroll (alpha)', 0.82, listScrolled.preAlpha, 0.02);
  check('list chrome blurs after scroll', true, /blur\((?!0px)/.test(listScrolled.preBlur));

  /* ---------- tab bar ---------- */
  const pill = await page.evaluate(() => {
    const e = document.querySelector('.vx-pill');
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return { h: r.height, radius: parseFloat(cs.borderTopLeftRadius), blur: cs.backdropFilter, alpha: Number((cs.backgroundColor.match(/[\d.]+\)$/) || ['1)'])[0].replace(')', '')) };
  });
  check('tab bar height', 62, pill.h);
  check('tab bar capsule radius', true, pill.radius >= 31);
  check('tab bar glass blur', true, /blur\(/.test(pill.blur));
  check('tab bar translucent (alpha)', true, pill.alpha > 0 && pill.alpha < 0.9);

  /* ---------- thread ---------- */
  await page.evaluate((r) => openRoom(r), RID);
  await page.waitForTimeout(2200);
  await page.evaluate(() => {
    const all = (state.rooms[state.room] || {}).messages || [];
    const img = all.filter((m) => (m.kind === 'image' || m.kind === 'gif' || m.kind === 'video') && (m.url || m.src)).slice(-1)[0];
    const txt = all.filter((m) => m.kind === 'text').slice(-1)[0];
    state.pinned[state.room] = [img && img.id, txt && txt.id].filter(Boolean);
    _pinIdx = 0;
    renderPinBar();
  });
  await page.waitForTimeout(500);

  const m = await page.evaluate(() => {
    const g = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return {
        x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom,
        radius: parseFloat(cs.borderTopLeftRadius),
        blur: cs.backdropFilter,
        alpha: Number((cs.backgroundColor.match(/[\d.]+\)$/) || ['1)'])[0].replace(')', '')),
        opacity: Number(cs.opacity),
        display: cs.display,
        color: cs.color,
        whiteSpace: cs.whiteSpace,
        textOverflow: cs.textOverflow,
        paddingTop: cs.paddingTop,
        paddingBottom: cs.paddingBottom,
        pos: cs.position,
      };
    };
    const top = getComputedStyle(document.querySelector('.conv-top'));
    return {
      head: g('.conv-head'),
      back: g('#conv-back'),
      title: g('.conv-title-pill'),
      actions: g('.conv-head .head-actions'),
      pin: g('#pin-bar'),
      stripe: g('.pin-bar-stripe'),
      thumb: g('.pin-bar-thumb'),
      pinTitle: g('.pin-bar-ttl'),
      pinText: g('.pin-bar-txt'),
      composer: g('#composer'),
      attach: g('#composer-attach'),
      field: g('#composer-field'),
      input: g('#composer-input'),
      actions2: g('#composer-actions'),
      mic: g('#composer-mic'),
      send: g('#composer-send'),
      fab: g('#scroll-fab'),
      msgs: g('#messages'),
      topPad: top.paddingTop,
      topInset: top.paddingLeft,
      topGap: top.rowGap,
    };
  });

  check('header piece height', 44, m.back.h);
  check('header piece height (title)', 44, m.title.h);
  check('header piece height (actions)', 44, m.actions.h);
  check('header piece radius', true, m.title.radius >= 22 && m.back.radius >= 22);
  check('header gap (title<->back)', 8, Math.round(m.back.x - m.title.right));
  check('header gap (actions<->title)', 8, Math.round(m.title.x - m.actions.right));
  check('header side inset', 10, Math.round(m.actions.x));
  check('header top inset', 8, parseFloat(m.topPad));
  check('header inner gap var', 8, parseFloat(m.topGap));
  check('header glass blur', true, /blur\(/.test(m.title.blur));
  check('header glass translucent', true, m.title.alpha > 0.3 && m.title.alpha < 0.85);
  check('header row has no sheet of its own', 0, m.head.alpha);
  check('header row does not blur the page', 'none', m.head.blur);
  check('header pieces are separate boxes', true, m.back.x > m.title.right && m.title.x > m.actions.right);

  check('pinned capsule height', 50, m.pin.h);
  check('pinned capsule radius', true, m.pin.radius >= 25);
  check('pinned capsule glass', true, /blur\(/.test(m.pin.blur) && m.pin.alpha > 0.3 && m.pin.alpha < 0.85);
  check('pinned stripe width', 3, m.stripe.w);
  check('pinned stripe height', 28, m.stripe.h);
  check('pinned thumbnail', 34, m.thumb && m.thumb.w);
  check('pinned thumbnail radius', 8, m.thumb && m.thumb.radius);
  check('pinned title accent', 'rgb(62, 136, 247)', m.pinTitle.color);
  check('pinned text single line', 'nowrap', m.pinText.whiteSpace);
  check('pinned text ellipsis', 'ellipsis', m.pinText.textOverflow);

  check('composer is floating', 'absolute', m.composer.pos);
  check('composer bottom inset', 8, Math.round(844 - m.composer.bottom));
  check('composer side inset', 8, Math.round(m.composer.x));
  check('attach circle', [44, 44], [m.attach.w, m.attach.h]);
  check('field height', 44, m.field.h);
  check('field radius', true, m.field.radius >= 22);
  check('actions circle', [44, 44], [m.actions2.w, m.actions2.h]);
  check('composer is one glass bar', true, /blur\(/.test(m.composer.blur) && m.composer.alpha > 0.3 && m.composer.alpha < 0.9);
  check('composer bar is a pill', true, m.composer.radius >= m.composer.h / 2 - 1);
  const insideBar = (c) => !!c && !!m.composer &&
    c.x >= m.composer.x - 0.5 && c.right <= m.composer.right + 0.5 &&
    c.y >= m.composer.y - 0.5 && c.bottom <= m.composer.bottom + 0.5;
  check('composer pieces sit inside the bar', true, insideBar(m.attach) && insideBar(m.field) && insideBar(m.actions2));
  check('piece gap (field<->attach)', 8, Math.round(m.attach.x - m.field.right));
  check('piece gap (actions<->field)', 8, Math.round(m.field.x - m.actions2.right));
  check('attach has no plate of its own', 0, m.attach.alpha);
  check('field has no plate of its own', 0, m.field.alpha);
  check('actions disc is not a glass plate', true, m.actions2.alpha <= 0.12);
  check('input has no own plate', 0, m.input.alpha);
  check('mic visible when empty', 1, m.mic.opacity);
  check('send hidden when empty', 0, m.send.opacity);

  check('messages top padding (pinned)', 126, parseFloat(m.msgs.paddingTop));
  check('messages bottom padding', 72, parseFloat(m.msgs.paddingBottom));

  /* typing state */
  await page.evaluate(() => {
    const ta = document.getElementById('composer-input');
    ta.value = 'سلام';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(350);
  const typing = await page.evaluate(() => {
    const g = (sel) => { const e = document.querySelector(sel); const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, opacity: Number(cs.opacity), bgi: cs.backgroundImage }; };
    return { send: g('#composer-send'), mic: g('#composer-mic'), actions: g('#composer-actions') };
  });
  check('send visible when typing', 1, typing.send.opacity);
  check('mic hidden when typing', 0, typing.mic.opacity);
  check('send fill is the accent gradient', true, /linear-gradient/.test(typing.send.bgi));
  check('actions row stays flat behind the send circle', true, typing.actions.bgi === 'none');
  await page.evaluate(() => {
    const ta = document.getElementById('composer-input');
    ta.value = '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* scroll to bottom */
  await page.evaluate(() => {
    const box = document.getElementById('messages');
    box.scrollTop = Math.max(0, box.scrollTop - 1200);
    box.dispatchEvent(new Event('scroll'));
  });
  await page.waitForTimeout(550);
  const fabUp = await page.evaluate(() => { const e = document.getElementById('scroll-fab'); const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, opacity: Number(cs.opacity), bottom: Math.round(844 - r.bottom), display: cs.display, blur: cs.backdropFilter, badge: !!document.querySelector('#scroll-fab .sf-badge') }; });
  check('scroll button size', [44, 44], [fabUp.w, fabUp.h]);
  check('scroll button visible away from bottom', 1, fabUp.opacity);
  check('scroll button sits above the bar', 70, fabUp.bottom);
  check('scroll button carries the unread badge', true, fabUp.badge);
  check('scroll button glass', true, /blur\(/.test(fabUp.blur));

  await page.evaluate(() => { const box = document.getElementById('messages'); box.scrollTop = box.scrollHeight; box.dispatchEvent(new Event('scroll')); });
  await page.waitForTimeout(550);
  const fabDown = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('scroll-fab')); return { opacity: Number(cs.opacity), display: cs.display }; });
  check('scroll button fades at the bottom', 0, fabDown.opacity);

  /* day theme keeps the material */
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'day'));
  await page.waitForTimeout(450);
  const day = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('.conv-title-pill'));
    const f = getComputedStyle(document.getElementById('composer'));
    const mic = getComputedStyle(document.getElementById('composer-mic'));
    const alpha = (s) => Number((s.match(/[\d.]+\)$/) || ['1)'])[0].replace(')', ''));
    return {
      alpha: alpha(cs.backgroundColor),
      barAlpha: alpha(f.backgroundColor),
      barBg: f.backgroundColor,
      micColor: mic.color,
      color: getComputedStyle(document.getElementById('conv-name')).color,
    };
  });
  check('day glass is light (alpha)', true, day.alpha > 0.4 && day.alpha < 0.9);
  check('day bar is light (alpha)', true, day.barAlpha > 0.4 && day.barAlpha < 0.9);
  check('day mic contrast >= 3:1', true, contrastRatio(day.micColor, day.barBg) >= 3);
  check('day header text is dark', 'rgb(0, 0, 0)', day.color);

  await browser.close();

  const failed = rows.filter((r) => !r.ok);
  for (const r of rows) {
    console.log((r.ok ? '[PASS] ' : '[FAIL] ') + r.name + ' expected=' + JSON.stringify(r.expected) + ' actual=' + JSON.stringify(r.actual));
  }
  console.log('PAGE ERRORS ' + JSON.stringify(errs));
  console.log('SUMMARY ' + (rows.length - failed.length) + ' / ' + rows.length);

  const jsonArg = process.argv.indexOf('--json');
  if (jsonArg > -1 && process.argv[jsonArg + 1]) {
    fs.writeFileSync(path.resolve(process.argv[jsonArg + 1]), JSON.stringify({ rows, errs, summary: { passed: rows.length - failed.length, total: rows.length } }, null, 2), 'utf8');
  }
  process.exit(failed.length ? 1 : 0);
})();
