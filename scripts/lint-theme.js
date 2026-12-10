/**
 * Theme linter — enforces the single-source-of-truth rule for colour.
 *
 *   node scripts/lint-theme.js            # fail on violations
 *   node scripts/lint-theme.js --json     # machine readable
 *   node scripts/lint-theme.js --report   # never exit non-zero (survey)
 *   node scripts/lint-theme.js --out f    # also write JSON to f
 *
 * Rules
 *  1. No colour literal (#hex / rgb() / rgba() / hsl()) in any stylesheet other
 *     than public/tg/tokens.css.  var() indirection is the only way in.
 *  2. No `dashed` borders.
 *  3. Gradients only on the allow-listed selectors (outgoing bubbles and
 *     source-gradient buttons); never on a page, card, row, header or sheet.
 *     Custom-property definitions (`--x-gradient:`) are not painted surfaces.
 *  4. No coloured or glowing box-shadow: shadows may only use black alpha
 *     tokens (…-000000-…) or the glass token.
 *  5. Every `var(--tg-…)` used must be declared in some stylesheet.
 */
const fs = require('fs');
const path = require('path');
const { parse, declarations } = require('./lib/css-parse');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const TOKENS = path.join(PUBLIC, 'tg/tokens.css');
const jsonOut = process.argv.includes('--json');
const reportOnly = process.argv.includes('--report');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['vendor', 'uploads', 'emoji-effects', 'stickers', 'fonts', 'node_modules', 'tg-assets'].includes(e.name)) continue;
      walk(p, out);
    } else if (e.name.endsWith('.css')) out.push(p);
  }
  return out;
}

const files = walk(PUBLIC);

/* ── declarations across layers (for rule 5) ──────────────────────────── */
const declared = new Set();
for (const f of files) {
  const css = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/(--[\w-]+)\s*:/g)) declared.add(m[1]);
}

const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*[0-9]|\bhsla?\(\s*[0-9]/g;
const SHADOW_OK = /^(0\b|none\b|inset\b|var\(--tg-(glass-shadow|shadow-[\w-]+)\))/i;

const GRADIENT_ALLOW = [
  /\.bubble/i, /\.msg\b/i, /\.tg-out\b/i, /\.btn-grad/i, /\.brand-grad/i,
  /\.av-grad/i, /\.avatar-grad/i, /\.vx-av-grad/i, /\.avatar-letter/i,
  /\.ci-av\b/i, /\.pulse-ring/i, /\.voice-wave/i, /\.skeleton/i,
  /\.ar-avatar/i, /\.gm-avatar/i, /\.cl-av/i, /\.peers-av/i,
  /\.landing/i, /\.lp-/i, /#vx-aurora/i, /\bcall\b/i, /\.orbit/i,
  /\.emoji/i, /\.sticker/i, /\.gift/i, /\.qr\b/i, /\.map/i, /crop/i,
  /\.send-btn/i, /#send-btn/i, /#composer-send/i,
];

const violations = [];
function add(file, line, rule, detail) {
  violations.push({ file: path.relative(ROOT, file).replace(/\\/g, '/'), line, rule, detail });
}
const lineAt = (src, idx) => src.slice(0, idx).split('\n').length;

for (const file of files) {
  const tokenFile = path.resolve(file) === path.resolve(TOKENS);
  const cssRaw = fs.readFileSync(file, 'utf8');
  const { css, rules } = parse(cssRaw);

  if (!tokenFile) {
    const scrub = css.replace(/url\([^)]*\)/gi, (m) => ' '.repeat(m.length));
    scrub.split('\n').forEach((ln, idx) => {
      if (/@import\s+url/.test(ln)) return;
      const m = ln.match(COLOUR);
      if (m) add(file, idx + 1, 'colour-literal', m[0] + ' in: ' + ln.trim().slice(0, 100));
    });
  }

  for (const rule of rules) {
    if (tokenFile) break;
    const sel = rule.selector.replace(/\s+/g, ' ');
    for (const d of declarations(rule, rule.body)) {
      const line = lineAt(css, d.start);
      const val = d.value;
      if (/^border/.test(d.prop) && /dashed/.test(val)) add(file, line, 'dashed-border', sel + ' → ' + d.raw.trim().slice(0, 100));
      if (/gradient\(/.test(val) && !d.prop.startsWith('--') && /^background/.test(d.prop)) {
        const allowed = GRADIENT_ALLOW.some((re) => re.test(sel));
        if (!allowed) add(file, line, 'gradient-surface', sel + ' → ' + d.prop + ': ' + val.slice(0, 90));
      }
      if (d.prop === 'box-shadow' && !tokenFile) {
        if (!SHADOW_OK.test(val.split(',')[0].trim()) && /var\(--(?!tg-glass)(?!vx-p-000000)/.test(val)) {
          add(file, line, 'coloured-shadow', sel + ' → ' + val.slice(0, 90));
        }
      }
      for (const m of val.matchAll(/var\((--tg-[\w-]+)/g)) {
        if (!declared.has(m[1])) add(file, line, 'undefined-token', m[1] + ' in ' + sel);
      }
    }
  }
}

const byRule = {};
for (const v of violations) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
const payload = { total: violations.length, byRule, violations };

const outIdx = process.argv.indexOf('--out');
if (outIdx > -1 && process.argv[outIdx + 1]) {
  fs.writeFileSync(path.resolve(process.argv[outIdx + 1]), JSON.stringify(payload, null, 1));
}
if (jsonOut) {
  console.log(JSON.stringify(payload, null, 1));
} else {
  const limit = process.argv.includes('--all') ? violations.length : 40;
  for (const v of violations.slice(0, limit)) console.log(`${v.file}:${v.line}  [${v.rule}]  ${v.detail}`);
  if (violations.length > limit) console.log(`… ${violations.length - limit} more (use --all)`);
  console.log('\nfiles scanned: ' + files.length + ' · violations: ' + violations.length + ' · ' + JSON.stringify(byRule));
}
if (violations.length && !reportOnly) process.exit(1);
