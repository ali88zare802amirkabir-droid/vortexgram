/**
 * Design-system audit.
 *
 * Scans every stylesheet in public/ (and CSS embedded in JS/HTML) and reports
 * the raw design vocabulary: unique colours, gradients, coloured shadows,
 * radii, type sizes/weights and dashed borders, each with a usage count and
 * the files that use it.
 *
 *   node scripts/audit-styles.js                       # writes docs/parity/audit-before.md
 *   node scripts/audit-styles.js --out docs/parity/audit-after.md
 *   node scripts/audit-styles.js --json docs/parity/audit.json
 *
 * Report only. Nothing is modified.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const args = process.argv.slice(2);
const argOf = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i > -1 && args[i + 1] ? args[i + 1] : fallback;
};
const OUT_MD = path.resolve(ROOT, argOf('--out', 'docs/parity/audit-before.md'));
const OUT_JSON = args.includes('--json') ? path.resolve(ROOT, argOf('--json', 'docs/parity/audit.json')) : null;

const SKIP_DIRS = new Set(['node_modules', 'uploads', 'vendor', 'emoji-effects', 'stickers', 'fonts', '.git']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else if (/\.(css|js|html)$/i.test(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

/* A "source" is a named CSS-ish text blob with a line map back to the file. */
function sources() {
  const list = [];
  for (const file of walk(PUBLIC)) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.css')) {
      list.push({ rel, text });
      continue;
    }
    if (file.endsWith('.html')) {
      const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
      let m;
      while ((m = re.exec(text))) list.push({ rel: rel + ' <style>', text: m[1] });
      continue;
    }
    /* JS: pull out <style> blocks, then declaration-shaped lines that carry CSS
       vocabulary (hex/rgb colours, gradients, radii, shadows, font metrics). */
    const parts = [];
    const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let m;
    while ((m = re.exec(text))) parts.push(m[1]);
    const lines = text.split(/\r?\n/);
    const decl = /^\s*['"`]?[a-z-]+\s*:\s*[^;'"`]*(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|linear-gradient|radial-gradient|border-radius|font-size|font-weight|box-shadow|dashed)[^;'"`]*;?\s*['"`]?,?\s*$/i;
    let buf = [];
    lines.forEach((line) => {
      if (decl.test(line)) buf.push(line.trim().replace(/^['"`]|['"`],?$/g, ''));
    });
    if (buf.length) parts.push(buf.join('\n'));
    if (parts.length) list.push({ rel: rel + ' (CSS in JS)', text: parts.join('\n') });
  }
  return list;
}

const colors = new Map();      // normalised value -> { count, files:Set }
const gradients = new Map();
const glowShadows = new Map();
const plainShadows = new Map();
const radii = new Map();
const fontSizes = new Map();
const fontWeights = new Map();
const dashed = new Map();
/* Declarations that already read a token. Counted separately: a token reference
   is not a new value, it is the same value spelled once. */
const radiusTokens = new Map();
const sizeTokens = new Map();
const weightTokens = new Map();

const clean = (v) => String(v).replace(/\s*!important\s*$/i, '').trim();

const bump = (map, key, file) => {
  if (!map.has(key)) map.set(key, { count: 0, files: new Set() });
  const e = map.get(key);
  e.count += 1;
  e.files.add(file);
};

function normColor(raw) {
  let v = raw.trim().toLowerCase();
  if (v.startsWith('#')) {
    if (v.length === 4) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (v.length === 5) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] + v[4] + v[4];
    if (v.length === 9) v = v.slice(0, 7) + v[7] + v[7];
    return v;
  }
  const m = v.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[,/\s]+/).filter(Boolean).map((n) => n.trim());
    const r = Number(p[0]), g = Number(p[1]), b = Number(p[2]);
    const a = p[3] === undefined ? 1 : Number(p[3]);
    if ([r, g, b].every((n) => Number.isFinite(n))) {
      const hex = '#' + [r, g, b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
      return a >= 1 ? hex : `${hex}@${Number(a.toFixed(2))}`;
    }
  }
  return v.replace(/\s+/g, '');
}

