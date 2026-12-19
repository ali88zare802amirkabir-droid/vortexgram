'use strict';
/* Deliverable archive for the unified-UI pass.

   Layout of the ZIP:
     docs-parity/            docs/parity/* as shipped (text is byte-identical)
     public/                 client source, minus uploads/fonts/img/vendor/emoji-effects
     <root>                  the gate/capture scripts, flat, as in earlier archives
     screenshots-<set>/      every capture set, as optimized WebP

   Size: the raw screenshot PNGs are ~36 MB and used to dominate the archive
   (35.6 MB). scripts/optimize-archive-assets.py downsamples them into
   artifacts/.archive-assets/ first, so the same 278 images weigh ~5 MB.

   Usage: node scripts/build-unified-zip.js
*/
const fs = require('fs'), path = require('path'), zlib = require('zlib'), cp = require('child_process');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'VortexGram-Unified-UI-1.0.0.zip');
const assets = path.join(root, 'artifacts', '.archive-assets');

cp.execFileSync('python', [path.join(root, 'scripts', 'optimize-archive-assets.py')], { cwd: root, stdio: 'inherit' });

const seen = new Set(), files = [];
function push(rel, full) { if (!seen.has(rel) && fs.existsSync(full) && fs.statSync(full).isFile()) { seen.add(rel); files.push({ rel, full }); } }
function pushBuffer(rel, text) { if (!seen.has(rel)) { seen.add(rel); files.push({ rel, data: Buffer.from(text, 'utf8') }); } }
function add(rel, dest) { push(dest || rel, path.join(root, rel)); }
const tracked = (dir) => cp.execSync('git ls-files ' + dir, { cwd: root }).toString().split(/\r?\n/).filter(Boolean);
const trackedOrNew = (dir) => cp.execSync('git ls-files --cached --others --exclude-standard ' + dir, { cwd: root }).toString().split(/\r?\n/).filter(Boolean);

pushBuffer('screenshots-README.md', [
  '# Screenshot evidence',
  '',
  'Every capture set from the gates and capture scripts, as optimized WebP:',
  '',
  '| Folder | Source | What it proves |',
  '|---|---|---|',
  '| `screenshots-shell-1.0.0/` | `scripts/capture-shell.js` | phone shell geometry, 44 runs (page × theme × direction) |',
  '| `screenshots-unify-1.0.0/` | `scripts/verify-consistency.js` | 52 screens with zero off-token colour/radius/type/shadow |',
  '| `screenshots-phase2-menus/` | `scripts/verify-menus.js` | 144 menu states, 6 viewports × 2 themes × 2 directions |',
  '| `screenshots-phase3/` | desktop panes at 768 / 1280 / 1440 / 1920 | sidebar glass, 56px toolbars, contacts + settings master/detail, docked info panel |',
  '| `screenshots-phase4/` | `scripts/verify-phase4.js` | 390 / 768 / 1280 / 1440 / 1920 x Night/Day x RTL/LTR, all edit sheets, docked info at 1280x800 and 1920x1080 |',
  '| `screenshots-phase5/` | `scripts/verify-phase5.js` | the same 11 phone screens at 390 / 768 / 1024 / 1280 / 1440 / 1920 x Night/Day x RTL/LTR, sampled for the component parity gate |',
  '| `screenshots-phase6-repro/` | `scripts/repro-mobile-bugs.js` | before/after JSON for the eight deployed phone-bug scenarios (two devices, killed socket, SW update, popstate echo, remote write, takeover) |',
  '| `screenshots-phase6-ux/` | `scripts/verify-ux.js` | the interaction evidence: offline queue, RTL settings drill-in, the panel skeleton, `ux-report.json` |',
  '',
  'The PNGs on disk are untouched; the archive carries WebP copies (quality 70,',
  'desktop captures capped at 840px wide) made by `optimize-archive-assets.py`.',
  'The contact sheets under `docs-parity/` stay PNG so the report links work',
  '(24 per-width sheets, downscaled to 1400px wide).',
  ''
].join('\n'));

