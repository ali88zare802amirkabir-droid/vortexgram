#!/usr/bin/env node
// scripts/patch-android-security.js — Idempotent Android security patcher
// Run from project root: node scripts/patch-android-security.js
// This applies security hardening to Android build artifacts.
// Since android/ is in .gitignore, run this after `npx cap sync android`.
// This is separate from patch-android.js which handles voice call native changes.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MANIFEST = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const NSC = path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml');

function patchFile(filePath, patches) {
  if (!fs.existsSync(filePath)) {
    console.log('SKIP: ' + filePath + ' not found (run npx cap sync android first)');
    return false;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;
  for (const [from, to] of patches) {
    if (content.includes(from)) {
      content = content.replace(from, to);
      changed = true;
      console.log('  patched: ' + from + ' -> ' + to);
    }
  }
  if (changed) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('  WROTE: ' + filePath);
  } else {
    console.log('  NO CHANGES needed for: ' + filePath);
  }
  return changed;
}

console.log('=== Android Security Patch ===\n');

patchFile(MANIFEST, [
  ['android:allowBackup="true"', 'android:allowBackup="false"'],
  ['android:usesCleartextTraffic="true"', 'android:usesCleartextTraffic="false"'],
]);

patchFile(NSC, [
  ['cleartextTrafficPermitted="true"', 'cleartextTrafficPermitted="false"'],
]);

console.log('\n=== Done ===');
console.log('Run this script after every `npx cap sync android` to re-apply security settings.');
console.log('For voice call native changes, run: node scripts/patch-android.js');
