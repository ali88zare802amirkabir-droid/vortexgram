const { execFileSync } = require('child_process');
const fs = require('fs');
const root = 'D:/Projects/Vortex/messenger';
process.env.NODE_ENV = 'production';
try {
  const out = execFileSync(process.execPath, ['npm', 'audit', '--json'], { cwd: root, env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8', timeout: 300000 });
  fs.writeFileSync(root + '/docs/npm-audit.json', out);
  console.log('audit written');
} catch (e) {
  console.error('audit failed:', e.message);
}
