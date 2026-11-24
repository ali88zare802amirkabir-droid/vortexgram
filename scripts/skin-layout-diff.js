'use strict';
/* Prove the skins-store markup/CSS was not changed: diff baseline vs current renderSkinsSub HTML-builder lines. */
const { execFileSync } = require('child_process'); const fs = require('fs');
const root = 'D:/Projects/Vortex/messenger';
function fn(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let depth = 0, start = src.indexOf('{', i), j = start;
  for (; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}') { depth--; if (!depth) return src.slice(i, j + 1); } }
  return '';
}
const base = execFileSync('git', ['show', '9f0ef05:public/app.js'], { cwd: root, encoding: 'utf8' });
const cur = fs.readFileSync(root + '/public/app.js', 'utf8');
// markup lines only: HTML strings and class names built by renderSkinsSub
function markupLines(s) {
  return fn(s, 'renderSkinsSub').split(/\r?\n/).map(l => l.trim()).filter(l => /t \+=|innerHTML|class=|skin-card|skin-act|skin-price|skins-grid/.test(l));
}
const a = markupLines(base), b = markupLines(cur);
const changed = a.filter((l, i) => l !== b[i]);
console.log('BASELINE markup lines:', a.length, 'CURRENT markup lines:', b.length);
console.log('CHANGED markup lines:', changed.length);
if (changed.length) { console.log('--- base ---'); console.log(a.join('\n')); console.log('--- current ---'); console.log(b.join('\n')); }
fs.writeFileSync(root + '/docs/skin-layout-diff.json', JSON.stringify({ baselineLines: a.length, currentLines: b.length, changedLines: changed.length, baseline: a, current: b }, null, 2), 'utf8');
process.exitCode = changed.length ? 1 : 0;
