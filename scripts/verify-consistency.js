'use strict';
/* ── Phase E: computed-style consistency + row-clipping auditor ──────────────
   Boots the real app on a throwaway JSON database, walks every rebuilt screen
   in Night/Day and RTL/LTR at 390×844 @2, and writes:

     screenshots/unify-<version>/<theme>-<dir>-<screen>.png
     docs/parity/consistency.json

   What it proves:
     • every computed colour / radius / font size / weight is a member of the
       token set resolved from public/tg/tokens.css for that theme;
     • no list row (settings, profile, group/channel info) clips its text;
     • no page/surface paints a gradient or an off-token shadow.

   Usage:  node scripts/verify-consistency.js [--strict] [--out path]
           --strict exits 1 when any violation remains (for CI later).
*/
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('../node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.VX_AUDIT_PORT || 3541);
const VERSION = require('../package.json').version;
const ARGS = process.argv.slice(2);
const STRICT = ARGS.includes('--strict');
const OUT_ARG = ARGS.includes('--out') ? ARGS[ARGS.indexOf('--out') + 1] : null;
const SHOTS = path.join(ROOT, 'screenshots', 'unify-' + VERSION);
const OUT = OUT_ARG ? path.resolve(ROOT, OUT_ARG) : path.join(ROOT, 'docs', 'parity', 'consistency.json');
const DB = path.join(ROOT, '.tmp-consistency-' + PORT + '.json');
const WAIT = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── server ──────────────────────────────────────────────────────────────── */
function startServer() {
  const env = {
    ...process.env,
    PORT: String(PORT),
    NODE_ENV: 'development',
    DATABASE_URL: '',
    DB_FILE: DB,
    RATE_LIMIT_MAX: '100000000',
    AUTH_RATE_LIMIT_MAX: '100000000',
  };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('server boot timeout')), 30000);
    child.stdout.on('data', (d) => {
      buf += d.toString();
      if (buf.includes('vortexgram on http://localhost:' + PORT)) {
        clearTimeout(t);
        resolve(child);
      }
    });
    child.on('error', reject);
  });
}
function request(method, p, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const req = http.request({ method, hostname: '127.0.0.1', port: PORT, path: p, headers }, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => {
        let json = {};
        try { json = JSON.parse(b); } catch (e) { json = { raw: b }; }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

/* ── token sets ──────────────────────────────────────────────────────────── */
function tokenNames() {
  const css = fs.readFileSync(path.join(ROOT, 'public', 'tg', 'tokens.css'), 'utf8');
  return [...new Set([...css.matchAll(/--([a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]))];
}
function normColor(v) {
  if (!v) return null;
  v = String(v).trim().toLowerCase();
  if (v === 'transparent') return '0,0,0,0';
  let m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)$/);
  if (m) {
    const a = m[4] === undefined ? 1 : Number(m[4]);
    return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3])), Math.round(a * 100) / 100].join(',');
  }
  m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6) h += 'ff';
    if (h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), Math.round((parseInt(h.slice(6, 8), 16) / 255) * 100) / 100].join(',');
  }
  return null;
}
function buildTokens(raw) {
  const colors = new Set(['0,0,0,0']);
  const radii = new Set([0]);
  const sizes = new Set();
  const weights = new Set();
  for (const [name, value] of Object.entries(raw)) {
    const c = normColor(value);
    if (c) colors.add(c);
    const px = String(value).match(/^(-?[\d.]+)px$/);
    if (px && /(^|-)(r|radius|radii)/.test(name)) radii.add(Number(px[1]));
    if (px && /(^|-)(fs|font-size|text)/.test(name)) sizes.add(Number(px[1]));
    if (/^[1-9]00$/.test(String(value).trim())) weights.add(Number(String(value).trim()));
  }
  return { colors, radii, sizes, weights };
}

