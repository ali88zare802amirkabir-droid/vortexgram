'use strict';
// Final archive for the polish pass: changed SOURCE + tests + docs + screenshots.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'VortexGram_Telegram_Interface_Final.zip');
const seen = new Set(), files = [];
function add(rel) {
  const full = path.join(root, rel);
  if (!seen.has(rel) && fs.existsSync(full) && fs.statSync(full).isFile()) { seen.add(rel); files.push({ rel, full }); }
}
for (const f of [
  'public/app.js','public/style.css','public/shell.css','public/components.css','public/icons.js',
  'public/tg/user-info.js','public/tg/group-info.js','public/tg/bot-info.js','public/tg/folder-flyout.js',
  'public/tg/telegram-native.css','public/tg/tg-geometry.css','public/tg/glass.css','public/qr.js','public/index.html','public/sw.js',
  'public/group-settings.js','public/group-settings.css',
  'public/components/AvatarUploader.js','public/components/GroupManagementPanel.js',
  'server.js'
]) add(f);
for (const f of fs.readdirSync(path.join(root, 'scripts')).filter(x => /^(test-polish-phase|test-user-|verify-media-ui|verify-final-panels|capture-polish|capture-final-ui-audit|capture-geometry-audit|capture-info-fixes|capture-group-fixes|measure-final-ui|measure-tg-geometry|build-geometry-comparisons|build-screenshot-manifest|run-final-verification|test-telegram-native|test-sw-)/.test(x))) add('scripts/' + f);
for (const f of [
  'docs/polish-report.md','docs/user-info-backend-support.md','docs/user-info-completion-report.md',
  'docs/visual-comparison-report.md','docs/telegram-reference-checklist.md','docs/info-panel-spec.md',
  'docs/telegram-desktop-geometry-spec.md',
  'artifacts/FINAL_REPORT.md','artifacts/TELEGRAM_GEOMETRY_FINAL_REPORT.md',
  'artifacts/final-ui-measurements.json','artifacts/tg-geometry-measurements.json',
  'artifacts/final-verification.log','artifacts/screenshots/final-ui-audit/manifest.json',
  'artifacts/screenshots/info-fixes/results.json',
  'artifacts/screenshots/group-fixes/results.json',
  'design-reference/telegram-official/td_laptop.png'
]) add(f);
for (const dir of ['artifacts/telegram-geometry-comparison','artifacts/screenshots/info-fixes','artifacts/screenshots/group-fixes','artifacts/screenshots/media','artifacts/screenshots/final-pass']) {
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const rel = path.relative(root, path.join(d, e.name)).replace(/\\/g, '/');
    if (e.isDirectory()) walk(path.join(d, e.name)); else add(rel);
  } };
  walk(path.join(root, dir));
}
// Compact screenshots: one WebP per unique PNG, mapped by hash in map.json.
add('artifacts/screenshots/optimized/map.json');
for (const f of fs.readdirSync(path.join(root, 'artifacts', 'screenshots', 'optimized'))) {
  if (f.endsWith('.webp')) add('artifacts/screenshots/optimized/' + f);
}

let table = null;
function crc32(buf) {
  if (!table) { table = new Int32Array(256); for (let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);table[n]=c;} }
  let c=-1; for (let i=0;i<buf.length;i++) c=table[(c^buf[i])&0xFF]^(c>>>8); return (c^-1)>>>0;
}
const dt=d=>((d.getHours()<<11)|(d.getMinutes()<<5)|Math.floor(d.getSeconds()/2))&0xFFFF;
const dd=d=>(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
const locals=[],centrals=[];let off=0;
for(const f of files){
  const data=fs.readFileSync(f.full), st=fs.statSync(f.full);
  const comp=zlib.deflateRawSync(data,{level:9}), crc=crc32(data), name=Buffer.from(f.rel,'utf8');
  const time=dt(st.mtime), date=dd(st.mtime);
  const l=Buffer.alloc(30); l.writeUInt32LE(0x04034B50,0); l.writeUInt16LE(20,4); l.writeUInt16LE(0x0800,6); l.writeUInt16LE(8,8); l.writeUInt16LE(time,10); l.writeUInt16LE(date,12); l.writeUInt32LE(crc,14); l.writeUInt32LE(comp.length,18); l.writeUInt32LE(data.length,22); l.writeUInt16LE(name.length,26);
  locals.push(l,name,comp);
  const c=Buffer.alloc(46); c.writeUInt32LE(0x02014B50,0); c.writeUInt16LE(20,4); c.writeUInt16LE(20,6); c.writeUInt16LE(0x0800,8); c.writeUInt16LE(8,10); c.writeUInt16LE(time,12); c.writeUInt16LE(date,14); c.writeUInt32LE(crc,16); c.writeUInt32LE(comp.length,20); c.writeUInt32LE(data.length,24); c.writeUInt16LE(name.length,28); c.writeUInt32LE(0,38); c.writeUInt32LE(off,42);
  centrals.push(c,name); off+=l.length+name.length+comp.length;
}
const cdSize=centrals.reduce((s,b)=>s+b.length,0);
const eo=Buffer.alloc(22); eo.writeUInt32LE(0x06054B50,0); eo.writeUInt16LE(files.length,8); eo.writeUInt16LE(files.length,10); eo.writeUInt32LE(cdSize,12); eo.writeUInt32LE(off,16);
fs.writeFileSync(out,Buffer.concat([...locals,...centrals,eo]));
console.log(`ZIP built: ${out}`); console.log(`entries=${files.length} bytes=${fs.statSync(out).size} deflate=level9`);
