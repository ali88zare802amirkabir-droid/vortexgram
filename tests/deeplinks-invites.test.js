// Deep links (/join, /invite, /@username, /user/username), invite-link rules
// and display-name approval enforcement. Spawned server, file backend.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 41998;

function legacyHash(pw, salt) {
  return require('crypto').createHash('sha256').update(salt + ':' + pw).digest('hex');
}

function seedDb(dir) {
  const now = Date.now();
  const db = {
    users: [
      { username: 'alice', displayName: 'Alice', salt: 'aa', passHash: legacyHash('alicepw', 'aa'), bio: 'a' },
      { username: 'bob', displayName: 'Bob', salt: 'bb', passHash: legacyHash('bobpw', 'bb'), bio: 'b' },
      { username: 'carol', displayName: 'Carol', salt: 'cc', passHash: legacyHash('carolpw', 'cc'), bio: 'c' },
      { username: 'dave', displayName: 'Dave', salt: 'dd', passHash: legacyHash('davepw', 'dd'), bio: 'd' },
      { username: 'erin', displayName: 'Erin', salt: 'ee', passHash: legacyHash('erinpw', 'ee'), bio: 'e' },
      { username: 'admin', displayName: 'Admin', isAdmin: true, salt: 'ff', passHash: legacyHash('adminpw', 'ff'), bio: 'ad' },
    ],
    groups: [{
      id: 'grp1', type: 'group', name: 'Test Group', owner: 'alice',
      members: [{ username: 'alice', role: 'owner' }],
      createdAt: now,
      inviteToken: 'perm1',
      settings: {
        inviteLinks: [
          { token: 'lnk1', name: 'active', uses: 0, maxUses: 0, approve: false, revoked: false, expiresAt: null, createdAt: now },
          { token: 'rev1', name: 'revoked', uses: 0, maxUses: 0, approve: false, revoked: true, expiresAt: null, createdAt: now },
          { token: 'exp1', name: 'expired', uses: 0, maxUses: 0, approve: false, revoked: false, expiresAt: now - 60000, createdAt: now },
          { token: 'max1', name: 'maxed', uses: 1, maxUses: 1, approve: false, revoked: false, expiresAt: null, createdAt: now },
          { token: 'once1', name: 'once', uses: 0, maxUses: 1, approve: false, revoked: false, expiresAt: null, createdAt: now },
          { token: 'appr1', name: 'approval', uses: 0, maxUses: 0, approve: true, revoked: false, expiresAt: null, createdAt: now },
        ],
      },
    }],
    messages: {},
    pinned: {}, scheduled: [], renameRequests: [], messageDeletions: [],
    sessions: {
      tokenAlice: { username: 'alice', exp: now + 3600000 },
      tokenBob: { username: 'bob', exp: now + 3600000 },
      tokenCarol: { username: 'carol', exp: now + 3600000 },
      tokenDave: { username: 'dave', exp: now + 3600000 },
      tokenErin: { username: 'erin', exp: now + 3600000 },
      tokenAdmin: { username: 'admin', exp: now + 3600000 },
    },
  };
  const file = path.join(dir, 'db.json');
  fs.writeFileSync(file, JSON.stringify(db));
  return file;
}

function startServer(env) {
  return spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: { ...process.env, DATABASE_URL: '', NODE_ENV: 'development', GROQ_API_KEYS_STR: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
function waitForBanner(child, port) {
  return new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('server boot timeout')), 12000);
    let acc = '';
    child.stdout.on('data', (d) => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + port)) { clearTimeout(to); resolve(); } });
    child.on('exit', (c) => reject(new Error('server exited early ' + c)));
    child.on('error', (e) => reject(e));
  });
}
async function api(base, method, pathname, token, body) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pathname, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, d };
}
async function withServer(t, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-dl-'));
  const dbFile = seedDb(tmp);
  const child = startServer({ DB_FILE: dbFile, SESSIONS_FILE: path.join(tmp, 'sessions.json'), PORT: String(PORT) });
  try {
    await waitForBanner(child, PORT);
    await run({ base: 'http://127.0.0.1:' + PORT, dbFile });
  } finally {
    child.kill();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  }
}