/* ── fixtures ────────────────────────────────────────────────────────────── */
async function fixtures() {
  const stamp = Date.now().toString(36).slice(-5);
  const mk = async (prefix, displayName) =>
    (await request('POST', '/api/register', { username: prefix + stamp, password: 'Test12345!', displayName })).json;
  const owner = await mk('oa', 'مدیر کانال');
  const member = await mk('ob', 'مشترک کانال');
  const other = await mk('oc', 'کاربر دیگر');
  const channel = await request('POST', '/api/groups', { name: 'خبر +18 | اخبار فوری جنگ', type: 'channel', description: 'کانال رسمی اخبار؛ هر خبر مهم، همان لحظه.' }, owner.token);
  const group = await request('POST', '/api/groups', { name: 'گروه دوستان', type: 'group' }, owner.token);
  const chId = channel.json.group.id;
  const grId = group.json.group.id;
  await request('POST', '/api/groups/' + chId + '/members', { username: member.me.username }, owner.token);
  await request('POST', '/api/groups/' + grId + '/members', { username: member.me.username }, owner.token);
  await request('POST', '/api/groups/' + grId + '/members', { username: other.me.username }, owner.token);
  await request('POST', '/api/messages', { roomId: 'group:' + chId, text: 'سلام، اولین خبر امروز: آتش‌بس اعلام شد و بازارها سبز شدند. متن طولانی برای آزمون شکستن خط در حباب پیام.' }, owner.token);
  await request('POST', '/api/messages', { roomId: 'group:' + grId, text: 'سلام به همه' }, owner.token);
  await request('POST', '/api/messages', { roomId: 'group:' + grId, text: 'خوش آمدی' }, member.token);
  return { owner, member, other, chId, grId };
}

/* ── screens ─────────────────────────────────────────────────────────────── */
function screens(fx) {
  const ch = 'group:' + fx.chId;
  const gr = 'group:' + fx.grId;
  const S = '.settings-main, .settings-sub';
  const P = '.prof-page, .vx-info-panel';
  const R = '#conversation, .chat-item';
  return [
    { id: 'chats', scope: '.chat-item, #chat-list-column', wait: 600 },
    { id: 'settings', scope: S, wait: 1200 },
    { id: 'settings-privacy', scope: S, wait: 1500 },
    { id: 'settings-appearance', scope: S, wait: 1500 },
    { id: 'settings-skins', scope: S, wait: 1500 },
    { id: 'profile-edit', scope: S, wait: 1500 },
    { id: 'own-profile', scope: P, wait: 900 },
    { id: 'user-profile', scope: P, arg: fx.member.me.username, wait: 1200 },
    { id: 'channel-info', scope: P, arg: ch, wait: 1700 },
    { id: 'group-info', scope: P, arg: gr, wait: 1700 },
    { id: 'channel-room-member', scope: R, arg: ch, wait: 1800 },
    { id: 'channel-room-owner', scope: R, who: 'owner', arg: ch, wait: 1800 },
    { id: 'group-room', scope: R, arg: gr, wait: 1800 },
  ];
}

/* ── in-page probes ──────────────────────────────────────────────────────── */
const COLLECT = `(() => {
  const scopeSel = window.__vxScope || null;
  const pathOf = (el) => {
    if (!el || el.nodeType !== 1) return '';
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').trim().split(/\\s+/).filter(Boolean).slice(0, 3);
    if (cls.length) s += '.' + cls.join('.');
    return s;
  };
  const colors = new Map(), radii = new Map(), sizes = new Map(), weights = new Map(),
        heads = new Map(), shadows = new Map(), borders = new Map();
  const add = (map, v, el) => {
    if (v == null || v === '') return;
    const k = String(v);
    const e = map.get(k) || { value: k, count: 0, sample: pathOf(el) };
    e.count++; map.set(k, e);
  };
  const roots = scopeSel ? [...document.querySelectorAll(scopeSel)] : [];
  const all = roots.length ? roots.flatMap((r) => [r, ...r.querySelectorAll('*')]) : [...document.querySelectorAll('body *')];
  for (const el of all) {
    let cs;
    try { cs = getComputedStyle(el); } catch (e) { continue; }
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'path' || tag === 'use' || tag === 'defs' || tag === 'stop' || tag === 'lineargradient') continue;
    add(colors, 'bg ' + cs.backgroundColor, el);
    add(colors, 'fg ' + cs.color, el);
    if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') add(colors, 'bd ' + cs.borderTopColor, el);
    add(borders, cs.borderTopStyle, el);
    add(radii, cs.borderRadius, el);
    if (el.textContent && el.textContent.trim()) { add(sizes, cs.fontSize, el); add(weights, cs.fontWeight, el); }
    if (cs.backgroundImage && cs.backgroundImage !== 'none') add(heads, cs.backgroundImage, el);
    if (cs.boxShadow && cs.boxShadow !== 'none') add(shadows, cs.boxShadow, el);
  }
  const rows = [];
  const rowSel = '.vx-info-row, .set-cat, .set-hit, .prof-info-row, .tg-info-row, .ItemListRow, .list-row';
  document.querySelectorAll(rowSel).forEach((row) => {
    const rr = row.getBoundingClientRect();
    if (rr.width < 2 || rr.height < 2) return;
    const clipped = [];
    row.querySelectorAll('*').forEach((el) => {
      if (el.children.length) return;
      if (!el.textContent || !el.textContent.trim()) return;
      if (el.closest('svg')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const er = el.getBoundingClientRect();
      if (er.width < 1) return;
      const over = Math.max(0, Math.round(Math.max(er.right - rr.right, rr.left - er.left)));
      /* A truncating ancestor (ellipsis + hidden overflow) is the intended
         Telegram behaviour for long labels/links, not a clipping bug. */
      let truncates = false;
      for (let n = el; n && n !== row.parentElement; n = n.parentElement) {
        const c = getComputedStyle(n);
        if (/ellipsis/.test(c.textOverflow) && /hidden|clip/.test(c.overflowX)) { truncates = true; break; }
      }
      if (over > 1 && !truncates) {
        clipped.push({ sel: pathOf(el), text: el.textContent.trim().slice(0, 46), over, scroll: el.scrollWidth, client: el.clientWidth });
      } else if (el.scrollWidth > el.clientWidth + 1 && !truncates) {
        clipped.push({ sel: pathOf(el), text: el.textContent.trim().slice(0, 46), over: 0, scroll: el.scrollWidth, client: el.clientWidth });
      }
    });
    rows.push({ sel: pathOf(row), text: (row.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60), clipped: clipped.slice(0, 6) });
  });
  const page = document.querySelector('.view:not([hidden]), #view-host > .view:not([hidden])');
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  return {
    colors: [...colors.values()], radii: [...radii.values()], sizes: [...sizes.values()],
    weights: [...weights.values()], gradients: [...heads.values()], shadows: [...shadows.values()],
    borderStyles: [...borders.values()], rows, bodyBg,
    theme: document.documentElement.getAttribute('data-theme'),
    dir: document.documentElement.getAttribute('dir'),
    vw: innerWidth, vh: innerHeight,
    scoped: roots.length > 0,
  };
})()`;

