// VORTEXGRAM — repository layer: 1:1 row mapping between the runtime in-memory
// `db` object and the normalized PostgreSQL schema (migrations/0001_init).
//
// buildAll(data)   -> plain-row batches for every table (used by save()).
// insertAll(client) -> batch-inserts those rows inside the caller's transaction.
// loadAll(exec)     -> materializes the full `db` object from the tables.
//
// Round-trip guarantee: loadAll(buildAll(db)) reproduces the same runtime object
// (key set included), so server.js never changes regardless of backend.

const MODELED_KEYS = new Set(['users', 'groups', 'messages', 'pinned', 'scheduled', 'readState', 'chatState', 'renameRequests', 'sessions', 'messageDeletions']);
// Bot keys / structured provenance are modeled as their own tables (migration 0004)
// so they are queryable and so a DB dump does not hand over key material unindexed.
const BOT_MODELED_KEYS = new Set(['botApiKeys']);
const INTERNAL_KV = new Set(['__group_ids__', '__stub_users__', '__chat_empty__']);
const MEDIA_KINDS = new Set(['image', 'gif', 'video', 'audio', 'voice', 'file']);

// ---------------------------------------------------------------------------
// Save side — runtime object -> normalized rows
// ---------------------------------------------------------------------------

function num(v) { return (v === undefined || v === null || Number.isNaN(v)) ? null : Number(v); }
const text = (v) => (v === undefined || v === null ? null : String(v));
const bool = (v) => !!v;
const jstr = (v) => (v === undefined || v === null ? null : JSON.stringify(v));

