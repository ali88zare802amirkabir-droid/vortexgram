'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   Encoding gate — mojibake must be impossible to ship.

   A UTF-8 file that was saved through a cp1252/latin1 round-trip shows up as
   the classic double-encoded pairs (an accented capital followed by a
   continuation byte, e.g. U+00D8/U+00D9 + U+0080-U+00BF), as "a-circumflex
   euro" quote sequences, or as U+FFFD. Six phase gates once passed while their
   own contact-sheet titles were unreadable, so this scan is a gate of its own
   and is also called from verify-phase5.js (source scan) and from its
   per-screen probe (rendered DOM scan).

     node scripts/check-mojibake.js            # scan the repo, exit 1 on hits
     node scripts/check-mojibake.js --json      # machine-readable
   ──────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
/* Directories that are never sources we author or ship from this tree:
   dependencies, VCS, user uploads, captures, and the generated Capacitor web
   bundle (`android/app/src/main/assets/public`) which `npx cap sync` rebuilds
   from public/ on every mobile build. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'uploads', 'screenshots', 'dist', '.tmp', 'emoji-effects']);
const SKIP_PATHS = ['android/app/src/main/assets/public/'];
const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.zip', '.rar', '.7z',
  '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp4', '.webm', '.mp3', '.ogg', '.m4a', '.wav',
  '.tgs', '.pdf', '.psd', '.map', '.db', '.sqlite', '.jsonl']);
/* Only these are text sources we own. Anything else is data or an asset. */
const TEXT_EXT = new Set(['.js', '.cjs', '.mjs', '.css', '.html', '.htm', '.md', '.txt', '.json',
  '.sql', '.yml', '.yaml', '.svg', '.env', '.example', '.sh', '.ps1', '.py']);

const PATTERNS = [
  { name: 'cp1252-pair', re: /[\u00D8\u00D9\u00C3\u00C2][\u0080-\u00BF]/ },
  { name: 'euro-quote', re: /\u00E2\u20AC[\u0080-\u00BF\u0152\u0153\u0161\u0160\u017E\u017D\u02C6\u02DC\u2122]/ },
  { name: 'nbsp-mojibake', re: /\u00C2[\u00A0-\u00BF]/ },
  { name: 'replacement-char', re: /\uFFFD/ },
];

function isTextFile(file) {
  const ext = path.extname(file).toLowerCase();
  if (SKIP_EXT.has(ext)) return false;
  if (TEXT_EXT.has(ext)) return true;
  const base = path.basename(file).toLowerCase();
  return base === '.env' || base === '.env.example' || base === 'dockerfile' || base === 'procfile';
}

function scanText(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const p of PATTERNS) {
      if (p.re.test(lines[i])) {
        hits.push({ line: i + 1, kind: p.name, text: lines[i].trim().slice(0, 160) });
        break;
      }
    }
  }
  return hits;
}

/** Walk `root` and return [{ file, rel, hits }] for every file with mojibake. */
function scan(root) {
  root = root || ROOT;
  const out = [];
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const ent of entries) {
      const abs = path.join(dir, ent.name);
      /* Scratch dumps (".tmp-*", ".tmp-ctx*") are local working files, never
         source and never shipped. */
      if (ent.name.startsWith('.tmp')) continue;
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name)) continue;
        walk(abs);
        continue;
      }
      if (!ent.isFile() || !isTextFile(abs)) continue;
      const rel0 = path.relative(root, abs).replace(/\\/g, '/');
      if (SKIP_PATHS.some(sp => rel0.startsWith(sp))) continue;
      let buf;
      try {
        const st = fs.statSync(abs);
        if (st.size > 4 * 1024 * 1024) continue;
        buf = fs.readFileSync(abs);
      } catch (e) { continue; }
      /* Binary sniff: a NUL in the first 4 KB means not text. */
      const head = buf.subarray(0, 4096);
      if (head.includes(0)) continue;
      const hits = scanText(buf.toString('utf8'));
      if (hits.length) out.push({ file: abs, rel: path.relative(root, abs).replace(/\\/g, '/'), hits });
    }
  };
  walk(root);
  return out.sort((a, b) => b.hits.length - a.hits.length);
}

module.exports = { scan, scanText, PATTERNS };

if (require.main === module) {
  const results = scan(ROOT);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(results.map(r => ({ file: r.rel, lines: r.hits.length, hits: r.hits.slice(0, 5) })), null, 2));
  } else if (!results.length) {
    console.log('encoding: clean — no mojibake in any text source');
  } else {
    console.error('encoding: MOJIBAKE FOUND in ' + results.length + ' file(s)');
    for (const r of results.slice(0, 20)) {
      console.error('  ' + r.rel + '  (' + r.hits.length + ')');
      for (const h of r.hits.slice(0, 4)) console.error('    ' + h.line + ': [' + h.kind + '] ' + h.text);
    }
  }
  process.exit(results.length ? 1 : 0);
}
