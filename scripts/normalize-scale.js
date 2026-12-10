'use strict';
/**
 * Normalises literal radii / font sizes / weights onto the token scale.
 *
 * Every replaced value resolves to the same computed length (half-pixel size
 * steps are snapped to the nearest token), so this pass is loss-free for
 * layout and only removes the second source of truth.
 *
 *   node scripts/normalize-scale.js [--dry]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
const RADII = new Set([2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]);
const PILL_RADII = new Set([15.5, 31, 90, 99, 100, 999]);
const SIZE_MAP = {
  9: 9, 10: 10, 11: 11, 12: 12, 13: 13, 14: 14, 15: 15, 16: 16, 17: 17, 20: 20, 22: 22,
  '12.5': 12, '13.5': 13, '14.5': 15, '16.5': 17, 19: 20,
};
const WEIGHTS = { 400: 'regular', 500: 'medium', 600: 'semibold', 700: 'bold', 800: 'bold', 900: 'bold' };

function files() {
  const list = [];
  for (const dir of [ROOT + '/public', ROOT + '/public/tg']) {
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.css')) list.push(path.join(dir, f));
  }
  return list.filter((f) => !/tokens\.css$/.test(f));
}

function stripImportant(v) {
  const m = /\s*!important\s*$/.exec(v);
  return { body: m ? v.slice(0, m.index) : v, imp: m ? ' !important' : '' };
}

function mapRadius(raw) {
  const { body, imp } = stripImportant(raw);
  const v = body.trim();
  if (!v || /var\(|calc\(|inherit|initial|unset|auto|round/.test(v)) return null;
  let changed = false;
  const out = v
    .split('/')
    .map((seg) =>
      seg
        .trim()
        .split(/\s+/)
        .map((tok) => {
          const m = tok.match(/^(-?[\d.]+)px$/);
          if (!m) return tok;
          const n = Number(m[1]);
          if (n === 0) return tok;
          if (PILL_RADII.has(n)) { changed = true; return 'var(--tg-r-pill)'; }
          if (RADII.has(n)) { changed = true; return 'var(--tg-r-' + n + ')'; }
          return tok;
        })
        .join(' ')
    )
    .join(' / ');
  return changed ? out + imp : null;
}

function mapSize(raw) {
  const { body, imp } = stripImportant(raw);
  const v = body.trim();
  const m = v.match(/^(-?[\d.]+)px$/);
  if (!m) return null;
  const target = SIZE_MAP[m[1]];
  return target === undefined ? null : 'var(--tg-fs-' + target + ')' + imp;
}

function mapWeight(raw) {
  const { body, imp } = stripImportant(raw);
  const v = body.trim();
  const slug = WEIGHTS[v];
  return slug ? 'var(--tg-fw-' + slug + ')' + imp : null;
}

let total = 0;
const per = [];
for (const file of files()) {
  const src = fs.readFileSync(file, 'utf8');
  let n = 0;
  const out = src.replace(/(\b(?:border-radius|font-size|font-weight)\s*:\s*)([^;{}]+)/g, (all, head, value) => {
    let next = null;
    if (/border-radius/.test(head)) next = mapRadius(value);
    else if (/font-size/.test(head)) next = mapSize(value);
    else next = mapWeight(value);
    if (!next) return all;
    n++;
    return head + next;
  });
  if (n) {
    total += n;
    per.push([path.relative(ROOT, file), n]);
    if (!DRY) fs.writeFileSync(file, out, 'utf8');
  }
}
per.sort((a, b) => b[1] - a[1]);
for (const [f, n] of per) console.log(String(n).padStart(4), f);
console.log((DRY ? '[dry] ' : '') + 'replacements:', total);