function buildAll(data) {
  data = data || {};
  if (!Array.isArray(data.users)) data.users = [];
  if (!Array.isArray(data.groups)) data.groups = [];
  if (!data.messages || typeof data.messages !== 'object') data.messages = {};
  if (!data.pinned || typeof data.pinned !== 'object') data.pinned = {};
  if (!Array.isArray(data.scheduled)) data.scheduled = [];
  if (!Array.isArray(data.renameRequests)) data.renameRequests = [];
  const readState = (data.readState && typeof data.readState === 'object') ? data.readState : {};
  const chatState = (data.chatState && typeof data.chatState === 'object') ? data.chatState : {};
  const sessions = (data.sessions && typeof data.sessions === 'object') ? data.sessions : {};

  const users = [];
  const convRows = [];
  const convMap = new Map(); // roomId -> {type,title,avatar,owner,createdAt}
  const memberRows = [];
  const memberSeen = new Set();
  const msgRows = [];
  const attachRows = [];
  const reactRows = new Map();
  const roomEarliest = new Map();
  const deletionRows = [];
  const botKeyRows = [];
  const sourceRows = [];
  const postMetaRows = [];

  // --- users --------------------------------------------------------------
  for (const u of data.users) {
    if (!u || !u.username) continue;
    users.push([
      u.username, text(u.phone), text(u.displayName) || u.username, text(u.avatar),
      text(u.salt), text(u.passHash), text(u.bio),
      bool(u.isAdmin), bool(u.isPremium), bool(u.banned),
      text(u.activeSkin), JSON.stringify(Array.isArray(u.ownedSkins) ? u.ownedSkins : []), text(u.profileEffect), text(u.profileEffectColor), text(u.profileBg),
      Array.isArray(u.blocked) ? u.blocked : [], num(u.createdAt), num(u.lastSeen), num(u.updatedAt),
      Array.isArray(u.devices) && u.devices.length ? JSON.stringify(u.devices) : JSON.stringify([]),
      num(u.lastLogin), bool(u.isBot),
      (u.settings && typeof u.settings === 'object' && !Array.isArray(u.settings) && Object.keys(u.settings).length) ? JSON.stringify(u.settings) : JSON.stringify({}),
      text(u.birthday), text(u.emojiStatus),
      JSON.stringify(Array.isArray(u.avatarGallery) ? u.avatarGallery : []),
      JSON.stringify(u.contactDetails && typeof u.contactDetails === 'object' && !Array.isArray(u.contactDetails) ? u.contactDetails : {}),
      JSON.stringify(u.selfDestruct && typeof u.selfDestruct === 'object' && !Array.isArray(u.selfDestruct) ? u.selfDestruct : {}),
    ]);
  }
  const knownUsers = new Set(data.users.map((u) => u && u.username));

  // --- conversations (groups first = authoritative) -----------------------
  const groupRoomIds = [];
  for (const g of data.groups) {
    if (!g || !g.id) continue;
    const roomId = 'group:' + g.id;
    convMap.set(roomId, {
      type: (g.type === 'channel' ? 'channel' : 'group'),
      title: text(g.name) || '', avatar: text(g.avatar), owner: text(g.owner),
      category: text(g.category),
      createdAt: num(g.createdAt) || Date.now(),
    });
    groupRoomIds.push(roomId);
  }
  const addRoom = (id) => {
    if (!id || typeof id !== 'string' || convMap.has(id)) return;
    if (id.startsWith('dm:')) convMap.set(id, { type: 'dm', title: null, avatar: null, owner: null, createdAt: null });
    else convMap.set(id, { type: 'group', title: null, avatar: null, owner: null, createdAt: null });
  };
  for (const id of Object.keys(data.messages)) addRoom(id);
  for (const id of Object.keys(data.pinned)) addRoom(id);
  for (const id of Object.keys(readState)) addRoom(id);
  for (const rooms of Object.values(chatState)) if (rooms && typeof rooms === 'object') for (const id of Object.keys(rooms)) addRoom(id);
  for (const s of data.scheduled) if (s && s.roomId) addRoom(s.roomId);

  const addMember = (roomId, username, role) => {
    if (!username) return;
    const key = roomId + '\u0000' + username;
    if (memberSeen.has(key)) return;
    memberSeen.add(key);
    memberRows.push([roomId, username, text(role), null, null]);
  };
  for (const g of data.groups) {
    if (!g || !g.id) continue;
    const roomId = 'group:' + g.id;
    addMember(roomId, g.owner, 'owner');
    for (const m of (g.members || [])) addMember(roomId, m && text(m.username), (m && m.role) || (m && text(m.username) === g.owner ? 'owner' : 'member'));
    // keep chronological rows at group birth
  }

  for (const roomId of convMap.keys()) {
    if (!roomId.startsWith('dm:')) continue;
    for (const p of roomId.split('|').slice(1)) if (p) addMember(roomId, p, null);
  }

  for (const g of data.groups) {
    if (!g || !g.id) continue;
    const roomId = 'group:' + g.id;
    const ts = num(g.createdAt) || Date.now();
    if (convMap.has(roomId)) convMap.get(roomId).createdAt = ts;
    for (const m of (g.members || [])) {
      const key = roomId + '\u0000' + text(m && m.username);
      const idx = memberRows.findIndex((r) => r[0] === roomId && r[1] === text(m && m.username));
      if (idx >= 0) memberRows[idx][3] = ts;
    }
  }

  // --- messages, attachments, reactions ------------------------------------
  const allMsgIds = new Set();
  const rawReplies = [];
  for (const arr of Object.values(data.messages)) {
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || !m.id) continue;
      allMsgIds.add(m.id);
      const t = num(m.time) || 0;
      if (!roomEarliest.has(m.roomId) || t < roomEarliest.get(m.roomId)) roomEarliest.set(m.roomId, t);
      const _poll = jstr(m.poll);
      const _checklist = jstr(m.checklist);
      if (Array.isArray(m.album)) {
        m.album.forEach((url, i) => {
          attachRows.push(['att-' + m.id + '-' + i, m.id, 'album', String(url), null, null, null, null, null, i, num(m.time) || 0]);
        });
      } else if (MEDIA_KINDS.has(m.kind) && m.url) {
        attachRows.push([
          m.id + '#0', m.id, text(m.kind) || 'file', text(m.url), text(m.name),
          num(m.size), text(m.mime), m.duration === undefined || m.duration === null ? null : Number(m.duration),
          Array.isArray(m.wave) ? m.wave.map(Number) : null, 0, num(m.time) || 0,
        ]);
      }
      for (const [emoji, usernames] of Object.entries(m.reactions || {})) {
        if (!Array.isArray(usernames)) continue;
        for (const uname of usernames) {
          if (!uname) continue;
          reactRows.set(m.id + '\u0000' + uname, [m.id, uname, String(emoji), num(m.time) || 0, num(m.time) || 0]);
        }
      }
      rawReplies.push([m, text(m.replyTo && m.replyTo.id)]);
    }
  }

  for (const [m, replyToId] of rawReplies) {
    const t = num(m.time) || 0;
    msgRows.push([
      m.id, text(m.roomId), text(m.from), text(m.fromName),
      text(m.fromAvatar), bool(m.fromPremium), text(m.kind) || 'text', text(m.content) || '',
      bool(m.silent), text(m.fwdFrom), bool(m.edited),
      replyToId, allMsgIds.has(replyToId) ? replyToId : null,
      text(m.replyTo && m.replyTo.name), text(m.replyTo && m.replyTo.snippet),
      m.poll !== undefined ? jstr(m.poll) : null,
      m.checklist !== undefined ? jstr(m.checklist) : null,
      Array.isArray(m.album) ? m.album : null,
      t, num(m.editedAt) || null, null,
    ]);
  }

  for (const g of data.groups) { // rooms always exist for groups even if empty of messages
    if (!g || !g.id || !roomEarliest.has('group:' + g.id)) roomEarliest.set('group:' + g.id, num(g.createdAt) || Date.now());
  }

  for (const [roomId, info] of convMap) {
    convRows.push([roomId, info.type, info.title, info.avatar, info.owner, null, info.createdAt || roomEarliest.get(roomId) || Date.now(), null, info.category]);
  }

  // --- read_state / chat_state / pinned / scheduled / rename / sessions ----
  const readStateRows = [];
  for (const [roomId, readers] of Object.entries(readState)) {
    if (!readers || typeof readers !== 'object') continue;
    for (const [uname, ts] of Object.entries(readers)) readStateRows.push([roomId, uname, num(ts) || 0]);
  }
  const chatStateRows = [];
  const emptyChatUsers = new Set();
  for (const [uname, rooms] of Object.entries(chatState)) {
    if (!rooms || typeof rooms !== 'object' || !Object.keys(rooms).length) {
      if (typeof uname === 'string' && uname) emptyChatUsers.add(uname); // file backend keeps empty {} states as keys
      continue;
    }
    for (const [roomId, flags] of Object.entries(rooms)) chatStateRows.push([uname, roomId, jstr(flags || {})]);
  }
  const pinRows = [];
  for (const [roomId, ids] of Object.entries(data.pinned)) {
    if (!Array.isArray(ids)) continue;
    ids.forEach((id, i) => pinRows.push([roomId, String(id), i]));
  }
  const scheduledRows = [];
  for (const s of data.scheduled) {
    if (!s || !s.id) continue;
    scheduledRows.push([
      s.id, text(s.roomId), text(s.from), text(s.kind) || 'text', text(s.content) || '',
      text(s.url), text(s.name), text(s.mime),
      jstr(s.poll), jstr(s.checklist), num(s.at) || 0, null,
    ]);
  }
  const renameRows = [];
  for (const r of data.renameRequests) {
    if (!r || !r.id) continue;
    renameRows.push([r.id, text(r.username), text(r.oldName) || '', text(r.newName) || '', text(r.status) || 'pending', num(r.at)]);
  }
  const sessionRows = [];
  for (const [token, s] of Object.entries(sessions)) {
    if (token && s) sessionRows.push([token, text(s.username), num(s.exp) || 0, num(s.iat)]);
  }

  // --- message_deletions (audit log of removed messages) -------------------
  for (const d of (Array.isArray(data.messageDeletions) ? data.messageDeletions : [])) {
    if (!d || !d.id) continue;
    deletionRows.push([d.id, text(d.roomId), jstr(d.msg || d.message || d.snapshot), text(d.deletedBy), num(d.at) || 0]);
  }

  // --- bot_api_keys (only the peppered hash is ever written) ----------------
  for (const k of (Array.isArray(data.botApiKeys) ? data.botApiKeys : [])) {
    if (!k || !k.keyId || !k.botUsername) continue;
    botKeyRows.push([
      text(k.keyId), text(k.botUsername), text(k.keyHash), text(k.keyPrefix),
      text(k.status) || 'active', num(k.createdAt) || 0, num(k.rotatedAt), num(k.revokedAt),
      num(k.lastUsedAt), text(k.label),
    ]);
  }

  // --- message_source / message_post_meta (structured provenance + counts) ---
  for (const arr of Object.values(data.messages)) {
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || !m.id) continue;
      if (m.source && typeof m.source === 'object' && m.source.url) {
        sourceRows.push([m.id, text(m.source.url), text(m.source.site), text(m.source.title), text(m.source.provider)]);
      }
      const ai = !!(m.ai && m.ai.generated);
      const views = Number.isFinite(m.views) ? Math.max(0, Math.trunc(m.views)) : 0;
      const reactCount = Object.values(m.reactions || {}).reduce((a, arr2) => a + (Array.isArray(arr2) ? arr2.length : 0), 0);
      if (ai || views || reactCount) {
        postMetaRows.push([m.id, ai, (m.ai && text(m.ai.label)) || null, views, reactCount, num(m.time) || 0]);
      }
    }
  }

  // --- stub users (legacy handles referenced in state but w/o a profile row) -
  const referenced = new Set();
  for (const r of convRows) if (r[4]) referenced.add(r[4]);
  for (const r of memberRows) referenced.add(r[1]);
  for (const r of msgRows) referenced.add(r[1]);
  for (const [, r] of reactRows) referenced.add(r[1]);
  for (const r of readStateRows) referenced.add(r[1]);
  for (const r of chatStateRows) referenced.add(r[0]);
  for (const r of scheduledRows) if (r[2]) referenced.add(r[2]);
  for (const r of renameRows) referenced.add(r[1]);
  for (const r of sessionRows) referenced.add(r[1]);
  const stubs = [];
  for (const uname of referenced) {
    if (!uname || knownUsers.has(uname) || users.some((u) => u[0] === uname)) continue;
    stubs.push(uname);
    // Must contain exactly the same number of values as the users column list in
    // insertAll() (28). Built positionally to keep that contract obvious.
    users.push([
      uname,            // username
      null,             // phone
      uname,            // display_name
      null,             // avatar
      null,             // salt
      null,             // pass_hash
      null,             // bio
      false,            // is_admin
      false,            // is_premium
      false,            // banned
      null,             // active_skin
      JSON.stringify([]), // owned_skins
      null,             // profile_effect
      null,             // profile_effect_color
      null,             // profile_bg
      [],               // blocked
      null,             // created_at
      null,             // last_seen
      null,             // updated_at
      JSON.stringify([]), // devices
      null,             // last_login
      false,            // is_bot
      JSON.stringify({}), // settings
      null,             // birthday
      null,             // emoji_status
      JSON.stringify([]), // avatar_gallery
      JSON.stringify({}), // contact_details
      JSON.stringify({}), // self_destruct
    ]);
  }

  // --- kv (non-modeled top-level keys + internal bookkeeping) ---------------
  const kvRows = [];
  for (const [k, v] of Object.entries(data)) {
    if (MODELED_KEYS.has(k) || BOT_MODELED_KEYS.has(k)) continue;
    let sval;
    try { sval = JSON.stringify(v); } catch { sval = String(v); }
    kvRows.push([k, sval]);
  }
  if (groupRoomIds.length) kvRows.push(['__group_ids__', JSON.stringify(groupRoomIds)]);
  if (emptyChatUsers.size) kvRows.push(['__chat_empty__', JSON.stringify([...emptyChatUsers])]);
  if (stubs.length) kvRows.push(['__stub_users__', JSON.stringify(stubs)]);

  return {
    users, conversations: convRows, members: memberRows, messages: msgRows,
    attachments: attachRows, reactions: [...reactRows.values()],
    readState: readStateRows, chatState: chatStateRows, pinned: pinRows,
    scheduled: scheduledRows, renameRequests: renameRows, sessions: sessionRows, kv: kvRows,
    deletions: deletionRows,
    botApiKeys: botKeyRows, messageSource: sourceRows, messagePostMeta: postMetaRows,
  };
}