test('deep-link routes redirect to /app with query instead of serving broken relative assets', async (t) => {
  await withServer(t, async ({ base }) => {
    for (const [from, to] of [
      ['/join/abc_123-XYZ', '/app?join=abc_123-XYZ'],
      ['/invite/abc_123-XYZ', '/app?join=abc_123-XYZ'],
      ['/@alice', '/app?profile=alice'],
      ['/user/alice', '/app?profile=alice'],
    ]) {
      const r = await fetch(base + from, { redirect: 'manual' });
      assert.strictEqual(r.status, 302, from + ' should redirect');
      assert.strictEqual(r.headers.get('location'), to, from + ' location');
      assert.match(r.headers.get('cache-control') || '', /no-store/, from + ' no-store');
    }
    /* invalid profile usernames fall back to plain /app (no open redirect) */
    const bad = await fetch(base + '/user/' + encodeURIComponent('a b'), { redirect: 'manual' });
    assert.strictEqual(bad.status, 302);
    assert.strictEqual(bad.headers.get('location'), '/app');
  });
});

test('invite links: named/lifetime/approval/banned rules are enforced', async (t) => {
  await withServer(t, async ({ base }) => {
    /* revoked / expired / maxed links are rejected before any membership change */
    for (const tok of ['rev1', 'exp1', 'max1']) {
      const r = await api(base, 'POST', '/api/groups/join/' + tok, 'tokenBob');
      assert.strictEqual(r.status, 410, tok + ' should be gone');
      assert.ok(r.d.error, tok + ' should explain');
    }

    /* approval link: request is queued, not joined, and link token is recorded */
    let r = await api(base, 'POST', '/api/groups/join/appr1', 'tokenBob');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.pending, true);
    let m = await api(base, 'GET', '/api/groups/grp1/members', 'tokenAlice');
    assert.strictEqual(m.status, 200);
    assert.ok(!m.d.members.some((x) => x.username === 'bob'), 'pending bob is not a member yet');
    let jr = await api(base, 'GET', '/api/groups/grp1/join-requests', 'tokenAlice');
    assert.strictEqual(jr.status, 200);
    const reqBob = jr.d.requests.find((x) => x.username === 'bob');
    assert.ok(reqBob, 'bob request listed');
    assert.match(reqBob.link || '', /\/join\/appr1$/);

    /* single-use link works once and then reports capacity */
    r = await api(base, 'POST', '/api/groups/join/once1', 'tokenDave');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.ok, true);
    assert.strictEqual(r.d.pending, undefined);
    r = await api(base, 'POST', '/api/groups/join/once1', 'tokenErin');
    assert.strictEqual(r.status, 410, 'second use blocked by maxUses');

    /* approving adds the member and increments the approval link's uses */
    r = await api(base, 'POST', '/api/groups/grp1/join-requests/bob', 'tokenAlice', { action: 'approve' });
    assert.strictEqual(r.status, 200);
    m = await api(base, 'GET', '/api/groups/grp1/members', 'tokenAlice');
    assert.ok(m.d.members.some((x) => x.username === 'bob'), 'approved bob is a member');
    const links = await api(base, 'GET', '/api/groups/grp1/invite-links', 'tokenAlice');
    assert.strictEqual(links.d.links.find((x) => x.token === 'appr1').uses, 1);
    assert.strictEqual(links.d.links.find((x) => x.token === 'once1').uses, 1);

    /* permanent token: already-member is idempotent and returns the group */
    r = await api(base, 'POST', '/api/groups/join/perm1', 'tokenDave');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.alreadyMember, true);
    assert.strictEqual(r.d.group.id, 'grp1');

    /* join by request setting also queues without joining */
    r = await api(base, 'PATCH', '/api/groups/grp1/settings', 'tokenAlice', { joinByRequest: true });
    assert.strictEqual(r.status, 200);
    r = await api(base, 'POST', '/api/groups/grp1/join', 'tokenErin');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.pending, true);
    m = await api(base, 'GET', '/api/groups/grp1/members', 'tokenAlice');
    assert.ok(!m.d.members.some((x) => x.username === 'erin'), 'request-pending erin not a member');

    /* banned user cannot join by invite token or by id */
    r = await api(base, 'POST', '/api/groups/grp1/banned/carol', 'tokenAlice', {});
    assert.strictEqual(r.status, 200);
    r = await api(base, 'POST', '/api/groups/join/perm1', 'tokenCarol');
    assert.strictEqual(r.status, 403);
    r = await api(base, 'POST', '/api/groups/grp1/join', 'tokenCarol');
    assert.strictEqual(r.status, 403);
    /* approving a request of a user banned in the meantime is refused */
    await api(base, 'POST', '/api/groups/grp1/banned/erin', 'tokenAlice', {});
    r = await api(base, 'POST', '/api/groups/grp1/join-requests/erin', 'tokenAlice', { action: 'approve' });
    assert.strictEqual(r.status, 403);
  });
});