for (const { rel, text } of sources()) {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

  /* colours — skip url(...) fragments and SVG path numbers */
  const noUrls = css.replace(/url\([^)]*\)/gi, 'url()');
  for (const m of noUrls.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/g)) {
    const raw = m[0];
    /* ignore id selectors like #app — hex needs 3/4/6/8 digits and a boundary */
    if (raw.startsWith('#') && !/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(raw)) continue;
    bump(colors, normColor(raw), rel);
  }

  for (const m of noUrls.matchAll(/(?:repeating-)?(?:linear|radial|conic)-gradient\([^;{}]*/gi)) {
    bump(gradients, m[0].replace(/\s+/g, ' ').trim(), rel);
  }

  for (const m of css.matchAll(/box-shadow\s*:\s*([^;{}]+)/gi)) {
    const value = m[1].replace(/\s+/g, ' ').trim();
    const hasColor = /rgba?\(|hsla?\(|#[0-9a-f]{3,8}/i.test(value);
    const isInsetHighlight = /inset/i.test(value) && /rgba?\(\s*255\s*,\s*255\s*,\s*255/i.test(value);
    if (hasColor && !isInsetHighlight) bump(glowShadows, value, rel);
    else bump(plainShadows, value, rel);
  }
  for (const m of css.matchAll(/filter\s*:\s*([^;{}]*drop-shadow[^;{}]*)/gi)) {
    bump(glowShadows, 'filter: ' + m[1].replace(/\s+/g, ' ').trim(), rel);
  }

  for (const m of css.matchAll(/border(?:-[a-z]+)?-radius\s*:\s*([^;{}]+)/gi)) {
    for (const part of m[1].split('/')) {
      for (const raw of part.trim().split(/\s+/)) {
        const v = clean(raw);
        if (!v) continue;
        if (/^var\(--/.test(v)) bump(radiusTokens, v, rel);
        else bump(radii, v, rel);
      }
    }
  }
  for (const m of css.matchAll(/font-size\s*:\s*([^;{}]+)/gi)) {
    const v = clean(m[1]);
    bump(/^var\(--/.test(v) ? sizeTokens : fontSizes, v, rel);
  }
  for (const m of css.matchAll(/font-weight\s*:\s*([^;{}]+)/gi)) {
    const v = clean(m[1]);
    bump(/^var\(--/.test(v) ? weightTokens : fontWeights, v, rel);
  }
  for (const m of css.matchAll(/border(?:-[a-z]+)?\s*:\s*([^;{}]*dashed[^;{}]*)/gi)) bump(dashed, m[1].replace(/\s+/g, ' ').trim(), rel);
}

/* Runtime colour literals in JS (canvas, generated avatars, QR, maps). They are
   not stylesheet values and cannot consume CSS variables, so they are reported
   separately and are out of scope for lint-theme. */
const runtime = new Map();
for (const file of walk(PUBLIC)) {
  if (!file.endsWith('.js')) continue;
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/#[0-9a-fA-F]{6}\b|\brgba?\([^)]*\)/g)) {
    const raw = m[0];
    if (raw.startsWith('#') && !/^#([0-9a-fA-F]{6})$/.test(raw)) continue;
    bump(runtime, normColor(raw), rel);
  }
}

const sortMap = (map) => [...map.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
const fileList = (e) => [...e.files].sort();

function table(rows, head, render) {
  const lines = [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const [key, e] of rows) lines.push(render(key, e));
  return lines.join('\n');
}

const colourRows = sortMap(colors);
const gradientRows = sortMap(gradients);
const glowRows = sortMap(glowShadows);
const radiusRows = sortMap(radii);
const fsRows = sortMap(fontSizes);
const fwRows = sortMap(fontWeights);
const dashedRows = sortMap(dashed);

const totalColourUses = colourRows.reduce((n, [, e]) => n + e.count, 0);
const hardColourUses = colourRows.reduce((n, [k, e]) => n + (k.includes('@') ? e.count : e.count), 0);

const TOKEN_FILE = 'public/tg/tokens.css';
const inTokens = (e) => e.files.has(TOKEN_FILE);
const splitUses = (rows) => {
  let inside = 0;
  let outside = 0;
  let outsideUnique = 0;
  for (const [, e] of rows) {
    if (inTokens(e)) inside += e.count;
    else { outside += e.count; outsideUnique++; }
  }
  return { inside, outside, outsideUnique };
};

const label = /audit-after/.test(OUT_MD) ? 'after' : 'before';
const sections = [];
sections.push(`# Design-system audit — ${label}`);
sections.push('');
sections.push(`Generated by \`scripts/audit-styles.js\` over \`public/**/*.css\`, CSS in JS and \`<style>\` blocks.`);
sections.push(`Report only: no file was modified.`);
sections.push('');
sections.push(`## Totals`);
sections.push('');
sections.push(`| Metric | Count |`);
sections.push(`|---|---|`);
sections.push(`| unique colour values | ${colourRows.length} |`);
sections.push(`| colour declarations | ${totalColourUses} |`);
sections.push(`| unique gradients | ${gradientRows.length} |`);
sections.push(`| gradient declarations | ${gradientRows.reduce((n, [, e]) => n + e.count, 0)} |`);
sections.push(`| unique coloured shadows / glows | ${glowRows.length} |`);
sections.push(`| glow declarations | ${glowRows.reduce((n, [, e]) => n + e.count, 0)} |`);
sections.push(`| unique radii | ${radiusRows.length} |`);
sections.push(`| unique font sizes | ${fsRows.length} |`);
sections.push(`| unique font weights | ${fwRows.length} |`);
sections.push(`| dashed-border declarations | ${dashedRows.reduce((n, [, e]) => n + e.count, 0)} |`);
sections.push('');
sections.push(`### Where the vocabulary lives`);
sections.push('');
sections.push(`Literal declarations recorded in \`${TOKEN_FILE}\` (the single allowed value source) versus everywhere else, and declarations that already read a token.`);
sections.push('');
sections.push(`| Metric | Literal in \`tokens.css\` | Literal elsewhere (declarations / values) | Token references |`);
sections.push(`|---|---|---|---|`);
const conc = (name, rows, tokenRows) => {
  const s = splitUses(rows);
  sections.push(`| ${name} | ${s.inside} | ${s.outside} / ${s.outsideUnique} | ${tokenRows ? [...tokenRows.values()].reduce((n, e) => n + e.count, 0) : 0} |`);
};
conc('colour declarations', colourRows, null);
conc('gradient declarations', gradientRows, null);
conc('glow declarations', glowRows, null);
conc('radius declarations', radiusRows, radiusTokens);
conc('font-size declarations', fsRows, sizeTokens);
conc('font-weight declarations', fwRows, weightTokens);
sections.push('');
sections.push(`## 1. Colours`);
sections.push('');
sections.push(`Normalised to \`#rrggbb\` or \`#rrggbb@alpha\`.`);
sections.push('');
sections.push(table(colourRows, ['Colour', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 2. Gradients`);
sections.push('');
sections.push(table(gradientRows, ['Gradient', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 3. Coloured shadows / glows`);
sections.push('');
sections.push(table(glowRows, ['Shadow', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 4. Radii`);
sections.push('');
sections.push(table(radiusRows, ['Value', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 5. Font sizes`);
sections.push('');
sections.push(table(fsRows, ['Value', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 6. Font weights`);
sections.push('');
sections.push(table(fwRows, ['Value', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## 7. Dashed borders`);
sections.push('');
if (dashedRows.length) sections.push(table(dashedRows, ['Declaration', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
else sections.push('_None._');
sections.push('');
sections.push(`## 8. Runtime colours in JS (not stylesheets)`);
sections.push('');
sections.push(`Canvas / generated-image / map colours cannot read CSS variables. Reported for completeness; excluded from \`lint-theme\`.`);
sections.push('');
sections.push(table(sortMap(runtime), ['Colour', 'Uses', 'Files'], (k, e) => `| \`${k}\` | ${e.count} | ${fileList(e).map((f) => '`' + f + '`').join('<br>')} |`));
sections.push('');
sections.push(`## Files scanned`);
sections.push('');
for (const { rel } of sources()) sections.push(`- \`${rel}\``);
sections.push('');

fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
fs.writeFileSync(OUT_MD, sections.join('\n'), 'utf8');
if (OUT_JSON) {
  const dump = (map) => sortMap(map).map(([value, e]) => ({ value, count: e.count, files: fileList(e) }));
  fs.writeFileSync(OUT_JSON, JSON.stringify({
    totals: {
      colours: colourRows.length,
      colourUses: totalColourUses,
      gradients: gradientRows.length,
      glows: glowRows.length,
      radii: radiusRows.length,
      fontSizes: fsRows.length,
      fontWeights: fwRows.length,
      dashed: dashedRows.reduce((n, [, e]) => n + e.count, 0),
    },
    colours: dump(colors), gradients: dump(gradients), glows: dump(glowShadows),
    radii: dump(radii), fontSizes: dump(fontSizes), fontWeights: dump(fontWeights), dashed: dump(dashed),
    runtime: dump(runtime),
  }, null, 2), 'utf8');
}
console.log(`wrote ${path.relative(ROOT, OUT_MD)}`);
console.log(`colours ${colourRows.length} (${totalColourUses} uses) · gradients ${gradientRows.length} · glows ${glowRows.length} · radii ${radiusRows.length} · font-sizes ${fsRows.length} · weights ${fwRows.length} · dashed ${dashedRows.reduce((n, [, e]) => n + e.count, 0)}`);
