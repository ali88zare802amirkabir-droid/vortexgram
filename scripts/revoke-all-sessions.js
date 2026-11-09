#!/usr/bin/env node
// scripts/revoke-all-sessions.js — Admin script to revoke all user sessions
// Usage: node scripts/revoke-all-sessions.js [username]
//   - No args: revoke ALL sessions for ALL users
//   - With username: revoke only that user's sessions
// Sessions are stored hashed (SHA-256 keys) in db.sessions.json (separate file).

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DB_FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'db.json');
const SESS_FILE = process.env.SESSIONS_FILE || DB_FILE.replace(/\.json$/i, '') + '.sessions.json';

function revokeIn(file) {
  if (!fs.existsSync(file)) return 0;
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return 0; }
  // Support both {sessions:{...}} and plain map formats
  const sessions = (data && typeof data === 'object' && data.sessions && typeof data.sessions === 'object') ? data.sessions : data;
  if (!sessions || typeof sessions !== 'object') return 0;
  const targetUser = process.argv[2];
  let revoked = 0;
  for (const key of Object.keys(sessions)) {
    const rec = sessions[key];
    if (!rec || typeof rec !== 'object') continue;
    if (targetUser && rec.username !== targetUser) continue;
    delete sessions[key];
    revoked++;
  }
  if (data && data.sessions && typeof data.sessions === 'object') data.sessions = sessions;
  else data = sessions;
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  return revoked;
}

let total = 0;
total += revokeIn(SESS_FILE);
total += revokeIn(DB_FILE); // legacy fallback
const target = process.argv[2];
console.log(`Revoked ${total} session(s)${target ? ' for ' + target : ''}.`);
if (fs.existsSync(SESS_FILE)) console.log('Sessions file:', SESS_FILE);
