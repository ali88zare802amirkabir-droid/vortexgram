// VORTEXGRAM — entitlement layer tests.
// Run: node --test tests/entitlements.test.js
//
// Covers both modes of server/entitlements.js:
//   * unit: PREMIUM_FOR_ALL defaults to true, false restores legacy isPremium
//   * spawned server, default (premium-for-all): a free account receives the
//     full entitlement set and the formerly premium-gated limits/features work
//   * spawned server, PREMIUM_FOR_ALL=false: free vs premium accounts keep the
//     legacy limits (bio 70/200, group cap 2/10, msg 700/4000, skins, emoji
//     status) and an admin premium flip updates the user's entitlements.

const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 41998;
const ent = require(path.join(ROOT, 'server', 'entitlements'));

const ENTRY_KEYS = [
  'uploadMB', 'bioMax', 'ownedGroupsMax', 'msgMax', 'pinnedChatsMax', 'foldersMax',
  'reactionsPerMsg', 'customEmoji', 'nameColor', 'profileColor', 'emojiStatus',
  'allSkinsUnlocked', 'aiDailyBoost',
];

test('entitlements: default is premium-for-all; PREMIUM_FOR_ALL=false restores legacy tiers', () => {
  assert.strictEqual(ent.premiumForAll({}), true, 'missing env defaults to true');
  assert.strictEqual(ent.premiumForAll({ PREMIUM_FOR_ALL: '' }), true, 'empty env defaults to true');
  assert.strictEqual(ent.premiumForAll({ PREMIUM_FOR_ALL: 'true' }), true);
  assert.strictEqual(ent.premiumForAll({ PREMIUM_FOR_ALL: 'false' }), false);
  assert.strictEqual(ent.premiumForAll({ PREMIUM_FOR_ALL: '0' }), false);
  assert.strictEqual(ent.premiumForAll({ PREMIUM_FOR_ALL: 'off' }), false);

  for (const k of ENTRY_KEYS) {
    assert.ok(Object.prototype.hasOwnProperty.call(ent.FREE_ENTITLEMENTS, k), 'free has ' + k);
    assert.ok(Object.prototype.hasOwnProperty.call(ent.PREMIUM_ENTITLEMENTS, k), 'premium has ' + k);
  }

  const freeUser = { username: 'free', isPremium: false };
  const premiumUser = { username: 'paid', isPremium: true };

  // Default mode: everyone gets the full set.
  assert.deepStrictEqual(ent.getEntitlements(freeUser, {}), ent.PREMIUM_ENTITLEMENTS);
  const fresh = ent.getEntitlements(freeUser, {});
  fresh.uploadMB = 1;
  assert.strictEqual(ent.PREMIUM_ENTITLEMENTS.uploadMB, 100, 'returned object is a copy');

  // Legacy mode: only isPremium users get premium entitlements.
  const legacy = { PREMIUM_FOR_ALL: 'false' };
  assert.deepStrictEqual(ent.getEntitlements(freeUser, legacy), ent.FREE_ENTITLEMENTS);
  assert.deepStrictEqual(ent.getEntitlements(premiumUser, legacy), ent.PREMIUM_ENTITLEMENTS);
  assert.strictEqual(ent.getEntitlements(freeUser, legacy).uploadMB, 30);
  assert.strictEqual(ent.getEntitlements(freeUser, legacy).bioMax, 70);
  assert.strictEqual(ent.getEntitlements(freeUser, legacy).ownedGroupsMax, 2);
  assert.strictEqual(ent.getEntitlements(freeUser, legacy).msgMax, 700);
  assert.strictEqual(ent.getEntitlements(freeUser, legacy).allSkinsUnlocked, false);

  assert.strictEqual(ent.maxUploadMB(), 100, 'multer ceiling is the premium upload cap');
});

function legacyHash(pw, salt) {
  return crypto.createHash('sha256').update(salt + ':' + pw).digest('hex');
}