test('display-name changes: non-admins go through pending requests on every endpoint', async (t) => {
  await withServer(t, async ({ base }) => {
    /* /api/rename pending for non-admin */
    let r = await api(base, 'POST', '/api/rename', 'tokenAlice', { displayName: 'Alice Requested' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.applied, false);
    let me = await api(base, 'GET', '/api/me', 'tokenAlice');
    assert.strictEqual(me.d.me.displayName, 'Alice');
    assert.strictEqual(me.d.renamePending, true);

    /* PATCH /api/user/me must not bypass approval for a non-admin */
    r = await api(base, 'PATCH', '/api/user/me', 'tokenBob', { displayName: 'Bob Bypass', bio: 'new bio' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.applied, false);
    assert.strictEqual(r.d.pending, true);
    me = await api(base, 'GET', '/api/me', 'tokenBob');
    assert.strictEqual(me.d.me.displayName, 'Bob', 'displayName not changed before approval');
    assert.strictEqual(me.d.me.bio, 'new bio', 'bio still saved');

    /* bio-only PATCH stays immediate and applied */
    r = await api(base, 'PATCH', '/api/user/me', 'tokenCarol', { bio: 'carol bio 2' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.applied, true);

    /* admin changes apply immediately */
    r = await api(base, 'PATCH', '/api/user/me', 'tokenAdmin', { displayName: 'Admin Prime' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.d.applied, true);
    me = await api(base, 'GET', '/api/me', 'tokenAdmin');
    assert.strictEqual(me.d.me.displayName, 'Admin Prime');

    /* admin approves queued requests: both Alice and Bob eventually change */
    const reqs = await api(base, 'GET', '/api/admin/requests', 'tokenAdmin');
    const rAlice = reqs.d.requests.find((x) => x.username === 'alice' && x.newName === 'Alice Requested');
    const rBob = reqs.d.requests.find((x) => x.username === 'bob' && x.newName === 'Bob Bypass');
    assert.ok(rAlice, 'alice request queued');
    assert.ok(rBob, 'bob request queued via PATCH');
    for (const item of [rAlice, rBob]) {
      r = await api(base, 'POST', '/api/admin/requests/' + item.id, 'tokenAdmin', { approve: true });
      assert.strictEqual(r.status, 200);
    }
    me = await api(base, 'GET', '/api/me', 'tokenAlice');
    assert.strictEqual(me.d.me.displayName, 'Alice Requested');
    me = await api(base, 'GET', '/api/me', 'tokenBob');
    assert.strictEqual(me.d.me.displayName, 'Bob Bypass');
  });
});
