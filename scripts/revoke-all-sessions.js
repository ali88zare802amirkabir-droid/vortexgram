#!/usr/bin/env node
// scripts/revoke-all-sessions.js — Admin script to revoke all user sessions
// Usage: node scripts/revoke-all-sessions.js [username]
//   - No args: revoke ALL sessions for ALL users
//   - With username: revoke only that user's sessions

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'db.json');

if (!fs.existsSync(DB_FILE)) {
  console.error('DB file not found:', DB_FILE);
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
const sessions = db.sessions || {};
const targetUser = process.argv[2];

let revoked = 0;
for (const token of Object.keys(sessions)) {
  const rec = sessions[token];
  if (!rec) continue;
  if (targetUser && rec.username !== targetUser) continue;
  delete sessions[token];
  revoked++;
}

db.sessions = sessions;
fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
console.log(`Revoked ${revoked} session(s)${targetUser ? ' for ' + targetUser : ''}.`);
console.log('Sessions file updated:', DB_FILE);