function seedDb(dir, extra) {
  const db = {
    users: [
      { username: 'alice', displayName: 'Alice', salt: 'aa', passHash: legacyHash('alicepw', 'aa') },
      { username: 'bob', displayName: 'Bob', isPremium: true, salt: 'bb', passHash: legacyHash('bobpw', 'bb') },
      { username: 'root', displayName: 'Root', isAdmin: true, salt: 'rr', passHash: legacyHash('rootpw', 'rr') },
    ],
    // ۱۲ گروه مشترک (مالک bob) تا تست سقفِ «چت‌های سنجاق‌شده» اتاق کافی داشته باشد؛
    // این‌ها در شمارش «گروه‌های ساخته‌شده» ی alice حساب نمی‌شوند.
    groups: Array.from({ length: 12 }, (_, i) => ({
      id: 's' + i, type: 'group', name: 'Shared ' + i, owner: 'bob',
      members: [{ username: 'bob', role: 'owner' }, { username: 'alice', role: 'member' }],
      createdAt: Date.now(), avatar: null,
    })),
    messages: { 'dm:alice|bob': [] },
    pinned: {},
    scheduled: [],
    renameRequests: [],
    messageDeletions: [],
    sessions: {
      tokenAlice: { username: 'alice', exp: Date.now() + 3600000 },
      tokenBob: { username: 'bob', exp: Date.now() + 3600000 },
      tokenRoot: { username: 'root', exp: Date.now() + 3600000 },
    },
  };
  if (extra && typeof extra === 'object') Object.assign(db, extra);
  const file = path.join(dir, 'db.json');
  fs.writeFileSync(file, JSON.stringify(db));
  return file;
}

function startServer(env) {
  return spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: {
      ...process.env,
      DATABASE_URL: '', NODE_ENV: 'development', GROQ_API_KEYS_STR: '',
      ALLOW_DEV_OTP: '1', VX_HIDE_CODE: '0', VX_DISABLE_PHONE_AUTH: '0',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function waitForBanner(child, port) {
  return new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('server boot timeout')), 15000);
    let acc = '';
    child.stdout.on('data', (d) => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + port)) { clearTimeout(to); resolve(); } });
    child.stderr.on('data', () => {});
    child.on('exit', (c) => { clearTimeout(to); reject(new Error('server exited early ' + c)); });
    child.on('error', (e) => { clearTimeout(to); reject(e); });
  });
}

async function api(base, method, pathname, token, body) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pathname, {
    method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, d };
}

function wsOpen(token) {
  const { WebSocket } = require('ws');
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:' + PORT, { origin: 'http://127.0.0.1:' + PORT });
    const inbox = [];
    const waiters = [];
    ws.on('message', (raw) => {
      let d = null;
      try { d = JSON.parse(raw.toString()); } catch (e) { return; }
      for (let i = 0; i < waiters.length; i++) { if (waiters[i](d)) { waiters.splice(i, 1); i--; return; } }
      inbox.push(d);
    });
    const waitFor = (match, timeout = 5000) => new Promise((res, rej) => {
      const idx = inbox.findIndex(match);
      if (idx >= 0) return res(inbox.splice(idx, 1)[0]);
      const to = setTimeout(() => rej(new Error('ws wait timeout')), timeout);
      waiters.push((d) => { if (match(d)) { clearTimeout(to); res(d); return true; } return false; });
    });
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'auth', token })); resolve({ ws, waitFor, inbox }); });
    ws.on('error', reject);
  });
}

async function sendMessageAndRead(wsConn, username, content) {
  const msg = await sendAndGetMessage(wsConn, username, content);
  return msg.content;
}

async function sendAndGetMessage(wsConn, username, content) {
  await wsConn.waitFor((d) => d.type === 'ready');
  const roomId = 'dm:alice|bob';
  wsConn.ws.send(JSON.stringify({ type: 'message', roomId, kind: 'text', content }));
  const echo = await wsConn.waitFor((d) => d.type === 'message' && d.message && d.message.from === username && d.message.content.slice(0, 12) === content.slice(0, 12));
  return echo.message;
}

// پورت ثابت تست‌ها ممکن است از اجرای قبلی هنوز در حال آزادشدن باشد؛ صبر می‌کنیم
// تا سرور جدید با EADDRINUSE بالا نیامدن مواجه نشود.
async function waitForPortFree(port, timeoutMs = 8000) {
  const net = require('net');
  const start = Date.now();
  for (;;) {
    const inUse = await new Promise((resolve) => {
      const socket = net.connect({ port, host: '127.0.0.1' });
      let settled = false;
      const done = (value) => { if (!settled) { settled = true; socket.destroy(); resolve(value); } };
      socket.setTimeout(400);
      socket.once('connect', () => done(true));
      socket.once('error', () => done(false));
      socket.once('timeout', () => done(false));
    });
    if (!inUse) return;
    if (Date.now() - start > timeoutMs) return;
    await new Promise((r) => setTimeout(r, 150));
  }
}