const LOSSY = /\.(png|jpe?g)$/i;
for (const rel of trackedOrNew('docs/parity')) {
  const dest = rel.replace(/^docs\/parity\//, 'docs-parity/');
  if (LOSSY.test(rel)) push(dest, path.join(assets, 'docs-parity', path.basename(rel)));
  else add(rel, dest);
}

const skip = /^public\/(uploads|fonts|img|vendor|emoji-effects)\//;
for (const rel of trackedOrNew('public')) if (!skip.test(rel)) add(rel);

for (const f of [
  'audit-styles.js', 'build-tokens.js', 'contrast-report.js', 'flatten-surfaces.js', 'lint-theme.js',
  'normalize-scale.js', 'tokenize-css.js', 'verify-consistency.js', 'measure-shell.js', 'verify-shell.js',
  'capture-shell.js', 'build-contact-sheet.py', 'build-menu-contact-sheet.py', 'build-phase4-contact-sheet.py',
  'verify-menus.js', 'verify-phase4.js',
  'verify-final-panels.js', 'test-telegram-native.js', 'verify-glass-chrome.js', 'optimize-archive-assets.py',
  'verify-phase5.js', 'check-mojibake.js', 'verify-ux.js', 'repro-mobile-bugs.js',
  'capture-phase7.js'
]) add('scripts/' + f, f);

const walk = (abs, dest) => {
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const child = path.join(abs, e.name);
    if (e.isDirectory()) walk(child, dest + '/' + e.name);
    else push(dest + '/' + e.name, child);
  }
};
for (const [src, dest] of [
  ['screenshots/unify-1.0.0', 'screenshots-unify-1.0.0'],
  ['screenshots/shell-1.0.0', 'screenshots-shell-1.0.0'],
  ['screenshots/phase2-menus', 'screenshots-phase2-menus'],
  ['screenshots/phase3', 'screenshots-phase3'],
  ['screenshots/phase4', 'screenshots-phase4'],
  ['screenshots/phase5', 'screenshots-phase5'],
  ['screenshots/phase6-repro', 'screenshots-phase6-repro'],
  ['screenshots/phase6-ux', 'screenshots-phase6-ux'],
]) {
  const from = path.join(assets, src.replace('/', '-'));
  if (fs.existsSync(from)) walk(from, dest);
}

let table = null;
function crc32(buf) {
  if (!table) { table = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); table[n] = c; } }
  let c = -1; for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0;
}
const dt = (d) => ((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF;
const dd = (d) => (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;

const locals = [], centrals = [];
let off = 0;
for (const f of files) {
  const data = f.data || fs.readFileSync(f.full);
  const st = f.data ? { mtime: new Date() } : fs.statSync(f.full);
  const comp = zlib.deflateRawSync(data, { level: 9 }), crc = crc32(data), name = Buffer.from(f.rel, 'utf8');
  const time = dt(st.mtime), date = dd(st.mtime);
  const l = Buffer.alloc(30);
  l.writeUInt32LE(0x04034B50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(8, 8);
  l.writeUInt16LE(time, 10); l.writeUInt16LE(date, 12); l.writeUInt32LE(crc, 14);
  l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(name.length, 26);
  locals.push(l, name, comp);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014B50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
  c.writeUInt16LE(8, 10); c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16);
  c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28);
  c.writeUInt32LE(0, 38); c.writeUInt32LE(off, 42);
  centrals.push(c, name);
  off += l.length + name.length + comp.length;
}
const cd = Buffer.concat(centrals);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054B50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
fs.writeFileSync(out, Buffer.concat([...locals, cd, end]));
console.log('wrote ' + path.relative(root, out) + ' — ' + files.length + ' files, ' + (fs.statSync(out).size / 1048576).toFixed(1) + ' MB');