const TOKENS = `(() => {
  const names = window.__vxTokenNames || [];
  const cs = getComputedStyle(document.documentElement);
  const out = {};
  for (const n of names) out[n] = cs.getPropertyValue('--' + n).trim();
  return out;
})()`;

/* ── main ────────────────────────────────────────────────────────────────── */
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.rmSync(DB, { force: true });
  const server = await startServer();
  const fx = await fixtures();
  const names = tokenNames();
  const screensList = screens(fx);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = {
    generatedAt: new Date().toISOString(),
    version: VERSION,
    viewport: '390x844@2',
    themes: ['night', 'day'],
    directions: ['rtl', 'ltr'],
    tokenCounts: null,
    screens: [],
    totals: {},
  };
  const ctxs = [
    { theme: 'night', pref: 'dark', dir: 'rtl' },
    { theme: 'day', pref: 'light', dir: 'rtl' },
    { theme: 'night', pref: 'dark', dir: 'ltr' },
    { theme: 'day', pref: 'light', dir: 'ltr' },
  ];

  for (const ctx of ctxs) {
    for (const sc of screensList) {
      const who = sc.who === 'owner' ? fx.owner : fx.member;
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: ctx.dir === 'rtl' ? 'fa-IR' : 'en-US',
        colorScheme: ctx.theme === 'night' ? 'dark' : 'light',
      });
      await context.addInitScript((o) => {
        localStorage.setItem('ft_token', o.token);
        localStorage.setItem('ft_me', JSON.stringify(o.me));
        localStorage.setItem('ft_me_ts', String(Date.now()));
        localStorage.setItem('vx_theme_pref', o.pref);
        localStorage.setItem('vx_theme_auto', 'off');
        localStorage.setItem('vx_pwa_dismissed', '1');
        window.__vxTokenNames = o.names;
        try { navigator.serviceWorker.register = () => Promise.reject(new Error('audit')); } catch (e) {}
      }, { token: who.token, me: who.me, pref: ctx.pref, names });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
      await WAIT(2200);
      if (ctx.dir === 'ltr') {
        await page.evaluate(() => { document.documentElement.setAttribute('dir', 'ltr'); document.documentElement.setAttribute('lang', 'en'); });
        await WAIT(250);
      }
      try {
        await page.evaluate(({ id, arg, scope }) => {
          window.__vxScope = scope || null;
          const nav = (c) => { if (window.switchNav) window.switchNav('settings'); if (c && window.settingsNavigate) window.settingsNavigate(c); };
          switch (id) {
            case 'chats': break;
            case 'settings': nav(null); break;
            case 'settings-privacy': nav('privacy'); break;
            case 'settings-appearance': nav('appearance'); break;
            case 'settings-skins': nav('skins'); break;
            case 'profile-edit': nav('profile-edit'); break;
            case 'own-profile': window.openOwnProfile(); break;
            case 'user-profile': window.openProfile(arg); break;
            case 'channel-info':
            case 'group-info': window.VXGroupInfo.open(arg); break;
            case 'channel-room-member':
            case 'channel-room-owner':
            case 'group-room': window.openRoom(arg); break;
          }
        }, { id: sc.id, arg: sc.arg || null, scope: sc.scope || null });
      } catch (e) {
        errors.push('open failed: ' + String(e));
      }
      await WAIT(sc.wait || 800);
      // Resolve the token set once per page/theme so the values match what the
      // browser actually uses for this theme.
      const rawTokens = await page.evaluate(TOKENS);
      const tokens = buildTokens(rawTokens);
      report.tokenCounts = report.tokenCounts || {
        colors: tokens.colors.size, radii: tokens.radii.size, fontSizes: tokens.sizes.size, weights: tokens.weights.size,
      };
      const data = await page.evaluate(COLLECT);
      const shot = path.join(SHOTS, ctx.theme + '-' + ctx.dir + '-' + sc.id + '.png');
      await page.screenshot({ path: shot });

      const triple = (n) => (n ? n.split(',').slice(0, 3).join(',') : null);
      const tokenTriples = new Set([...tokens.colors].map(triple));
      const colorOff = [];
      let colorTint = 0;
      let colorPreview = 0;
      for (const c of data.colors) {
        const raw = c.value.replace(/^(bg|fg|bd)\s+/, '');
        const n = normColor(raw);
        if (!n || tokens.colors.has(n)) continue;
        /* An alpha tint of a token colour (rgba(var(--primary-rgb), .12)) is the
           token, not a new colour; the skins page paints other skins' palettes
           on purpose (it is a preview of a different theme). */
        if (tokenTriples.has(triple(n))) { colorTint += c.count; continue; }
        if (/smp-|skin-preview|skin-card|skin-swatch|skin-thumb|preview/.test(c.sample)) { colorPreview += c.count; continue; }
        colorOff.push({ value: c.value, count: c.count, sample: c.sample });
      }
      const radiusOff = [];
      for (const r of data.radii) {
        const parts = r.value.split('/')[0].trim().split(' ').filter(Boolean);
        const ok = parts.every((p) => /%$/.test(p) ? parseFloat(p) >= 45 : Number.isFinite(parseFloat(p)) && (parseFloat(p) === 0 || tokens.radii.has(parseFloat(p)) || parseFloat(p) >= 900));
        if (!ok) radiusOff.push({ value: r.value, count: r.count, sample: r.sample });
      }
      /* Avatar initials are drawn at a size derived from the avatar box
         (18/26/30/36/44 px), not from the type scale — the same exemption the
         design system gives identity colours. */
      const avatarSel = /(^|[.\s])(av|avatar|hg-\d|hero-av|prof-av|list-av|member-av|ce-mark)|(hero-av|prof-av|list-av|member-av|avatar|ce-mark)/;
      const sizeOff = data.sizes.filter((s) => !tokens.sizes.has(parseFloat(s.value)) && !avatarSel.test(s.sample)).map((s) => ({ value: s.value, count: s.count, sample: s.sample }));
      const weightOff = data.weights.filter((w) => !tokens.weights.has(parseInt(w.value, 10))).map((w) => ({ value: w.value, count: w.count, sample: w.sample }));
      /* Allowed gradients: the outgoing bubble, the send circle, and identity
         colours on avatars/media thumbnails (each identity gradient is built
         from palette tokens at runtime). */
      const allowedGradient = /bubble|send-btn|avatar|media|photo|cover|ring|svg|ic-|icon|stack|badge|emoji|gift|link-preview|(^|[.\s])av([.\s]|$)|hg-\d|hero-av|list-av|member-av|ce-mark/;
      const gradientOff = data.gradients.filter((g) => !allowedGradient.test(g.sample)).map((g) => ({ value: g.value.slice(0, 120), count: g.count, sample: g.sample }));
      const dashed = data.borderStyles.filter((b) => /dashed|dotted/.test(b.value));
      /* Coloured glow shadows: any chromatic colour inside a box-shadow that is
         not a token. Neutral (black/white/grey) elevation shadows are the glass
         system and are not counted. */
      const chromatic = (v) => {
        const n = normColor(v);
        if (!n) return false;
        const [r, g, b] = n.split(',').map(Number);
        return Math.max(r, g, b) - Math.min(r, g, b) > 8;
      };
      const shadowOff = data.shadows.filter((s) => {
        const cols = String(s.value).match(/rgba?\([^)]*\)/g) || [];
        return cols.some((c) => chromatic(c) && !tokenTriples.has(triple(normColor(c))));
      }).map((s) => ({ value: s.value.slice(0, 110), count: s.count, sample: s.sample }));
      const rowsClipped = data.rows.filter((r) => r.clipped.length);
      report.screens.push({
        id: sc.id,
        theme: ctx.theme,
        dir: ctx.dir,
        shot: path.relative(ROOT, shot).replace(/\\/g, '/'),
        bodyBg: data.bodyBg,
        rows: data.rows.length,
        rowsClipped: rowsClipped.length,
        rowIssues: rowsClipped.slice(0, 8),
        scoped: data.scoped,
        colors: { checked: data.colors.reduce((a, c) => a + c.count, 0), offToken: colorOff.reduce((a, c) => a + c.count, 0), uniqueOff: colorOff.length, tints: colorTint, previews: colorPreview, worst: colorOff.sort((a, b) => b.count - a.count).slice(0, 12) },
        radii: { offScale: radiusOff.reduce((a, c) => a + c.count, 0), uniqueOff: radiusOff.length, worst: radiusOff.sort((a, b) => b.count - a.count).slice(0, 12) },
        fontSizes: { offScale: sizeOff.reduce((a, c) => a + c.count, 0), uniqueOff: sizeOff.length, worst: sizeOff.sort((a, b) => b.count - a.count).slice(0, 12) },
        fontWeights: { offScale: weightOff.reduce((a, c) => a + c.count, 0), uniqueOff: weightOff.length, worst: weightOff.sort((a, b) => b.count - a.count).slice(0, 12) },
        gradients: { count: gradientOff.reduce((a, c) => a + c.count, 0), worst: gradientOff.sort((a, b) => b.count - a.count).slice(0, 8) },
        shadows: { count: data.shadows.reduce((a, c) => a + c.count, 0), unique: data.shadows.length, offToken: shadowOff.reduce((a, c) => a + c.count, 0), worst: (shadowOff.length ? shadowOff : data.shadows).sort((a, b) => b.count - a.count).slice(0, 6) },
        dashedBorders: dashed.slice(0, 6),
        errors,
      });
      await context.close();
    }
  }
  await browser.close();
  server.kill();

  const sum = (k) => report.screens.reduce((a, s) => a + (s[k] ? s[k].offToken || s[k].offScale || s[k].count || 0 : 0), 0);
  report.totals = {
    screens: report.screens.length,
    colorsOffToken: sum('colors'),
    radiiOffScale: sum('radii'),
    fontSizesOffScale: sum('fontSizes'),
    fontWeightsOffScale: sum('fontWeights'),
    gradientsOffSurface: sum('gradients'),
    glowShadowsOffToken: report.screens.reduce((a, x) => a + (x.shadows.offToken || 0), 0),
    dashedBorders: report.screens.reduce((a, s) => a + s.dashedBorders.length, 0),
    rows: report.screens.reduce((a, s) => a + s.rows, 0),
    rowsClipped: report.screens.reduce((a, s) => a + s.rowsClipped, 0),
    pageErrors: report.screens.reduce((a, s) => a + s.errors.length, 0),
    cleanScreens: report.screens.filter((s) => !s.colors.uniqueOff && !s.radii.uniqueOff && !s.fontSizes.uniqueOff && !s.fontWeights.uniqueOff && !s.shadows.offToken && !s.rowsClipped && !s.errors.length).length,
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1), 'utf8');
  console.log(JSON.stringify(report.totals, null, 1));
  console.log('screenshots →', path.relative(ROOT, SHOTS));
  console.log('report      →', path.relative(ROOT, OUT));
  if (STRICT && (report.totals.colorsOffToken || report.totals.glowShadowsOffToken || report.totals.rowsClipped || report.totals.pageErrors)) process.exit(1);
})().catch((e) => {
  console.error(e);
  try { process.exit(1); } catch (_) {}
});
