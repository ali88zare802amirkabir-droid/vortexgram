/**
 * Flatten decorative surfaces: replace gradient backgrounds with flat semantic
 * tokens, drop coloured/glow shadows and dashed borders.
 *
 *   node scripts/flatten-surfaces.js --dry
 *   node scripts/flatten-surfaces.js
 *
 * scripts/tokenize-css.js made every old value renderable through palette
 * tokens; this pass is the deliberate visual change the brief asks for — flat
 * surfaces, no glows, no dashed lines. Selectors that are allowed to keep a
 * gradient (outgoing bubbles, brand avatars, call/landing artwork) are the
 * same list the linter accepts.
 */
const fs = require('fs');
const path = require('path');
const { parse, declarations } = require('./lib/css-parse');

const ROOT = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry');

const GRADIENT_ALLOW = [
  /\.bubble/i, /\.msg\b/i, /\.tg-out\b/i, /\.btn-grad/i, /\.brand-grad/i,
  /\.av-grad/i, /\.avatar-grad/i, /\.vx-av-grad/i, /\.avatar-letter/i,
  /\.ci-av\b/i, /\.pulse-ring/i, /\.voice-wave/i, /\.skeleton/i,
  /\.ar-avatar/i, /\.gm-avatar/i, /\.cl-av/i, /\.peers-av/i,
  /\.landing/i, /\.lp-/i, /#vx-aurora/i, /\bcall\b/i, /\.orbit/i,
  /\.emoji/i, /\.sticker/i, /\.gift/i, /\.qr\b/i, /\.map/i, /crop/i,
  /\.send-btn/i, /#send-btn/i, /#composer-send/i,
];
const PAGE = /(\bbody\b|\bhtml\b|#app\b|#conversation\b|#chat-list-column\b|\.page\b|\.container\b|\.wrap\b|\.screen\b|#screen|\.shell\b|\.layout\b)/;
const ACTION = /(btn|button|send|cta|fab|action|active|selected|underline|progress|ring|dot\b|indicator|knob|switch|toggle)/;

const FILES = [
  'public/style.css', 'public/future.css', 'public/vortex.css',
  'public/design-system.css', 'public/landing.css', 'public/legal.css',
  'public/shell.css', 'public/components.css', 'public/group-settings.css',
  'public/user-profile.css', 'public/telegram-tokens.css',
  'public/tg/telegram-parity.css', 'public/tg/telegram-native.css',
  'public/tg/glass.css', 'public/tg/tg-geometry.css', 'public/tg/unify.css',
];

const total = { grad: 0, shadow: 0, dashed: 0 };
for (const rel of FILES) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) continue;
  const raw = fs.readFileSync(file, 'utf8');
  const { rules } = parse(raw);
  const edits = [];
  const n = { grad: 0, shadow: 0, dashed: 0 };

  for (const rule of rules) {
    const sel = rule.selector.replace(/\s+/g, ' ');
    if (/^@|keyframes|^\d+%$|^from$|^to$/i.test(sel) || /keyframes/i.test(rule.at)) continue;
    if (GRADIENT_ALLOW.some((re) => re.test(sel))) continue;
    for (const d of declarations(rule, rule.body)) {
      if (/gradient\(/.test(d.value) && /^background/.test(d.prop)) {
        /* A gradient with any translucent stop is a scrim/aurora, not a
           surface: painting it flat would hide whatever is beneath. */
        const translucent = /transparent|\brgba\(|var\(--[\w-]+-a\d|var\(--(primary|black|white|danger|success|warning|map)-rgb/.test(d.value);
        const flat = ACTION.test(sel) ? 'var(--tg-accent)' : PAGE.test(sel) ? 'var(--tg-bg)' : 'var(--tg-surface)';
        edits.push({ start: d.start, end: d.end, text: ` ${d.prop}: ${translucent ? 'none' : flat}` });
        n.grad += 1;
      } else if (d.prop === 'box-shadow' && /var\(--(?!tg-glass)(?!vx-p-000000)/.test(d.value)) {
        edits.push({ start: d.start, end: d.end, text: ' box-shadow: none' });
        n.shadow += 1;
      } else if (/^border/.test(d.prop) && /dashed/.test(d.value)) {
        edits.push({ start: d.start, end: d.end, text: ' ' + d.raw.replace(/dashed/gi, 'solid').trim() });
        n.dashed += 1;
      }
    }
  }
  if (!edits.length) continue;
  edits.sort((a, b) => b.start - a.start);
  let out = raw;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  total.grad += n.grad; total.shadow += n.shadow; total.dashed += n.dashed;
  console.log(`${rel}  gradients ${n.grad} · shadows ${n.shadow} · dashed ${n.dashed}`);
  if (!dry) fs.writeFileSync(file, out, 'utf8');
}
console.log(`${dry ? 'WOULD FLATTEN' : 'FLATTENED'}: gradients ${total.grad}, coloured shadows ${total.shadow}, dashed ${total.dashed}`);