async function withServer(t, env, run, extra) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-ent-'));
  const dbFile = seedDb(tmp, extra);
  await waitForPortFree(PORT);
  const child = startServer({ DB_FILE: dbFile, SESSIONS_FILE: path.join(tmp, 'sessions.json'), UPLOAD_DIR: path.join(tmp, 'uploads'), PORT: String(PORT), ...env });
  try {
    await waitForBanner(child, PORT);
    await run({ base: 'http://127.0.0.1:' + PORT });
  } finally {
    const exited = new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once('exit', resolve);
      setTimeout(resolve, 3000);
    });
    child.kill();
    await exited;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test('entitlements (server, default true): free account gets premium limits and formerly paid features', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: '' }, async ({ base }) => {
    // /api/me ships the entitlement document.
    let r = await api(base, 'GET', '/api/me', 'tokenAlice');
    assert.strictEqual(r.status, 200, 'me readable');
    assert.deepStrictEqual(r.d.me.entitlements, ent.PREMIUM_ENTITLEMENTS, 'free user receives premium entitlements');

    // Bio beyond the old 70-char free cap now succeeds.
    const longBio = 'ب'.repeat(150);
    r = await api(base, 'POST', '/api/profile/bio', 'tokenAlice', { bio: longBio });
    assert.strictEqual(r.status, 200, '150-char bio accepted for everyone');
    assert.strictEqual(r.d.me.bio.length, 150, 'bio stored');

    // Formerly paid skin unlocks without ownership.
    r = await api(base, 'POST', '/api/skin', 'tokenAlice', { skin: 'dark-rose' });
    assert.strictEqual(r.status, 200, 'paid skin applies for a free account');
    assert.strictEqual(r.d.me.activeSkin, 'dark-rose');

    // Emoji status works for a free account.
    r = await api(base, 'POST', '/api/profile/emoji-status', 'tokenAlice', { emoji: '😀' });
    assert.strictEqual(r.status, 200, 'emoji status accepted');

    // Group cap is 10 instead of the old free cap of 2.
    for (let i = 0; i < 3; i++) {
      r = await api(base, 'POST', '/api/groups', 'tokenAlice', { name: 'Team ' + i });
      assert.strictEqual(r.status, 200, 'group #' + (i + 1) + ' allowed (old free cap was 2)');
    }

    // Message length limit is 4000 instead of the old free cap of 700.
    const alice = await wsOpen('tokenAlice');
    try {
      const stored = await sendMessageAndRead(alice, 'alice', 'm'.repeat(1200));
      assert.strictEqual(stored.length, 1200, '1200-char message is not truncated');
    } finally {
      alice.ws.terminate();
    }
  });
});