// ---------------------------------------------------------------------------
// Batch insert
// ---------------------------------------------------------------------------
async function _insertRows(exec, table, cols, rows) {
  if (!rows.length) return;
  const colNames = cols.map((c) => '"' + c + '"').join(',');
  const CHUNK = 2000;
  for (let s = 0; s < rows.length; s += CHUNK) {
    const chunk = rows.slice(s, s + CHUNK);
    const params = [];
    const values = [];
    chunk.forEach((row, ri) => {
      const base = ri * row.length;
      values.push('(' + row.map((_, ki) => '$' + (base + ki + 1)).join(',') + ')');
      row.forEach((v) => params.push(v));
    });
    await exec.query('INSERT INTO "' + table + '" (' + colNames + ') VALUES ' + values.join(','), params);
  }
}

// `call_logs` (migration 0007) references users(username) without an ON DELETE
// rule, so a plain TRUNCATE of users fails with "table referenced in a foreign
// key constraint" and every saveDB() was silently dropped. CASCADE keeps this
// list future-proof: a full snapshot replace must clear every dependent table.
const TRUNCATE = 'TRUNCATE users, conversations, conversation_members, messages, attachments, message_reactions, message_reads, notifications, read_state, chat_state, pinned, scheduled, rename_requests, sessions, message_deletions, kv, bot_api_keys, message_source, message_post_meta, call_logs CASCADE';

