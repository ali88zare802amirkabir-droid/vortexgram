'use strict';
/* Execute every verification command and record exact command + output. */
const fs=require('fs'),path=require('path');const {spawnSync}=require('child_process');
const root=path.resolve(__dirname,'..');
const log=path.join(root,'artifacts','final-verification.log');
const suites=[
 'node scripts/test-telegram-native.js',
 'node scripts/test-profile-edit.js',
 'node scripts/test-entity-info.js',
 'node scripts/test-group-management.js',
 'node scripts/test-bot-info.js',
 'node scripts/test-user-avatar-gallery.js',
 'node scripts/test-user-mute.js',
 'node scripts/test-user-contact-details.js',
 'node scripts/test-user-actions.js',
 'node scripts/test-user-media-tabs.js',
 'node scripts/test-user-self-destruct.js',
 'node scripts/test-user-qr.js',
 'node scripts/test-polish-phase0.js',
 'node scripts/test-polish-phase1.js',
 'node scripts/test-polish-phase2.js',
 'node scripts/test-polish-phase3.js',
 'node scripts/test-polish-phase4.js',
 'node scripts/test-polish-phase5.js',
 'node scripts/test-polish-phase6.js',
 'node scripts/test-polish-phase7.js',
 'node scripts/test-sw-update.js',
 'node scripts/test-sw-version.js',
 'node scripts/measure-final-ui.js 3466',
 'node scripts/measure-tg-geometry.js 3467',
 'node node_modules/eslint/bin/eslint.js .',
 'node --check public/tg/user-info.js',
 'node --check public/tg/group-info.js',
 'node --check public/tg/bot-info.js',
 'node --check scripts/measure-final-ui.js',
 'node --check scripts/measure-tg-geometry.js',
 'node --check scripts/capture-geometry-audit.js',
 'python scripts/check-public-encoding.py'
];
let lines=['FINAL VERIFICATION ' + new Date().toISOString(),''];
for(const cmd of suites){
  const r=spawnSync(cmd,{cwd:root,shell:true,encoding:'utf8',maxBuffer:64*1024*1024});
  const out=((r.stdout||'')+(r.stderr||'')).trim();
  lines.push('===== '+cmd+' =====');
  lines.push('exit='+r.status);
  lines.push(out||'(no output)');
  lines.push('');
  const summary=(out.split(/\r?\n/).filter(x=>/SUMMARY|FAIL_COUNT|problems|error/i.test(x)).slice(-3).join(' | '))||`exit=${r.status}`;
  console.log(cmd.split(' ').slice(-1)[0]+' => '+summary.slice(0,180));
}
fs.writeFileSync(log,lines.join('\n'),'utf8');
console.log('LOG',log);