test('entitlements (server, PREMIUM_FOR_ALL=false): legacy free/premium gates remain intact', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: 'false' }, async ({ base }) => {
    // Free account starts on free entitlements.
    let r = await api(base, 'GET', '/api/me', 'tokenAlice');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.d.me.entitlements, ent.FREE_ENTITLEMENTS, 'free user gets free entitlements');

    // Bio: 150 rejected, 70 accepted.
    r = await api(base, 'POST', '/api/profile/bio', 'tokenAlice', { bio: 'x'.repeat(150) });
    assert.strictEqual(r.status, 400, 'free bio over 70 rejected');
    r = await api(base, 'POST', '/api/profile/bio', 'tokenAlice', { bio: 'x'.repeat(70) });
    assert.strictEqual(r.status, 200, 'free bio at 70 accepted');

    // Skins: paid locked, free skin allowed.
    r = await api(base, 'POST', '/api/skin', 'tokenAlice', { skin: 'dark-rose' });
    assert.strictEqual(r.status, 403, 'paid skin locked for free account in legacy mode');
    r = await api(base, 'POST', '/api/skin', 'tokenAlice', { skin: 'ios' });
    assert.strictEqual(r.status, 200, 'free skin allowed');

    // وضعیت ایموجی: در فاز ۱ قفل جدیدی اضافه نشده تا رفتار legacy تغییر نکند.
    r = await api(base, 'POST', '/api/profile/emoji-status', 'tokenAlice', { emoji: '😀' });
    assert.strictEqual(r.status, 200, 'emoji status keeps working for a free account in legacy mode');
    assert.strictEqual(r.d.me.entitlements.emojiStatus, false, 'entitlement flag itself stays false');

    // Group cap: 2 allowed, 3rd rejected.
    for (let i = 0; i < 2; i++) {
      r = await api(base, 'POST', '/api/groups', 'tokenAlice', { name: 'Free ' + i });
      assert.strictEqual(r.status, 200, 'free group #' + (i + 1));
    }
    r = await api(base, 'POST', '/api/groups', 'tokenAlice', { name: 'Free 3' });
    assert.strictEqual(r.status, 403, 'third group rejected for free account');

    // Message length: free user truncated to 700.
    const alice = await wsOpen('tokenAlice');
    try {
      const stored = await sendMessageAndRead(alice, 'alice', 'f'.repeat(1200));
      assert.strictEqual(stored.length, 700, 'free message truncated to 700');
    } finally {
      alice.ws.terminate();
    }

    // Premium account keeps premium entitlements + gates.
    r = await api(base, 'GET', '/api/me', 'tokenBob');
    assert.deepStrictEqual(r.d.me.entitlements, ent.PREMIUM_ENTITLEMENTS, 'premium user gets premium entitlements');
    r = await api(base, 'POST', '/api/profile/bio', 'tokenBob', { bio: 'y'.repeat(150) });
    assert.strictEqual(r.status, 200, 'premium bio 150 accepted');
    r = await api(base, 'POST', '/api/skin', 'tokenBob', { skin: 'dark-rose' });
    assert.strictEqual(r.status, 200, 'premium paid skin allowed');
    const bob = await wsOpen('tokenBob');
    try {
      const stored = await sendMessageAndRead(bob, 'bob', 'p'.repeat(1200));
      assert.strictEqual(stored.length, 1200, 'premium message keeps 1200 chars');
    } finally {
      bob.ws.terminate();
    }

    // Admin premium flip immediately changes the user's entitlement payload.
    r = await api(base, 'POST', '/api/admin/premium', 'tokenRoot', { username: 'alice', isPremium: true });
    assert.strictEqual(r.status, 200, 'admin flip ok');
    assert.deepStrictEqual(r.d.user.entitlements, ent.PREMIUM_ENTITLEMENTS, 'flipped user payload has premium entitlements');
    r = await api(base, 'GET', '/api/me', 'tokenAlice');
    assert.deepStrictEqual(r.d.me.entitlements, ent.PREMIUM_ENTITLEMENTS, 'alice /api/me reflects new entitlements');
    r = await api(base, 'POST', '/api/skin', 'tokenAlice', { skin: 'matrix' });
    assert.strictEqual(r.status, 200, 'newly premium alice can apply paid skin');
  });
});

// واکنش‌های هم‌زمانِ یک کاربر روی یک پیام (۱ در رایگان، ۳ با پرمیوم).
function mineReactions(reactions, username) {
  return Object.keys(reactions || {})
    .filter((k) => Array.isArray(reactions[k]) && reactions[k].includes(username))
    .sort();
}

test('folders: server-synced per account, sanitized, capped by entitlements', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: '' }, async ({ base }) => {
    let r = await api(base, 'GET', '/api/folders', 'tokenAlice');
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.d.folders, [], 'starts empty');
    assert.strictEqual(r.d.foldersMax, 10);

    r = await api(base, 'POST', '/api/folders', 'tokenAlice', {
      folders: [
        { id: 'f1', name: '  کاری  ', chats: ['dm:alice|bob', 42, ''] },
        { name: 'بدون آیدی', chats: [] },
      ],
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.folders.length, 2);
    assert.strictEqual(r.d.folders[0].name, 'کاری', 'name trimmed');
    assert.deepStrictEqual(r.d.folders[0].chats, ['dm:alice|bob'], 'non-string / empty chat ids dropped');
    assert.ok(r.d.folders[1].id, 'id generated when missing');

    r = await api(base, 'GET', '/api/folders', 'tokenAlice');
    assert.strictEqual(r.d.folders.length, 2, 'persisted for the owner');
    r = await api(base, 'GET', '/api/folders', 'tokenBob');
    assert.deepStrictEqual(r.d.folders, [], 'other accounts do not see them');

    const many = Array.from({ length: 11 }, (_, i) => ({ id: 'x' + i, name: 'F' + i, chats: [] }));
    r = await api(base, 'POST', '/api/folders', 'tokenAlice', { folders: many });
    assert.strictEqual(r.status, 403, 'eleventh folder rejected');
    assert.strictEqual(r.d.foldersMax, 10);
  });
});

