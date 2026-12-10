/**
 * Codemod: replace every colour literal in public stylesheets with the palette
 * token that public/tg/tokens.css defines for it.
 *
 *   node scripts/tokenize-css.js --dry     # report only
 *   node scripts/tokenize-css.js           # rewrite
 *
 * Skips public/tg/tokens.css (the source of truth), comments and url(...).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TOKENS = path.join(ROOT, 'public/tg/tokens.css');
const dry = process.argv.includes('--dry');

const tokenCss = fs.existsSync(TOKENS) ? fs.readFileSync(TOKENS, 'utf8') : '';
const palette = new Map();
for (const m of tokenCss.matchAll(/(--vx-p-[\w-]+):\s*([^;]+);/g)) {
  const [, name, value] = m;
  palette.set(value.trim().toLowerCase(), name);
}
/* alias lookup by normalised literal */
function norm(raw) {
  let v = raw.trim().toLowerCase();
  if (v.startsWith('#')) {
    if (v.length === 4) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (v.length === 5) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] + v[4] + v[4];
    return v;
  }
  const m = v.match(/^rgba?\(([^)]+)\)$/);
  if (!m) return v;
  const p = m[1].split(/[,/\s]+/).filter(Boolean);
  const r = Number(p[0]), g = Number(p[1]), b = Number(p[2]);
  const a = p[3] === undefined ? 1 : Number(p[3]);
  const hex = '#' + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
  return a >= 1 ? hex : `${hex}@${Number(a.toFixed(2))}`;
}
const byLiteral = new Map();
for (const [name, value] of [...palette].map(([v, n]) => [n, v])) {
  byLiteral.set(norm(value), name);
}

const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!['vendor', 'uploads', 'emoji-effects', 'stickers', 'fonts', 'node_modules'].includes(e.name)) walk(path.join(dir, e.name));
    } else if (e.name.endsWith('.css')) files.push(path.join(dir, e.name));
  }
}
walk(path.join(ROOT, 'public'));

const scanner = /\/\*[\s\S]*?\*\/|url\([^)]*\)|#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/g;
let grand = 0;
const report = [];
for (const file of files) {
  if (path.resolve(file) === path.resolve(TOKENS)) continue;
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const before = fs.readFileSync(file, 'utf8');
  let count = 0;
  const after = before.replace(scanner, (m) => {
    if (m.startsWith('/*') || /^url\(/i.test(m)) return m;
    if (m.includes('var(')) return m;
    if (m.startsWith('#') && !/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(m)) return m;
    const name = byLiteral.get(norm(m));
    if (!name) return m;
    count += 1;
    return `var(${name})`;
  });
  grand += count;
  if (count) {
    report.push({ rel, count });
    if (!dry) fs.writeFileSync(file, after, 'utf8');
  }
}
report.sort((a, b) => b.count - a.count);
for (const r of report) console.log(String(r.count).padStart(5) + '  ' + r.rel);
console.log((dry ? 'WOULD REPLACE ' : 'REPLACED ') + grand + ' literals in ' + report.length + ' files');