async function truncateAll(exec) {
  await exec.query(TRUNCATE);
}

async function insertAll(exec, b) {
  // FK-safe order
  await _insertRows(exec, 'users', ['username', 'phone', 'display_name', 'avatar', 'salt', 'pass_hash', 'bio', 'is_admin', 'is_premium', 'banned', 'active_skin', 'owned_skins', 'profile_effect', 'profile_effect_color', 'profile_bg', 'blocked', 'created_at', 'last_seen', 'updated_at', 'devices', 'last_login', 'is_bot', 'settings', 'birthday', 'emoji_status', 'avatar_gallery', 'contact_details', 'self_destruct'], b.users);
  await _insertRows(exec, 'conversations', ['id', 'type', 'title', 'avatar', 'owner', 'invite_token', 'created_at', 'updated_at', 'category'], b.conversations);
  await _insertRows(exec, 'conversation_members', ['conversation_id', 'user_id', 'role', 'joined_at', 'last_read_message_id'], b.members);
  await _insertRows(exec, 'messages', ['id', 'conversation_id', 'from', 'from_name', 'from_avatar', 'from_premium', 'kind', 'content', 'silent', 'fwd_from', 'edited', 'reply_to_id', 'reply_to_message_id', 'reply_to_name', 'reply_to_snippet', 'poll', 'checklist', 'album', 'time', 'updated_at', 'deleted_at'], b.messages);
  await _insertRows(exec, 'attachments', ['id', 'message_id', 'type', 'url', 'filename', 'size', 'mime_type', 'duration', 'wave', 'sort', 'created_at'], b.attachments);
  await _insertRows(exec, 'message_reactions', ['message_id', 'user_id', 'reaction', 'created_at', 'updated_at'], b.reactions);
  await _insertRows(exec, 'read_state', ['conversation_id', 'user_id', 'ts'], b.readState);
  await _insertRows(exec, 'chat_state', ['username', 'room_id', 'data'], b.chatState);
  await _insertRows(exec, 'pinned', ['room_id', 'msg_id', 'ts'], b.pinned);
  await _insertRows(exec, 'scheduled', ['id', 'conversation_id', 'from_user', 'kind', 'content', 'url', 'name', 'mime_type', 'poll', 'checklist', 'scheduled_for', 'created_at'], b.scheduled);
  await _insertRows(exec, 'rename_requests', ['id', 'username', 'old_name', 'new_name', 'status', 'requested_at'], b.renameRequests);
  await _insertRows(exec, 'sessions', ['token', 'username', 'expires_at', 'created_at'], b.sessions);
  await _insertRows(exec, 'message_deletions', ['id', 'room_id', 'msg_json', 'deleted_by', 'deleted_at'], b.deletions);
  await _insertRows(exec, 'kv', ['key', 'value'], b.kv);
  // bot/provenance tables are FK-bound to users/messages, so they load last.
  await _insertRows(exec, 'bot_api_keys', ['key_id', 'bot_username', 'key_hash', 'key_prefix', 'status', 'created_at', 'rotated_at', 'revoked_at', 'last_used_at', 'label'], b.botApiKeys);
  await _insertRows(exec, 'message_source', ['message_id', 'url', 'site', 'title', 'provider'], b.messageSource);
  await _insertRows(exec, 'message_post_meta', ['message_id', 'ai_generated', 'ai_label', 'view_count', 'reaction_count', 'updated_at'], b.messagePostMeta);
}