test('folders (legacy mode): no new cap is applied, the tier is still reported', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: 'false' }, async ({ base }) => {
    const five = Array.from({ length: 5 }, (_, i) => ({ id: 'a' + i, name: 'A' + i, chats: [] }));
    let r = await api(base, 'POST', '/api/folders', 'tokenAlice', { folders: five });
    assert.strictEqual(r.status, 200, 'five folders allowed for a free account');
    assert.strictEqual(r.d.foldersMax, 5, 'legacy free tier is still reported as 5');
    const twelve = Array.from({ length: 12 }, (_, i) => ({ id: 'a' + i, name: 'A' + i, chats: [] }));
    r = await api(base, 'POST', '/api/folders', 'tokenAlice', { folders: twelve });
    assert.strictEqual(r.status, 200, 'legacy mode does not close the formerly unlimited folder list');

    r = await api(base, 'POST', '/api/folders', 'tokenBob', { folders: twelve });
    assert.strictEqual(r.status, 200, 'premium legacy account also keeps its old freedom');
    assert.strictEqual(r.d.foldersMax, 10);
  });
});

test('folders: an over-cap list is grandfathered — it can shrink but not grow', async (t) => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ id: 'old' + i, name: 'Old' + i, chats: [] }));
  await withServer(t, { PREMIUM_FOR_ALL: '' }, async ({ base }) => {
    let r = await api(base, 'GET', '/api/folders', 'tokenAlice');
    assert.strictEqual(r.d.folders.length, 12, 'seeded over-cap list is still readable');

    r = await api(base, 'POST', '/api/folders', 'tokenAlice', { folders: twelve.slice(0, 11) });
    assert.strictEqual(r.status, 200, 'shrinking an over-cap list is allowed');
    assert.strictEqual(r.d.folders.length, 11);

    r = await api(base, 'POST', '/api/folders', 'tokenAlice', { folders: twelve.concat([{ id: 'new', name: 'New', chats: [] }]) });
    assert.strictEqual(r.status, 403, 'growth beyond the effective limit is rejected');
    assert.strictEqual(r.d.foldersMax, 11, 'the message names the effective limit');
  }, { userFolders: { alice: twelve } });
});

test('entitlements (server, default true): three simultaneous reactions, a fourth makes room', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: '' }, async ({ base }) => {
    const alice = await wsOpen('tokenAlice');
    try {
      const m = await sendAndGetMessage(alice, 'alice', 'multi-reaction target');
      const roomId = 'dm:alice|bob';
      let r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '👍' });
      assert.strictEqual(r.status, 200);
      r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '❤️' });
      assert.strictEqual(r.status, 200);
      r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '🔥' });
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(mineReactions(r.d.reactions, 'alice'), ['❤️', '🔥', '👍'].sort(), 'three reactions kept at once');

      r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '😂' });
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(mineReactions(r.d.reactions, 'alice'), ['😂', '❤️', '🔥'].sort(), 'fourth reaction replaces one of the previous ones');

      // زدنِ همان ایموجی، فقط همان را برمی‌دارد.
      r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '😂' });
      assert.deepStrictEqual(mineReactions(r.d.reactions, 'alice'), ['❤️', '🔥'].sort(), 'same emoji toggles off, others stay');
    } finally {
      alice.ws.terminate();
    }
  });
});

