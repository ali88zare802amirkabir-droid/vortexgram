'use strict';
/* Manifest for artifacts/screenshots/final-ui-audit with SHA256 and timestamps. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'..');
const dir=path.join(root,'artifacts','screenshots','final-ui-audit');
const out=path.join(dir,'manifest.json');
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.png')).sort();
const manifest=files.map(file=>{
  const full=path.join(dir,file);
  const [entity,viewport,phase]=file.replace(/\.png$/,'').split('-');
  return {file,entity,viewport,state:'default',phase,timestamp:fs.statSync(full).mtime.toISOString(),sha256:crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex')};
});
fs.writeFileSync(out,JSON.stringify({generatedAt:new Date().toISOString(),count:manifest.length,files:manifest},null,2),'utf8');
console.log('manifest',out,'count',manifest.length);