// ---------------------------------------------------------------------------
// Load side — normalized rows -> runtime `db` object
// ---------------------------------------------------------------------------
function lnum(v) { return v === null || v === undefined ? null : Number(v); }
const setIf = (obj, key, value) => { if (value !== null && value !== undefined) obj[key] = value; return obj; };

async function loadAll(exec) {
  const db = { users: [], renameRequests: [], messages: {}, groups: [], pinned: {}, scheduled: [], readState: {}, chatState: {} };

  const kvRes = await exec.query('SELECT key, value FROM kv');
  const kvMap = new Map(kvRes.rows.map((r) => [r.key, r.value]));
  const groupRoomIds = new Set(JSON.parse(kvMap.get('__group_ids__') || '[]'));
  const stubUsers = new Set(JSON.parse(kvMap.get('__stub_users__') || '[]'));
  const emptyChatUsers = new Set(JSON.parse(kvMap.get('__chat_empty__') || '[]'));

  // --- users (stub handles excluded from the runtime list) -----------------
  const userRows = (await exec.query('SELECT username, phone, display_name, avatar, salt, pass_hash, bio, is_admin, is_premium, banned, active_skin, owned_skins, profile_effect, profile_effect_color, profile_bg, blocked, created_at, last_seen, updated_at, devices, last_login, is_bot, settings, birthday, emoji_status, avatar_gallery, contact_details, self_destruct FROM users')).rows;
  const usersById = new Map();
  for (const r of userRows) {
    if (stubUsers.has(r.username)) continue;
    const u = setIf({ username: r.username, displayName: r.display_name }, 'phone', r.phone);
    setIf(u, 'avatar', r.avatar); setIf(u, 'salt', r.salt); setIf(u, 'passHash', r.pass_hash);
    setIf(u, 'bio', r.bio); setIf(u, 'activeSkin', r.active_skin); setIf(u, 'ownedSkins', Array.isArray(r.owned_skins) ? r.owned_skins : []); setIf(u, 'profileEffect', r.profile_effect);
    setIf(u, 'profileEffectColor', r.profile_effect_color); setIf(u, 'profileBg', r.profile_bg);
    setIf(u, 'birthday', r.birthday); setIf(u, 'emojiStatus', r.emoji_status);
    if (Array.isArray(r.avatar_gallery) && r.avatar_gallery.length) u.avatarGallery = r.avatar_gallery;
    if (r.contact_details && typeof r.contact_details === 'object' && !Array.isArray(r.contact_details) && Object.keys(r.contact_details).length) u.contactDetails = r.contact_details;
    if (r.self_destruct && typeof r.self_destruct === 'object' && !Array.isArray(r.self_destruct) && Object.keys(r.self_destruct).length) u.selfDestruct = r.self_destruct;
    u.isAdmin = !!r.is_admin; u.isPremium = !!r.is_premium;
    if (r.banned) u.banned = true;
    if (Array.isArray(r.blocked) && r.blocked.length) u.blocked = r.blocked;
    setIf(u, 'createdAt', lnum(r.created_at)); setIf(u, 'lastSeen', lnum(r.last_seen));
    setIf(u, 'updatedAt', lnum(r.updated_at));
    if (Array.isArray(r.devices) && r.devices.length) u.devices = r.devices;
    setIf(u, 'lastLogin', lnum(r.last_login));
    if (r.settings && typeof r.settings === 'object' && !Array.isArray(r.settings) && Object.keys(r.settings).length) u.settings = r.settings;
    if (r.is_bot) u.isBot = true;   // absent/false stays absent so snapshots round-trip cleanly
    usersById.set(r.username, r.username);
    db.users.push(u);
  }

  // --- conversations + groups ----------------------------------------------
  const convRes = (await exec.query('SELECT id, type, title, avatar, owner, category, created_at FROM conversations')).rows;
  const convById = new Map(convRes.map((r) => [r.id, r]));
  const memberRes = (await exec.query('SELECT conversation_id, user_id, role FROM conversation_members ORDER BY conversation_id')).rows;
  const membersByRoom = new Map();
  for (const r of memberRes) {
    if (!membersByRoom.has(r.conversation_id)) membersByRoom.set(r.conversation_id, []);
    membersByRoom.get(r.conversation_id).push({ username: r.user_id, role: r.role });
  }
  for (const roomId of groupRoomIds) {
    const c = convById.get(roomId);
    if (!c) continue;
    const g = { id: roomId.slice('group:'.length), type: c.type, name: c.title || '', owner: c.owner || '' };
    if (c.avatar !== null && c.avatar !== undefined) g.avatar = c.avatar;
    if (c.category !== null && c.category !== undefined) g.category = c.category;
    g.members = (membersByRoom.get(roomId) || []).filter((m) => m.username).map((m) => ({ username: m.username, ...(m.role ? { role: m.role } : {}) }));
    setIf(g, 'createdAt', lnum(c.created_at));
    db.groups.push(g);
  }

  // --- messages (+ attachments + reactions + replies) ----------------------
  const msgRes = (await exec.query('SELECT id, conversation_id, "from", from_name, from_avatar, from_premium, kind, content, silent, fwd_from, edited, reply_to_id, reply_to_name, reply_to_snippet, poll, checklist, album, time, updated_at FROM messages ORDER BY time ASC, id ASC')).rows;
  const attachRes = (await exec.query('SELECT message_id, type, url, filename, size, mime_type, duration, wave FROM attachments ORDER BY sort ASC, id ASC')).rows;
  const reactRes = (await exec.query('SELECT message_id, user_id, reaction FROM message_reactions ORDER BY message_id')).rows;
  // Structured provenance for machine-authored posts (migration 0004). Loaded in one
  // pass and attached to the message object so the runtime shape matches the file backend.
  const srcRes = (await exec.query('SELECT message_id, url, site, title, provider FROM message_source')).rows;
  const metaRes = (await exec.query('SELECT message_id, ai_generated, ai_label, view_count, reaction_count FROM message_post_meta')).rows;

  const attachmentsByMsg = new Map();
  for (const a of attachRes) {
    if (!attachmentsByMsg.has(a.message_id)) attachmentsByMsg.set(a.message_id, []);
    attachmentsByMsg.get(a.message_id).push(a);
  }
  const reactionsByMsg = new Map();
  for (const r of reactRes) {
    if (!reactionsByMsg.has(r.message_id)) reactionsByMsg.set(r.message_id, []);
    reactionsByMsg.get(r.message_id).push(r);
  }
  const sourceByMsg = new Map();
  for (const r of srcRes) {
    const src = setIf({ url: r.url }, 'site', r.site);
    setIf(src, 'title', r.title);
    setIf(src, 'provider', r.provider);
    sourceByMsg.set(r.message_id, src);
  }
  const metaByMsg = new Map();
  for (const r of metaRes) metaByMsg.set(r.message_id, r);

  for (const row of msgRes) {
    const m = {
      id: row.id, roomId: row.conversation_id,
      from: row.from, fromName: row.from_name, kind: row.kind, content: row.content || '',
      time: Number(row.time),
    };
    setIf(m, 'fromAvatar', row.from_avatar);
    m.fromPremium = !!row.from_premium;
    m.silent = !!row.silent;
    if (row.fwd_from !== null && row.fwd_from !== undefined) m.fwdFrom = row.fwd_from;
    if (row.edited) m.edited = true;
    if (row.updated_at !== null && row.updated_at !== undefined) m.editedAt = lnum(row.updated_at);

    const imgs = attachmentsByMsg.get(row.id) || [];
    if (row.kind === 'album') {
      if (imgs.length) m.album = imgs.map((a) => a.url);
    } else if (imgs.length) {
      const a = imgs[0];
      m.url = a.url;
      m.src = a.url;
      if (a.filename !== null) m.name = a.filename;
      if (a.size !== null) m.size = Number(a.size);
      if (a.mime_type !== null) m.mime = a.mime_type;
      if (a.duration !== null) m.duration = Number(a.duration);
      if (Array.isArray(a.wave) && a.wave.length) m.wave = a.wave.map(Number);
    }

    if (row.reply_to_id !== null && row.reply_to_id !== undefined) {
      const rt = { id: row.reply_to_id };
      setIf(rt, 'name', row.reply_to_name); setIf(rt, 'snippet', row.reply_to_snippet);
      m.replyTo = rt;
    }
    if (row.poll !== null && row.poll !== undefined) m.poll = row.poll;
    if (row.checklist !== null && row.checklist !== undefined) m.checklist = row.checklist;

    const reacts = reactionsByMsg.get(row.id) || [];
    const map = {};
    for (const r of reacts) (map[r.reaction] = map[r.reaction] || []).push(r.user_id);
    m.reactions = map;

    // provenance + aggregate counters (structured, never folded into `content`)
    const src = sourceByMsg.get(row.id);
    if (src) m.source = src;
    const meta = metaByMsg.get(row.id);
    if (meta) {
      if (meta.ai_generated) m.ai = setIf({ generated: true }, 'label', meta.ai_label);
      if (Number(meta.view_count || 0) > 0) m.views = Number(meta.view_count);
    }

    if (!db.messages[m.roomId]) db.messages[m.roomId] = [];
    db.messages[m.roomId].push(m);
  }

  // --- pinned / read_state / chat_state ------------------------------------
  const pinRes = (await exec.query('SELECT room_id, msg_id FROM pinned ORDER BY ts ASC')).rows;
  for (const r of pinRes) { (db.pinned[r.room_id] = db.pinned[r.room_id] || []).push(r.msg_id); }

  const rsRes = (await exec.query('SELECT conversation_id, user_id, ts FROM read_state')).rows;
  for (const r of rsRes) { (db.readState[r.conversation_id] = db.readState[r.conversation_id] || {})[r.user_id] = Number(r.ts || 0); }

  const csRes = (await exec.query('SELECT username, room_id, data FROM chat_state')).rows;
  for (const r of csRes) { (db.chatState[r.username] = db.chatState[r.username] || {})[r.room_id] = r.data; }
  for (const uname of emptyChatUsers) if (!db.chatState[uname]) db.chatState[uname] = {};

  // --- scheduled / rename_requests / sessions ------------------------------
  const schRes = (await exec.query('SELECT id, conversation_id, from_user, kind, content, url, name, mime_type, poll, checklist, scheduled_for FROM scheduled')).rows;
  for (const r of schRes) {
    const s = setIf({ id: r.id, roomId: r.conversation_id }, 'from', r.from_user);
    s.kind = r.kind; s.content = r.content || ''; setIf(s, 'url', r.url); setIf(s, 'name', r.name);
    setIf(s, 'mime', r.mime_type); setIf(s, 'poll', r.poll); setIf(s, 'checklist', r.checklist);
    setIf(s, 'at', lnum(r.scheduled_for));
    db.scheduled.push(s);
  }

  const rnRes = (await exec.query('SELECT id, username, old_name, new_name, status, requested_at FROM rename_requests')).rows;
  for (const r of rnRes) {
    const rr = { id: r.id, username: r.username };
    setIf(rr, 'oldName', r.old_name);
    setIf(rr, 'newName', r.new_name);
    setIf(rr, 'status', r.status);
    setIf(rr, 'at', lnum(r.requested_at));
    db.renameRequests.push(rr);
  }

  const sessRes = (await exec.query('SELECT token, username, expires_at, created_at FROM sessions')).rows;
  const sessionsObj = {};
  for (const r of sessRes) {
    sessionsObj[r.token] = { username: r.username, exp: Number(r.expires_at || 0) };
    if (r.created_at !== null && r.created_at !== undefined) sessionsObj[r.token].iat = Number(r.created_at);
  }
  if (Object.keys(sessionsObj).length) db.sessions = sessionsObj;

  // --- message_deletions (audit log) ---------------------------------------
  const delRes = (await exec.query('SELECT id, room_id, msg_json, deleted_by, deleted_at FROM message_deletions ORDER BY deleted_at ASC')).rows;
  db.messageDeletions = [];
  for (const r of delRes) {
    const d = setIf({ id: r.id, roomId: r.room_id }, 'deletedBy', r.deleted_by);
    if (r.msg_json !== null && r.msg_json !== undefined) d.msg = r.msg_json;
    setIf(d, 'at', lnum(r.deleted_at));
    db.messageDeletions.push(d);
  }

  // --- bot_api_keys ---------------------------------------------------------
  const botKeyRes = (await exec.query('SELECT key_id, bot_username, key_hash, key_prefix, status, created_at, rotated_at, revoked_at, last_used_at, label FROM bot_api_keys')).rows;
  if (botKeyRes.length) {
    db.botApiKeys = botKeyRes.map((r) => {
      const k = setIf({ keyId: r.key_id, botUsername: r.bot_username, keyHash: r.key_hash }, 'keyPrefix', r.key_prefix);
      k.status = r.status || 'active';
      k.createdAt = lnum(r.created_at) || 0;
      setIf(k, 'rotatedAt', lnum(r.rotated_at));
      setIf(k, 'revokedAt', lnum(r.revoked_at));
      setIf(k, 'lastUsedAt', lnum(r.last_used_at));
      setIf(k, 'label', r.label);
      return k;
    });
  }

  // --- kv extras (signupRequests, tmpAdminFlag, future keys) ----------------
  for (const [k, v] of kvMap) {
    if (MODELED_KEYS.has(k) || BOT_MODELED_KEYS.has(k) || INTERNAL_KV.has(k) || k in db) continue;
    let parsed; try { parsed = JSON.parse(v); } catch { parsed = v; }
    db[k] = parsed;
  }

  return db;
}

module.exports = { buildAll, insertAll, truncateAll, loadAll, MODELED_KEYS, BOT_MODELED_KEYS, INTERNAL_KV, MEDIA_KINDS };