test('entitlements (server, default true): pinned chats cap is 10 for everyone', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: '' }, async ({ base }) => {
    const rooms = ['dm:alice|bob', ...Array.from({ length: 12 }, (_, i) => 'group:s' + i)];
    for (let i = 0; i < 10; i++) {
      // مسیر واقعی رابط کاربری (key/value) و مسیر بدنهٔ گروهی، هر دو باید بشمارند.
      const payload = i % 2 ? { roomId: rooms[i], pinned: true } : { roomId: rooms[i], key: 'pinned', value: true };
      const r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', payload);
      assert.strictEqual(r.status, 200, 'pin #' + (i + 1) + ' allowed');
    }
    let r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: rooms[10], key: 'pinned', value: true });
    assert.strictEqual(r.status, 403, 'eleventh pin rejected on the key/value path');
    assert.strictEqual(r.d.pinnedChatsMax, 10, 'the error names the real cap');
    r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: rooms[10], pinned: true });
    assert.strictEqual(r.status, 403, 'eleventh pin rejected on the bulk path too');

    // برداشتن یک سنجاق، جای خالی می‌سازد.
    r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: rooms[0], pinned: false });
    assert.strictEqual(r.status, 200);
    r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: rooms[10], pinned: true });
    assert.strictEqual(r.status, 200, 'pin succeeds after one is unpinned');
  });
});

test('entitlements (PREMIUM_FOR_ALL=false): legacy keeps its old reaction rule and has no new pin cap', async (t) => {
  await withServer(t, { PREMIUM_FOR_ALL: 'false' }, async ({ base }) => {
    const alice = await wsOpen('tokenAlice');
    let m;
    try {
      m = await sendAndGetMessage(alice, 'alice', 'legacy reaction target');
      const roomId = 'dm:alice|bob';
      let r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '👍' });
      assert.strictEqual(r.status, 200);
      r = await api(base, 'POST', '/api/reactions', 'tokenAlice', { roomId, msgId: m.id, emoji: '❤️' });
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(mineReactions(r.d.reactions, 'alice'), ['❤️'], 'free tier keeps a single reaction (old behaviour)');
      r = await api(base, 'POST', '/api/reactions', 'tokenBob', { roomId, msgId: m.id, emoji: '👍' });
      assert.strictEqual(r.status, 200);
      r = await api(base, 'POST', '/api/reactions', 'tokenBob', { roomId, msgId: m.id, emoji: '❤️' });
      assert.strictEqual(r.status, 200);
      r = await api(base, 'POST', '/api/reactions', 'tokenBob', { roomId, msgId: m.id, emoji: '🔥' });
      assert.strictEqual(r.status, 200);
      assert.deepStrictEqual(mineReactions(r.d.reactions, 'bob'), ['❤️', '🔥', '👍'].sort(), 'premium tier keeps three');
    } finally {
      alice.ws.terminate();
    }

    // سنجاق چت و پیامِ سنجاق‌شدهٔ شخصی دو چیز جدا هستند و هیچ سقف تازه‌ای ندارند.
    const rooms = ['dm:alice|bob', ...Array.from({ length: 12 }, (_, i) => 'group:s' + i)];
    for (let i = 0; i < 12; i++) {
      const payload = i % 2 ? { roomId: rooms[i], pinned: true } : { roomId: rooms[i], key: 'pinned', value: true };
      const r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', payload);
      assert.strictEqual(r.status, 200, 'legacy pin #' + (i + 1) + ' is not capped');
    }

    let r = await api(base, 'POST', '/api/pin', 'tokenAlice', { roomId: 'dm:alice|bob', msgId: m.id, scope: 'personal' });
    assert.strictEqual(r.status, 200, 'personal message pin works');
    assert.deepStrictEqual(r.d.ids, [m.id]);

    r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: 'dm:alice|bob', key: 'pinned', value: true });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.state.pinned, true, 'chat pin is a boolean');
    assert.deepStrictEqual(r.d.state.pinnedMsgs, [m.id], 'pinning the chat does not overwrite the personal message pin');

    r = await api(base, 'POST', '/api/chats/state', 'tokenAlice', { roomId: 'dm:alice|bob', key: 'pinned', value: false });
    assert.strictEqual(r.d.state.pinned, false);
    assert.deepStrictEqual(r.d.state.pinnedMsgs, [m.id], 'unpinning the chat keeps the message pin');

    // دادهٔ قدیمی: آرایه در `pinned` یعنی پیام‌های سنجاق‌شدهٔ شخصی، نه چتِ سنجاق‌شده.
    r = await api(base, 'POST', '/api/chats/state', 'tokenBob', { roomId: 'dm:alice|bob', key: 'pinned', value: true });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.d.state.pinnedMsgs, ['legacy-1'], 'legacy array is migrated to pinnedMsgs');
    assert.strictEqual(r.d.state.pinned, true);
  }, { chatState: { bob: { 'dm:alice|bob': { pinned: ['legacy-1'] } } } });
});
