'use strict';
// Creates the deliverable ZIP with explicit Deflate level 9 (no .NET Optimal ambiguity).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'VortexGram_Telegram_Interface_Final.zip');

const files = [];
const add = (rel) => files.push({ rel, full: path.join(root, rel) });
add('artifacts/FINAL_REPORT.md');
add('docs/entity-redesign-plan.md');
add('docs/group-management-phase.md');
add('docs/cleanup-report.md');
add('docs/telegram-reference-checklist.md');
add('docs/visual-comparison-report.md');
add('docs/user-info-backend-support.md');
add('docs/user-info-completion-report.md');
for (const f of ['shell-desktop.png','shell-mobile.png','user-info-desktop.png','user-info-mobile.png','group-info-desktop.png','group-info-mobile.png','channel-info-desktop.png','channel-info-mobile.png','bot-info-desktop.png','bot-info-mobile.png']) add('design-reference/original/'+f);
for (const f of ['user', 'group', 'channel', 'bot']) {
  for (const v of ['desktop', 'mobile']) {
    for (const n of ['information', 'editing']) add(`artifacts/screenshots/${f}/${f}-${n}-${v}.png`);
  }
}


for (const n of ['avatar-gallery','mute-sheet','contact-editor','contact-actions','media-tabs','self-destruct-sheet','profile-qr']) {
  for (const v of ['desktop','mobile']) add(`artifacts/screenshots/user/${n}-${v}.png`);
}

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c;
    }
  }
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
const dosTime = (d) => ((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF;
const dosDate = (d) => (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;

const locals = [], centrals = [];
let offset = 0;
for (const f of files) {
  const data = fs.readFileSync(f.full);
  const st = fs.statSync(f.full);
  const comp = zlib.deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const name = Buffer.from(f.rel, 'utf8');
  const time = dosTime(st.mtime), date = dosDate(st.mtime);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034B50, 0);
  local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  locals.push(local, name, comp);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014B50, 0);
  central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10);
  central.writeUInt16LE(time, 12); central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt16LE(0, 30); central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34); central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38); central.writeUInt32LE(offset, 42);
  centrals.push(central, name);

  offset += local.length + name.length + comp.length;
}

const cdSize = centrals.reduce((sum, b) => sum + b.length, 0);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054B50, 0);
eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
eocd.writeUInt16LE(0, 20);

fs.writeFileSync(out, Buffer.concat([...locals, ...centrals, eocd]));
console.log(`ZIP built: ${out}`);
console.log(`entries=${files.length} bytes=${fs.statSync(out).size} deflate=level9`);
