/* VORTEX Messenger — frontend (Premium Dark Cyber rebuild). Backend contract preserved. */
const $ = (s) => document.getElementById(s);
const BOT_USERNAME = 'vortex_bot';
const BOT_NAME = 'URIDOX AI';
const BOT_UID = 100000;
let REACTIONS = ['👍', '❤️', '😂', '🥰', '😡', '👎', '🔥'];
const REACTION_LABELS = { '👍': 'thumbs up', '❤️': 'heart', '😂': 'laughing face', '🥰': 'smiling face with hearts', '😡': 'angry face', '👎': 'thumbs down', '🔥': 'fire' };
/* Reply gesture tuning — swipe-right on a message to reply. */
const REPLY_THRESHOLD = 56;        /* px of swipe past which the reply fires on release */
const REPLY_GRAB_TOLERANCE = 12;   /* px before the gesture is claimed as horizontal */
const REPLY_STICKY_RATIO = 1.6;      /* dx must stay > dy * ratio to keep the horizontal claim */
const REPLY_MAX_OFFSET = 90;       /* clamp of the visual drag distance */
/* Single-flight + TTL cache for cheap config GETs. Prevents the WS `ready` handler
   (fires on every reconnect) from refetching config each time and tripping 429s. */
const _cfgCache = new Map();
function _backoffMs(attempt, retryAfterSec) {
  const base = Math.min(8000, 400 * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * 350);
  const ra = retryAfterSec ? retryAfterSec * 1000 : 0;
  return Math.max(base, ra) + jitter;
}
function loadConfigOnce(path, opts) {
  opts = opts || {};
  const ttl = opts.ttl || 10 * 60 * 1000;
  const store = opts.store !== false;
  const now = Date.now();
  const rec = _cfgCache.get(path);
  if (rec) {
    if (rec.data !== undefined && now - rec.t < ttl) return Promise.resolve(rec.data);
    if (rec.promise) return rec.promise;
  }
  if (store) {
    try {
      const raw = sessionStorage.getItem('vxg:' + path);
      if (raw) { const o = JSON.parse(raw); if (o && now - o.t < ttl) { _cfgCache.set(path, { data: o.data, t: o.t }); return Promise.resolve(o.data); } }
    } catch (e) {}
  }
  const headers = opts.auth ? { Authorization: 'Bearer ' + (state.token || '') } : {};
  let promise;
  promise = (async () => {
    let attempt = 0;
    for (;;) {
      let r;
      try { r = await fetch(path, { headers, credentials: 'same-origin' }); }
      catch (e) { if (attempt >= 2) throw e; await new Promise((x) => setTimeout(x, _backoffMs(attempt))); attempt++; continue; }
      if (r.status === 429 && attempt < 3) {
        const ra = parseInt(r.headers.get('Retry-After') || '0', 10);
        await new Promise((x) => setTimeout(x, _backoffMs(attempt, ra))); attempt++; continue;
      }
      if (!r.ok) return null;
      return await r.json().catch(() => null);
    }
  })().then((data) => {
    if (data !== null) {
      _cfgCache.set(path, { data: data, t: Date.now() });
      try { if (store) sessionStorage.setItem('vxg:' + path, JSON.stringify({ data: data, t: Date.now() })); } catch (e) {}
    }
    return data;
  }).finally(() => { const rr = _cfgCache.get(path); if (rr && rr.promise === promise) rr.promise = null; });
  _cfgCache.set(path, { promise: promise, t: now });
  return promise;
}
function loadReactionConfig() {
  return loadConfigOnce('/api/react-config', { ttl: 10 * 60 * 1000 })
    .then((d) => {
      if (d && Array.isArray(d.reactions) && d.reactions.length) {
        REACTIONS.splice(0, REACTIONS.length, ...d.reactions);
      }
      return d;
    }).catch(() => null);
}
const esc = (s) => VXSanitize.escText(s);

/* ═══════════════════════════════════════════════════════════════════
   توانایی‌های هوش مصنوعی (فاز ۳)
   الگوی همان loadReactionConfig است: یک متغیر سطح ماژول که در جا
   مقدار واقعی سرور را می‌گیرد و همهٔ مصرف‌کننده‌ها تنبلانه می‌خوانند.
   بدون ارائه‌دهنده، enabled=false می‌شود و دکمه‌ها محترمانه غیرفعال
   می‌مانند: نه پنهان می‌شوند و نه خطا می‌دهند.
   ═══════════════════════════════════════════════════════════════════ */
const AI_CAP = {
  enabled: false, whisper: false, image: false,
  consentGiven: false, consentText: null,
  limits: {}, languages: {}, loaded: false,
};
function loadAiConfig() {
  return loadConfigOnce('/api/ai/config', { ttl: 5 * 60 * 1000, auth: true })
    .then((d) => {
      if (!d) return null;
      AI_CAP.enabled = !!d.enabled;
      AI_CAP.whisper = !!d.whisper;
      AI_CAP.image = !!d.image;
      AI_CAP.consentGiven = !!d.consentGiven;
      AI_CAP.consentText = d.consentText || null;
      AI_CAP.limits = d.limits || {};
      AI_CAP.languages = d.languages || {};
      AI_CAP.loaded = true;
      applyAiAvailability();
      return d;
    })
    .catch(() => { AI_CAP.loaded = true; applyAiAvailability(); return null; });
}
function applyAiAvailability() {
  const navAi = document.querySelector('.nav-item[data-nav="ai"]');
  if (navAi) navAi.classList.toggle('ai-disabled', !AI_CAP.enabled);
  const convAi = $('conv-ai');
  if (convAi) {
    convAi.disabled = !AI_CAP.enabled;
    convAi.title = AI_CAP.enabled ? 'خلاصهٔ امروز' : 'هوش مصنوعی تنظیم نشده است';
    convAi.setAttribute('aria-label', AI_CAP.enabled ? 'خلاصهٔ امروز' : 'هوش مصنوعی تنظیم نشده است');
  }
}

/* ── رضایت یک‌باره ────────────────────────────────────────────────
   هر کنش AI که محتوای گفتگو را به ارائه‌دهندهٔ بیرونی می‌فرستد، اول
   این بنر فارسی را یک‌بار نشان می‌دهد. متنش از سرور می‌آید تا با
   صفحهٔ حریم خصوصی هم‌خوان بماند. */
function aiConsentPrompt() {
  const t = AI_CAP.consentText || {};
  return new Promise((resolve) => {
    const pop = document.createElement('div');
    pop.className = 'u-pop ai-consent-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-label', t.title || 'رضایت هوش مصنوعی');
    pop.innerHTML =
      '<div class="u-pop-box">' +
      '<div class="u-pop-title">' + esc(t.title || 'ارسال محتوای گفتگو به هوش مصنوعی') + '</div>' +
      '<div class="u-pop-text">' + esc(t.body || 'متن پیام برای پردازش به ارائه‌دهندهٔ مدل ارسال می‌شود.') + '</div>' +
      '<div class="u-pop-actions">' +
      '<button class="btn sm ghost" data-k="0">' + esc(t.decline || 'نمی‌پذیرم') + '</button>' +
      '<button class="btn sm" data-k="1">' + esc(t.accept || 'می‌پذیرم') + '</button>' +
      '</div></div>';
    const done = (val) => { pop.remove(); resolve(val); };
    pop.querySelector('[data-k="0"]').onclick = () => done(false);
    pop.querySelector('[data-k="1"]').onclick = async () => {
      try {
        await api('/api/ai/consent', { method: 'POST', body: JSON.stringify({ consent: true }) });
        AI_CAP.consentGiven = true;
      } catch (e) { /* سرور نپذیرفت — به‌عنوان نپذیرفته‌شده رفتار می‌کنیم */ }
      done(true);
    };
    document.body.appendChild(pop);
    const b = pop.querySelector('[data-k="1"]');
    if (b) b.focus();
  });
}

/**
 * POST کمکی برای endpointهای AI فاز ۳.
 * اگر سرور ۴۲۸ (نیاز به رضایت) برگرداند، یک‌بار رضایت می‌گیرد و درخواست را تکرار می‌کند.
 * @returns {{ok:boolean, status:number, data:object}}
 */
async function aiPost(path, body, { retryConsent = true } = {}) {
  let r = await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
  let d = await r.json().catch(() => ({}));
  if (r.status === 428 && d && d.consentRequired && retryConsent) {
    const ok = await aiConsentPrompt();
    if (!ok) return { ok: false, status: 428, data: { error: 'رضایت داده نشد', cancelled: true } };
    r = await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    d = await r.json().catch(() => ({}));
  }
  return { ok: r.ok, status: r.status, data: d || {} };
}

/* ── ۱) خلاصهٔ امروز ─────────────────────────────────────────────── */
const AI_DIGEST_CACHE = {};        // roomId -> {text, at}  (کش مرورگر: بدون خرج سهمیه)
function aiDigestSheet() {
  closeMsgCtx(); closeCtxMenus();
  const roomId = state.room;
  const rid = roomId || '';
  const pop = document.createElement('div');
  pop.className = 'ai-sheet';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'false');
  pop.setAttribute('aria-label', 'خلاصهٔ امروز');
  pop.innerHTML =
    '<div class="ai-sheet-box">' +
    '<div class="ai-sheet-head"><span class="ai-sheet-title">' + esc(roomTitle(rid)) + '</span>' +
    '<button class="icon-btn ai-sheet-x" aria-label="بستن">' + ic('x') + '</button></div>' +
    '<div class="ai-sheet-body" id="ai-digest-body">' +
    '<div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line short"></div>' +
    '</div>' +
    '<div class="ai-sheet-foot">' +
    '<span class="ai-prov-note">با ارائه‌دهندهٔ هوش مصنوعی تولید می‌شود</span>' +
    '<button class="btn sm ghost" id="ai-digest-refresh">به‌روزرسانی</button>' +
    '</div></div>';
  document.body.appendChild(pop);
  applyIcons(pop);
  const close = () => { pop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  pop.querySelector('.ai-sheet-x').onclick = close;
  pop.querySelector('#ai-digest-refresh').onclick = () => { aiDigestSheetRun(rid, true, pop); };
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); });

  const cached = AI_DIGEST_CACHE[rid];
  if (cached && (Date.now() - cached.at) < 12 * 3600 * 1000) aiDigestRender(pop, cached.text, true);
  else aiDigestSheetRun(rid, false, pop);
  return pop;
}
function aiDigestRender(pop, text, cached) {
  const body = pop.querySelector('#ai-digest-body');
  if (!body) return;
  if (!text) {
    body.innerHTML = '';
    const e = document.createElement('div');
    e.className = 'ai-empty';
    e.innerHTML = ic('file-text') + '<p>امروز پیام قابل‌خلاصه‌ای در این گفتگو نبود.</p>';
    body.appendChild(e);
    applyIcons(body);
    return;
  }
  // خروجی مدل فقط با textContent رندر می‌شود، نه innerHTML: پس یک پاسخ
  // مدلِ خصمانه نمی‌تواند تگ یا اسکریپت تزریق کند.
  const wrap = document.createElement('div');
  wrap.className = 'ai-digest-text';
  String(text).split('\n').forEach((line) => {
    if (!line.trim()) return;
    const p = document.createElement('p');
    p.textContent = line.replace(/^[-*•]\s*/, '');
    wrap.appendChild(p);
  });
  const tag = document.createElement('div');
  tag.className = 'ai-digest-tag';
  tag.textContent = 'خلاصهٔ ماشینی' + (cached ? ' — از کش' : '');
  wrap.appendChild(tag);
  body.innerHTML = '';
  body.appendChild(wrap);
}
async function aiDigestSheetRun(roomId, force, pop) {
  const body = pop && pop.querySelector('#ai-digest-body');
  if (!AI_CAP.enabled) { toast('هوش مصنوعی تنظیم نشده است.'); if (pop) pop.remove(); return; }
  if (body) body.innerHTML = '<div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line short"></div>';
  const { ok, status, data } = await aiPost('/api/ai/digest', { roomId, force: !!force });
  if (!pop || !pop.isConnected) return;
  if (!ok) {
    if (data.cancelled) { pop.remove(); return; }
    if (body) {
      body.innerHTML = '';
      const e = document.createElement('div');
      e.className = 'ai-error';
      e.textContent = data.error || 'خطا در ساخت خلاصه';
      body.appendChild(e);
    }
    if (status === 429) toast(data.error || 'سهمیه امروز تمام شد.');
    return;
  }
  AI_DIGEST_CACHE[roomId] = { text: data.digest || '', at: Date.now() };
  aiDigestRender(pop, data.digest || '', !!data.cached);
}

/* ── ۲) ترجمهٔ زندهٔ یک پیام (fa ↔ en) ────────────────────────────────
   ترجمه همیشه «زیر» پیام اصلی نمایش داده می‌شود و هرگز جای متن اصلی را
   نمی‌گیرد. نتیجه به‌ازای هر پیام کش می‌شود (سهمیه خرج نمی‌شود). */
function translationsKey() { return 'vx_translations_' + (state.me ? state.me.username : 'anon'); }
function loadTranslations() {
  try { const raw = localStorage.getItem(translationsKey()); state.translations = raw ? JSON.parse(raw) : {}; }
  catch (e) { state.translations = {}; }
}
function saveTranslations() {
  try {
    const keep = {}; const now = Date.now();
    for (const [id, v] of Object.entries(state.translations || {})) {
      if (v && v.at && (now - v.at) < 30 * 24 * 3600 * 1000) keep[id] = v;
    }
    state.translations = keep;
    localStorage.setItem(translationsKey(), JSON.stringify(keep));
  } catch (e) {}
}
function aiTranslationEl(msgId) {
  const wrap = document.createElement('div');
  wrap.className = 'msg-translation';
  wrap.dataset.for = msgId;
  const cached = state.translations && state.translations[msgId];
  if (cached) { aiTranslationFill(wrap, cached.text, cached.lang, true); return wrap; }
  const head = document.createElement('div');
  head.className = 'msg-translation-head';
  head.innerHTML = ic('languages') + '<span>در حال ترجمه…</span>';
  wrap.appendChild(head);
  wrap.appendChild(Object.assign(document.createElement('div'), { className: 'skeleton ai-sk-line' }));
  applyIcons(wrap);
  return wrap;
}
function aiTranslationFill(wrap, text, lang, cached) {
  wrap.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'msg-translation-head';
  const langName = (lang && AI_CAP.languages[lang]) ? ' — ' + AI_CAP.languages[lang] : '';
  head.innerHTML = ic('languages') + '<span>' + esc('ترجمهٔ ماشینی' + langName) + '</span>'
    + (cached ? '<span class="ai-cached">از کش</span>' : '');
  wrap.appendChild(head);
  const p = document.createElement('div');
  p.className = 'msg-translation-text';
  p.textContent = text;                    // textContent: نه innerHTML
  wrap.appendChild(p);
  applyIcons(head);
}
async function aiTranslateMessage(msg, bubble, lang) {
  if (!AI_CAP.enabled) { toast('هوش مصنوعی تنظیم نشده است.'); return; }
  const target = lang || 'فارسی';
  const { ok, status, data } = await aiPost('/api/ai/translate', { roomId: msg.roomId || state.room, msgId: msg.id, text: msg.content || '', lang: target });
  if (data.cancelled) return;
  if (!ok) { toast(data.error || 'ترجمه انجام نشد'); if (status === 429) haptic(20); return; }
  state.translations = state.translations || {};
  state.translations[msg.id] = { text: data.text, lang: data.lang || target, at: Date.now() };
  saveTranslations();
  if (bubble) {
    let el = bubble.querySelector('.msg-translation');
    if (!el) { el = aiTranslationEl(msg.id); bubble.appendChild(el); }
    aiTranslationFill(el, data.text, data.lang || target, !!data.cached);
  } else {
    toast(String(data.text).slice(0, 140));
  }
}

/* ── ۳) تبدیل پیام صوتی به متن ─────────────────────────────────────── */
function transcriptsKey() { return 'vx_transcripts_' + (state.me ? state.me.username : 'anon'); }
function loadTranscripts() {
  try { const raw = localStorage.getItem(transcriptsKey()); state.transcripts = raw ? JSON.parse(raw) : {}; }
  catch (e) { state.transcripts = {}; }
}
function saveTranscripts() {
  try {
    const keep = {}; const now = Date.now();
    for (const [id, v] of Object.entries(state.transcripts || {})) {
      if (v && v.at && (now - v.at) < 30 * 24 * 3600 * 1000) keep[id] = v;
    }
    state.transcripts = keep;
    localStorage.setItem(transcriptsKey(), JSON.stringify(keep));
  } catch (e) {}
}
function aiTranscriptEl(msgId) {
  const wrap = document.createElement('div');
  wrap.className = 'msg-transcript';
  wrap.dataset.for = msgId;
  const cached = state.transcripts && state.transcripts[msgId];
  if (cached) { aiTranscriptFill(wrap, cached.text, true); return wrap; }
  const head = document.createElement('div');
  head.className = 'msg-translation-head';
  head.innerHTML = ic('mic') + '<span>در حال تبدیل صدا به متن…</span>';
  wrap.appendChild(head);
  wrap.appendChild(Object.assign(document.createElement('div'), { className: 'skeleton ai-sk-line' }));
  applyIcons(wrap);
  return wrap;
}
function aiTranscriptFill(wrap, text, cached) {
  wrap.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'msg-translation-head';
  head.innerHTML = ic('mic') + '<span>' + esc('متن پیام صوتی' + (cached ? ' — از کش' : '')) + '</span>';
  wrap.appendChild(head);
  const p = document.createElement('div');
  p.className = 'msg-translation-text';
  p.textContent = text;
  wrap.appendChild(p);
  applyIcons(head);
}
async function aiTranscribeMessage(msg, bubble) {
  if (!AI_CAP.enabled || !AI_CAP.whisper) { toast('تبدیل صدا به متن تنظیم نشده است.'); return; }
  const { ok, status, data } = await aiPost('/api/ai/transcribe', { roomId: msg.roomId || state.room, msgId: msg.id });
  if (data.cancelled) return;
  if (!ok) { toast(data.error || 'تبدیل صدا به متن انجام نشد'); if (status === 429) haptic(20); return; }
  state.transcripts = state.transcripts || {};
  state.transcripts[msg.id] = { text: data.text, at: Date.now() };
  saveTranscripts();
  if (bubble) {
    let el = bubble.querySelector('.msg-transcript');
    if (!el) { el = aiTranscriptEl(msg.id); bubble.appendChild(el); }
    aiTranscriptFill(el, data.text, !!data.cached);
  } else {
    toast(String(data.text).slice(0, 140));
  }
}

/* ── ۴) پیام‌های ذخیره‌شده (نشانک) ───────────────────────────────────
   کاملاً خصوصی: فقط کاربر خودش می‌بیند و هیچ متنی به AI ارسال نمی‌شود. */
const BOOKMARK_IDLE = new Set();
async function aiBookmarkToggle(msg) {
  const rid = msg.roomId || state.room;
  const key = rid + '|' + msg.id;
  const has = BOOKMARK_IDLE.has(key);
  haptic(12);
  try {
    if (has) {
      const r = await api('/api/bookmarks/' + encodeURIComponent(key), { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast(d.error || 'حذف نشانک ناموفق بود'); return; }
      BOOKMARK_IDLE.delete(key);
      toast('از پیام‌های ذخیره‌شده حذف شد');
    } else {
      const r = await api('/api/bookmarks', { method: 'POST', body: JSON.stringify({ roomId: rid, msgId: msg.id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast(d.error || 'ذخیره ناموفق بود'); return; }
      BOOKMARK_IDLE.add(key);
      toast('در پیام‌های ذخیره‌شده ذخیره شد');
    }
    markMessageSaved(msg);
  } catch (e) { toast('خطا در ارتباط با سرور'); }
}
function markMessageSaved(msg) {
  const id = (window.CSS && CSS.escape) ? CSS.escape(msg.id) : msg.id;
  const el = document.querySelector('.msg[data-id="' + id + '"]');
  if (!el) return;
  const b = el.querySelector('.bubble');
  if (!b) return;
  const badge = b.querySelector('.msg-saved');
  const isSaved = BOOKMARK_IDLE.has((msg.roomId || state.room) + '|' + msg.id);
  if (isSaved && !badge) {
    const s = document.createElement('span');
    s.className = 'msg-saved';
    s.title = 'در پیام‌های ذخیره‌شده';
    s.innerHTML = ic('bookmark');
    b.appendChild(s);
    applyIcons(s);
  } else if (!isSaved && badge) {
    badge.remove();
  }
}
/** پرش به پیام ذخیره‌شده: اتاق باز می‌شود و پیام برجسته و اسکرول می‌خورد. */
async function jumpToBookmark(b) {
  closeMsgCtx(); closeAllOverlays();
  const rid = String(b.roomId || '');
  if (!rid) return;
  try { openRoom(rid); } catch (e) { toast('این گفتگو دیگر در دسترس نیست'); return; }
  const mid = String(b.msgId || '');
  const escId = (window.CSS && CSS.escape) ? CSS.escape(mid) : mid;
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const el = document.querySelector('.msg[data-id="' + escId + '"]');
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('msg-flash');
      setTimeout(() => el.classList.remove('msg-flash'), 2200);
      return;
    }
  }
  toast('این پیام دیگر در تاریخچه نیست');
}
function renderBookmarksInto(wrap) {
  wrap.innerHTML = '<div class="bm-list" id="bm-list"></div>';
  loadBookmarksInto(wrap.querySelector('#bm-list'));
}
async function loadBookmarksInto(listEl) {
  if (!listEl) return;
  listEl.innerHTML = '';
  const sk = document.createDocumentFragment();
  for (let i = 0; i < 3; i++) {
    const d = document.createElement('div');
    d.className = 'bm-row bm-skel';
    d.appendChild(Object.assign(document.createElement('div'), { className: 'skeleton ai-sk-line' }));
    sk.appendChild(d);
  }
  listEl.appendChild(sk);
  try {
    const r = await api('/api/bookmarks');
    const d = await r.json().catch(() => ({}));
    const items = Array.isArray(d.bookmarks) ? d.bookmarks : [];
    listEl.innerHTML = '';
    if (!items.length) {
      const e = document.createElement('div');
      e.className = 'ai-empty';
      e.innerHTML = ic('bookmark') + '<p>هنوز پیامی ذخیره نکرده‌اید.</p><small>روی هر پیام، گزینهٔ «ذخیرهٔ پیام» را بزنید.</small>';
      listEl.appendChild(e);
      applyIcons(listEl);
      return;
    }
    for (const b of items) listEl.appendChild(bookmarkRow(b));
    applyIcons(listEl);
  } catch (e) {
    listEl.innerHTML = '';
    const err = document.createElement('div');
    err.className = 'ai-error';
    err.textContent = 'بارگذاری پیام‌های ذخیره‌شده ناموفق بود';
    listEl.appendChild(err);
  }
}
function bookmarkRow(b) {
  const row = document.createElement('div');
  row.className = 'bm-row';
  row.tabIndex = 0;
  row.setAttribute('role', 'button');
  const when = b.at ? new Date(b.at).toLocaleString('fa-IR') : '';
  const main = document.createElement('div');
  main.className = 'bm-row-main';
  const ex = document.createElement('div');
  ex.className = 'bm-excerpt';
  ex.textContent = b.excerpt || '…';
  const sub = document.createElement('div');
  sub.className = 'bm-sub';
  sub.textContent = (b.note ? b.note + ' · ' : '') + when;
  main.appendChild(ex); main.appendChild(sub);
  const del = document.createElement('button');
  del.className = 'icon-btn bm-del';
  del.setAttribute('aria-label', 'حذف از پیام‌های ذخیره‌شده');
  del.innerHTML = ic('trash-2');
  row.appendChild(main); row.appendChild(del);
  row.onclick = (e) => { if (e.target.closest('.bm-del')) return; jumpToBookmark(b); };
  row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpToBookmark(b); } };
  del.onclick = async (e) => {
    e.stopPropagation();
    try {
      const r = await api('/api/bookmarks/' + encodeURIComponent(b.id), { method: 'DELETE' });
      if (!r.ok) { toast('حذف ناموفق بود'); return; }
      row.remove();
      BOOKMARK_IDLE.delete(b.id);
      toast('حذف شد');
    } catch (err) { toast('خطا در ارتباط با سرور'); }
  };
  return row;
}
/* ---------- Saved messages (2.5) ---------- */
function renderSavedList(wrap) {
  wrap.innerHTML = '<div class="bm-list" id="saved-list"></div>';
  loadSavedList(wrap.querySelector('#saved-list'));
}
async function loadSavedList(listEl) {
  if (!listEl) return;
  listEl.innerHTML = '';
  const sk = document.createDocumentFragment();
  for (let i = 0; i < 3; i++) {
    const d = document.createElement('div');
    d.className = 'bm-row bm-skel';
    d.appendChild(Object.assign(document.createElement('div'), { className: 'skeleton ai-sk-line' }));
    sk.appendChild(d);
  }
  listEl.appendChild(sk);
  try {
    const r = await api('/api/saved');
    const d = await r.json().catch(() => ({}));
    const items = Array.isArray(d.saved) ? d.saved.map((s, i) => ({ ...s, id: s.id || i })) : [];
    listEl.innerHTML = '';
    if (!items.length) {
      const e = document.createElement('div');
      e.className = 'ai-empty';
      e.innerHTML = ic('bookmark') + '<p>هنوز پیامی ذخیره نکرده‌اید.</p><small>روی هر پیام، گزینهٔ «ذخیرهٔ پیام» را بزنید.</small>';
      listEl.appendChild(e);
      applyIcons(listEl);
      return;
    }
    for (const b of items) listEl.appendChild(savedMessageRow(b));
    applyIcons(listEl);
  } catch (e) {
    listEl.innerHTML = '';
    const err = document.createElement('div');
    err.className = 'ai-error';
    err.textContent = 'بارگذاری پیام‌های ذخیره‌شده ناموفق بود';
    listEl.appendChild(err);
  }
}
function savedMessageRow(b) {
  const row = document.createElement('div');
  row.className = 'bm-row';
  row.tabIndex = 0;
  row.setAttribute('role', 'button');
  const when = b.created ? new Date(b.created).toLocaleString('fa-IR') : '';
  const main = document.createElement('div');
  main.className = 'bm-row-main';
  const ex = document.createElement('div');
  ex.className = 'bm-excerpt';
  ex.textContent = b.text.slice(0, 60) + (b.text.length > 60 ? '...' : '');
  const sub = document.createElement('div');
  sub.className = 'bm-sub';
  const tagsHTML = b.tags && b.tags.length ? b.tags.map(t => `<span class="bm-tag">${esc(t)}</span>`).join(' ') : '';
  sub.textContent = when;
  if (tagsHTML) sub.innerHTML += ' · ' + tagsHTML;
  main.appendChild(ex); main.appendChild(sub);
  row.appendChild(main);
  row.onclick = () => openSavedEdit(b.id || (b.id === 0 ? Date.now() : 0), row);
  row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSavedEdit(b.id || (b.id === 0 ? Date.now() : 0), row); } };
  return row;
}
async function openSavedEdit(id, rowEl) {
  const r = await api('/api/saved');
  const d = await r.json().catch(() => ({}));
  const items = Array.isArray(d.saved) ? d.saved : [];
  if (!items.length) return;
  const s = items[id];
  if (!s) {
    const newId = items.length;
    const text = prompt('متن ذخیره شده:', '');
    if (text === null || !text.trim()) return;
    const note = prompt('یادداشت (اختیاری):', '');
    const tags_str = prompt('برچسب‌ها (با کاما جدا کنید):', '');
    const tags = tags_str ? tags_str.split(',').map(t => t.trim()).filter(t => t) : [];
    await api('/api/saved', { method: 'POST', body: JSON.stringify({ text, note, tags, created: Date.now() }) });
    toast('ذخیره شد');
    loadSavedList(rowEl?.closest('.bm-list'));
    return;
  }
  const note = prompt('یادداشت (اختیاری):', s.note || '');
  if (note === null) return;
  const tags_str = prompt('برچسب‌ها (با کاما جدا کنید):', Array.isArray(s.tags) ? s.tags.join(', ') : '');
  if (tags_str === null) return;
  const tags = tags_str.split(',').map(t => t.trim()).filter(t => t);
  await api('/api/saved', { method: 'POST', body: JSON.stringify({ ...s, note, tags }) });
  toast('ذخیره شد');
  loadSavedList(rowEl?.closest('.bm-list'));
}
const escAttr = (s) => VXSanitize.escAttr(s);
const initial = (n) => (n || '?').trim().charAt(0).toUpperCase();
const faDigits = (n) => String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
function ic(n) { return '<i data-lucide="' + VXSanitize.sanitizeIconName(n) + '" class="icon"></i>'; }
function luc() { if (window.lucide) { try { lucide.createIcons(); } catch (e) {} } }
function applyIcons(scope) { if (window.lucide && scope) { try { lucide.createIcons(scope); } catch (e) {} } }
/* One empty state for every view pane: logo mark, a sentence of context and
   exactly one primary action, on the plain page surface (no gradient wash). */
function vxEmptyPane(wrap, o) {
  if (!wrap) return;
  o = o || {};
  wrap.innerHTML = '<div class="vx-empty-pane" data-empty-state="1">'
    + '<span class="vx-empty-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M20.2 12a8.2 8.2 0 1 1-3.3-6.6"/><path d="M12 7.4a4.6 4.6 0 1 0 4.4 5.9"/></svg></span>'
    + '<div class="vx-empty-t">' + esc(o.title || 'چیزی برای نمایش نیست') + '</div>'
    + (o.sub ? '<div class="vx-empty-s">' + esc(o.sub) + '</div>' : '')
    + (o.action ? '<button type="button" class="vx-empty-act">' + (o.actionIcon ? ic(o.actionIcon) : '') + esc(o.action) + '</button>' : '')
    + '</div>';
  applyIcons(wrap);
  const b = wrap.querySelector('.vx-empty-act');
  if (b) b.onclick = o.onAction || (() => switchNav('chats'));
}
let _chatListTimer = null;
function scheduleChatListRefresh(delay) {
  clearTimeout(_chatListTimer);
  _chatListTimer = setTimeout(buildChatList, delay || 250);
}
function fmt(t) {
  if (!t) return ''; const d = new Date(t); const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return hh + ':' + mm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'دیروز ' + hh + ':' + mm;
  return d.toLocaleDateString('fa-IR') + ' ' + hh + ':' + mm;
}
/* تاریخ کامل برای هدر نمایشگر رسانه — مثل تلگرام: «۶ آذر ۱۴۰۵، ۱۴:۳۰» */
function fmtViewerDate(t) {
  if (!t) return '';
  const d = new Date(t);
  try {
    return d.toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' })
      + '، ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  } catch (e) { return fmt(t); }
}
function api(path, opts = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
  return fetch(path, { method: opts.method || 'GET', headers, body: opts.body ? opts.body : undefined });
}
let _connBarTimer = null;
function _isConnStatusToast(msg, opts, t) {
  const s = String(msg == null ? '' : msg);
  if (opts && opts.id === 'ws-disconnect') return true;
  if (t === 'disconnect' && (/اتصال|قطع|آفلاین|اینترنت/.test(s))) return true;
  if (/^متصل شد$/.test(s)) return true;
  if (/در حال (اتصال|تلاش)/.test(s) && /اتصال|سرور/.test(s)) return true;
  if (/اتصال (قطع شد|برقرار نشد)/.test(s)) return true;
  return false;
}
function showConnBar(msg, state, opts) {
  const bar = $('conn-bar');
  if (!bar) return null;
  if (_connBarTimer) { clearTimeout(_connBarTimer); _connBarTimer = null; }
  const s = String(msg == null ? '' : msg);
  const icons = {
    connected: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
    disconnected: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
    connecting: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'
  };
  bar.className = 'conn-bar conn-' + (state || 'connecting');
  bar.innerHTML = '<span class="conn-ic">' + (icons[state] || icons.connecting) + '</span><span class="conn-msg"></span>';
  const msgEl = bar.querySelector('.conn-msg');
  if (msgEl) msgEl.textContent = s; else bar.append(document.createTextNode(s));
  bar.classList.remove('hidden', 'conn-out');
  applyIcons(bar);
  if (opts && opts.persistent) return bar;
  const dur = (opts && Number.isFinite(opts.duration) && opts.duration > 0) ? opts.duration : 2000;
  _connBarTimer = setTimeout(() => {
    bar.classList.add('conn-out');
    setTimeout(() => { bar.classList.add('hidden'); bar.classList.remove('conn-out'); }, 320);
    _connBarTimer = null;
  }, dur);
  return bar;
}
function toast(m, type, opts) {
  const root = $('toast');
  if (type && typeof type === 'object' && !opts) { opts = type; type = opts.type || ''; }
  opts = opts || {};
  const msg = String(m == null ? '' : m);
  let t = type || '';
  if (!t) {
    if (/\u0642\u0637\u0639|\u0627\u062a\u0635\u0627\u0644 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062f|\u0622\u0641\u0644\u0627\u06cc\u0646|disconnect|offline|\u0627\u06cc\u0646\u062a\u0631\u0646\u062a/i.test(msg)) t = 'disconnect';
    else if (/\u062e\u0637\u0627|\u0646\u0627\u0645\u0648\u0641\u0642|\u0646\u0634\u062f|\u0631\u062f \u0634\u062f|\u0646\u0645\u06cc\u200c\u062a\u0648\u0627\u0646|\u0646\u0627\u0645\u0639\u062a\u0628\u0631|\u0645\u0633\u062f\u0648\u062f/i.test(msg)) t = 'error';
    else if (/\u0634\u062f|\u0645\u0648\u0641\u0642|\u0630\u062e\u06cc\u0631\u0647|\u06a9\u067e\u06cc|\u0627\u0646\u062c\u0627\u0645|\u0627\u0631\u0633\u0627\u0644|\u067e\u06cc\u0648\u0633\u062a|\u062a\u0627\u06cc\u06cc\u062f|\u062b\u0628\u062a|\u0627\u0641\u0632\u0648\u062f\u0647|\u062d\u0630\u0641 \u0634\u062f|\u062a\u0631\u06a9|\u0639\u0636\u0648/i.test(msg)) t = 'success';
  }
  if (t !== 'success' && t !== 'error' && t !== 'disconnect') t = '';
  if (_isConnStatusToast(msg, opts, t)) {
    let st = 'connecting';
    if (/^متصل شد$/.test(msg) || (t === 'success' && /متصل/.test(msg))) st = 'connected';
    else if (t === 'disconnect' || /قطع/.test(msg) || /برقرار نشد/.test(msg) || /آفلاین/.test(msg)) st = 'disconnected';
    else st = 'connecting';
    const cOpts = Object.assign({}, opts);
    if (st === 'connected') { cOpts.persistent = false; if (!Number.isFinite(cOpts.duration)) cOpts.duration = 2000; }
    else if (st === 'connecting') { cOpts.persistent = !!opts.persistent; }
    else { cOpts.persistent = !!opts.persistent; if (/صف ماند|صف ارسال/.test(msg)) cOpts.persistent = false; }
    return showConnBar(msg, st, cOpts);
  }
  if (!root) return null;
  if (opts.id) {
    try { root.querySelectorAll('[data-toast-id="' + opts.id + '"]').forEach((n) => n.remove()); } catch (e) {}
  }
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    disconnect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>'
  };
  const el = document.createElement('div');
  el.className = 'toast' + (t ? ' toast-' + t : '');
  if (opts.id) el.dataset.toastId = String(opts.id);
  if (t && icons[t]) {
    el.innerHTML = '<span class="toast-ic">' + icons[t] + '</span><span class="toast-msg"></span>';
    el.querySelector('.toast-msg').textContent = msg;
  } else {
    el.textContent = msg;
  }
  root.appendChild(el);
  if (!opts.persistent) {
    const dur = Number.isFinite(opts.duration) ? Math.max(0, opts.duration) : 2600;
    setTimeout(() => {
      try {
        if (!el.isConnected) return;
        el.classList.add('toast-out');
        setTimeout(() => { try { el.remove(); } catch(e){} }, 350);
      } catch(e){}
    }, dur);
  }
  return el;
}
function avatarEl(u, size, opts) {
  opts = opts || {};
  const a = document.createElement('div'); a.className = 'av ' + (size || 'sm');
  const display = String((u && (u.displayName || u.username || u.name)) || '').trim() || '?';
  if (u && u.avatar) {
    const i = document.createElement('img'); i.src = u.avatar; i.alt = '';
    i.onerror = function(){ if (i.parentNode) i.parentNode.removeChild(i); if (!a.textContent) a.textContent = initial(display); };
    a.appendChild(i);
  }
  else a.textContent = initial(display);
  // hash on full name for stable per-user color (6 harmonious gradients)
  let g = 0; for (let i = 0; i < display.length; i++) { g = ((g * 31) + display.charCodeAt(i)) >>> 0; }
  a.classList.add('hg-' + (g % 6));
  let isSelf = false;
  try {
    const meU = (typeof state !== 'undefined' && state && state.me) ? String(state.me.username || state.me.id || '') : '';
    const uU = u ? String(u.username || u.id || '') : '';
    if (meU && uU && meU === uU) { a.classList.add('me'); isSelf = true; }
  } catch (e) {}
  // Internal moderation flags (danger/restricted) are not meaningful on your own avatar:
  // the red "!" and gold "⛔" looked like errors on the profile editor. Keep them for
  // other users (admin/moderator context) but never on self, and allow explicit opt-out.
  if (!opts.noFlags && !isSelf && u && (u.danger || u.restricted)) {
    const mf = document.createElement('span'); mf.className = 'av-flag' + (u.restricted && !u.danger ? ' av-rest' : ''); mf.textContent = u.danger ? '!' : '⛔';
    mf.title = u.danger ? 'گزارش محتوای مشکوک' : 'حساب محدود';
    a.appendChild(mf);
  }
  return a;
}
const IS_TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
function isMobile() { return window.innerWidth <= 1024 || IS_TOUCH; }
function detectLowEnd() {
  let s = 0;
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) s++;
  if (navigator.deviceMemory && navigator.deviceMemory <= 4) s++;
  if (navigator.connection && navigator.connection.effectiveType) {
    if (navigator.connection.effectiveType === '2g' || navigator.connection.effectiveType === 'slow-2g') s += 2;
  }
  if (window.innerWidth <= 420) s++;
  return s >= 2;
}
const LOW_END = detectLowEnd();
if (LOW_END && document.documentElement) document.documentElement.setAttribute('data-lowend', '1');
function showScrim(v) { const s = $('scrim'); if (s) s.classList.toggle('hidden', !v); }
function closeDrawers() { $('nav-sidebar').classList.remove('m-open'); showScrim(false); }

/* MOBILE KEYBOARD — جلوگیری از بالا پریدن چت هنگام باز شدن کیبورد */
function vxKeyboardOpen() {
  const vv = window.visualViewport;
  if (!vv) return false;
  const diff = Math.max(0, Math.round(window.innerHeight - vv.height));
  /* Only a real keyboard (not the mobile URL bar shrinking by ~50–80px). */
  return diff > Math.max(120, Math.round(window.innerHeight * 0.18));
}
(function () {
  const appEl = document.getElementById('app');
  if (!appEl || !window.visualViewport) return;
  let kbOpen = false;
  function inputFocused() {
    const a = document.activeElement;
    return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT');
  }
  function onVv() {
    const vv = window.visualViewport;
    const diff = Math.max(0, Math.round(window.innerHeight - vv.height));
    const open = vxKeyboardOpen();
    /* Expose the keyboard height so CSS can lift the composer by transform
       (iOS does not resize the layout viewport). */
    document.documentElement.style.setProperty('--keyboard-h', (open ? diff : 0) + 'px');
    document.body.classList.toggle('keyboard-open', open);
    if (open && !kbOpen) {
      kbOpen = true;
      const c = document.getElementById('composer');
      if (c && inputFocused()) setTimeout(() => { try { c.scrollIntoView({ block: 'nearest' }); } catch (e) {} }, 60);
    } else if (!open) {
      kbOpen = false;
    }
  }
  window.visualViewport.addEventListener('resize', onVv);
  window.visualViewport.addEventListener('scroll', onVv);
})();
const state = {
  token: (function(){ try { return localStorage.getItem('ft_token'); } catch(e){ return null; } })() || null, me: null, ws: null,
  groups: [], users: [], chatState: {}, readState: {}, pinned: {},
  room: null, replyTo: null, rooms: {}, chatFilter: 'all', search: '', nav: 'chats', notifications: [], groupSearch: [], userSearch: [],
  deletedIds: new Set(), renderedRooms: new Set(), uidCache: {},
  fontScale: parseInt((function(){ try { return localStorage.getItem('vx_fontsize'); } catch(e){ return null; } })() || '14', 10),
  profileReturnRoom: null,
  profileReturnNav: null,
  settingsCat: 'main',
  settingsSub: null,
  settingsFocus: null,
  settingsStack: [],
};
const MSG_RENDER_LIMIT = 100;

/* surface any leaked error visibly instead of a silently dead UI */
window.addEventListener('error', function (ev) {
  try { console.error('UNCAUGHT:', ev.error || ev.message); } catch (e) {}
});
window.addEventListener('unhandledrejection', function (ev) {
  try { console.error('UNHANDLED PROMISE:', ev.reason); } catch (e) {}
});

/* AUTH */
const authPhone = $('auth-phone'), authCode = $('auth-code'), authName = $('auth-name'), authUname = $('auth-username');
const stepPhone = $('auth-step-phone'), stepCode = $('auth-step-code'), stepName = $('auth-step-name'), stepPass = $('auth-step-pass');
const authError = $('auth-error');
// Phone+OTP فعال است. برای غیرفعال‌سازی موقت (مثل Bug Hunt): true بگذار (هم‌گام با server.js).
const AUTH_PHONE_OFF = false;
let authPhoneVal = '', authBusy = false;
function showAuthStep(s) { stepPhone.classList.toggle('hidden', s !== 'phone'); stepCode.classList.toggle('hidden', s !== 'code'); stepName.classList.toggle('hidden', s !== 'name'); if (stepPass) stepPass.classList.toggle('hidden', s !== 'pass'); authError.textContent = ''; }
function authErr(m, ok) { authError.textContent = m; authError.style.color = ok ? 'var(--success)' : 'var(--danger)'; }
function authBusyState(busy) {
  authBusy = !!busy;
  const btns = [$('auth-send'), $('auth-verify'), $('auth-finish'), $('auth-pass-login')].filter(Boolean);
  btns.forEach(b => { b.disabled = authBusy; b.classList.toggle('is-loading', authBusy); b.setAttribute('aria-busy', authBusy ? 'true' : 'false'); });
  const send = $('auth-send');
  if (send) {
    const label = send.querySelector('.ux-btn-label') || send.querySelector('span');
    const text = authBusy ? 'در حال ارسال…' : 'ادامه';
    if (label) label.textContent = text; else send.textContent = text;
  }
}
/* Auth requests: short timeout + one retry for dropped connections; HTTP
   errors (invalid code, rate limit…) go straight back to the caller. */
function fetchWithTimeout(url, opts, ms) {
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, ms || 10000) : null;
  const o = Object.assign({}, opts || {});
  if (ctrl) o.signal = ctrl.signal;
  return new Promise((resolve, reject) => {
    fetch(url, o).then((r) => { if (timer) clearTimeout(timer); resolve(r); },
      (e) => { if (timer) clearTimeout(timer); reject(e); });
  });
}
async function authPost(path, body, attempts) {
  const total = attempts || 2;
  let lastErr = null;
  for (let i = 0; i < total; i++) {
    try {
      return await fetchWithTimeout(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      }, 10000);
    } catch (e) {
      lastErr = e;
      if (i < total - 1) await new Promise((res) => setTimeout(res, 450));
    }
  }
  throw lastErr || new Error('network');
}
function authNetErrText() { return 'اتصال به سرور برقرار نشد؛ لطفاً دوباره تلاش کن'; }
function normalizePhoneDisplay(p) { return p.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s\-()]/g, ''); }
// ذخیرهٔ هویت هر شماره روی دستگاه — تا دفعهٔ بعد دیگر نام/آیدی نپرسد
function phoneProfiles() { try { return JSON.parse(localStorage.getItem('vx_phone_accounts') || '{}'); } catch { return {}; } }
function savePhoneProfile(phone, username, displayName) {
  if (!phone) return;
  const m = phoneProfiles(); m[phone] = { username, displayName };
  try { localStorage.setItem('vx_phone_accounts', JSON.stringify(m)); } catch (e) {}
}
// کش نشست: snapshot «من» + توکن در localStorage — تا با هر باز شدن اپ، یک‌راست برویم
// داخل پیام‌رسان و نشست در پس‌زمینه راستی‌آزمایی شود (بدون فلش صفحهٔ شماره).
function cacheMeNow() { try { localStorage.setItem('ft_me', JSON.stringify(state.me)); localStorage.setItem('ft_me_ts', String(Date.now())); } catch (e) {} }
function cachedMe() { try { const r = localStorage.getItem('ft_me'); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function finishLogin(d) { if (d.me) savePhoneProfile(authPhoneVal, d.me.username, d.me.displayName); state.token = d.token; state.me = d.me; localStorage.setItem('ft_token', d.token); cacheMeNow(); enterApp(); }
async function autoCompleteRegister(phone, code) {
  const prof = phoneProfiles()[phone];
  if (!prof || !prof.username) return false;
  const r = await authPost('/api/complete-register', { phone, code, displayName: prof.displayName || prof.username, username: prof.username });
  const d = await r.json().catch(() => ({}));
  if (d.token && d.me) { finishLogin(d); return true; }
  return false;
}
$('auth-send').onclick = async () => {
  if (AUTH_PHONE_OFF) { showAuthStep('pass'); return authErr('ورود با شماره موبایل (OTP) موقتاً غیرفعال است'); }
  if (authBusy) return;
  const raw = authPhone.value.trim();
  const phone = normalizePhoneDisplay(raw);
  if (!/^09\d{9}$/.test(phone)) return authErr('شماره موبایل معتبر نیست (باید با ۰۹ شروع شود و ۱۱ رقم باشد)');
  authBusyState(true);
  try { const r = await authPost('/api/send-code', { phone }); const d = await r.json().catch(() => ({}));
    if (!r.ok) { authErr(d.error || 'درخواست انجام نشد؛ دوباره تلاش کن'); authBusyState(false); return; } authPhoneVal = phone;
    // حالت تست بدون کد: اگر حساب موجود باشد مستقیم وارد می‌شویم؛ وگرنه فقط نام/آیدی می‌خواهیم
    if (d.token && d.me) { authBusyState(false); return finishLogin(d); }
    if (d.needsName) {
      authName.value = phoneProfiles()[authPhoneVal] ? (phoneProfiles()[authPhoneVal].displayName || '') : '';
      authUname.value = phoneProfiles()[authPhoneVal] ? (phoneProfiles()[authPhoneVal].username || '') : '';
      $('auth-phone-label').textContent = phone;
      authBusyState(false);
      return showAuthStep('name');
    }
    $('auth-phone-label').textContent = 'شماره ' + phone + ' — کد ورود در همین صفحه آمده است:';
    showAuthStep('code'); authBusyState(false);
    const shown = $('auth-shown-code');
    if (d.devCode) { shown.textContent = d.devCode; shown.classList.remove('hidden'); authCode.value = d.devCode; }
    else { shown.classList.add('hidden'); authCode.value = '';
      if (d.note) authErr(d.note, true); else authErr('کد به صورت پیامک به این شماره ارسال شد؛ اگر پیامک در دسترس نیست روی سرور VX_HIDE_CODE را بردار.', true); }
  } catch (e) { authErr(authNetErrText()); authBusyState(false); }
};
$('auth-verify').onclick = async () => {
  if (AUTH_PHONE_OFF) { showAuthStep('pass'); return authErr('ورود با شماره موبایل (OTP) موقتاً غیرفعال است'); }
  if (authBusy) return;
  const code = authCode.value.trim();
  if (!/^\d{6}$/.test(code)) return authErr('کد باید ۶ رقمی باشد');
  authBusyState(true);
  try {
    const r = await authPost('/api/verify-code', { phone: authPhoneVal, code });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { authBusyState(false); return authErr(d.error || 'کد درست نیست؛ دوباره تلاش کن'); }
    if (d.token) { authBusyState(false); return finishLogin(d); }
    if (d.needsName) {
      // اگر این شماره قبلاً در همین دستگاه ثبت شده بود، بدون پرسیدن دوباره وارد می‌شویم
      const auto = await autoCompleteRegister(authPhoneVal, code);
      authBusyState(false);
      if (auto) return;
      authName.value = phoneProfiles()[authPhoneVal] ? (phoneProfiles()[authPhoneVal].displayName || '') : '';
      authUname.value = phoneProfiles()[authPhoneVal] ? (phoneProfiles()[authPhoneVal].username || '') : '';
      return showAuthStep('name');
    }
    authBusyState(false);
  } catch (e) { authBusyState(false); authErr(authNetErrText()); }
};
$('auth-finish').onclick = async () => {
  if (AUTH_PHONE_OFF) { showAuthStep('pass'); return authErr('ورود با شماره موبایل (OTP) موقتاً غیرفعال است'); }
  if (authBusy) return;
  const displayName = authName.value.trim();
  if (displayName.length < 2) return authErr('نام نمایشی حداقل ۲ حرف باشد');
  authBusyState(true);
  try { const uname = authUname.value.trim().replace(/^@/, ''); const r = await authPost('/api/complete-register', { phone: authPhoneVal, code: authCode.value.trim(), displayName, username: (uname || '') }); const d = await r.json().catch(() => ({}));
    authBusyState(false);
    if (!r.ok) return authErr(d.error || 'ثبت‌نام انجام نشد؛ دوباره تلاش کن'); if (d.token && d.me) { savePhoneProfile(authPhoneVal, d.me.username, d.me.displayName); return finishLogin(d); } if (d.pending) { authErr(d.message || 'درخواست ثبت شد؛ منتظر تایید ادمین', true); return; }
  } catch (e) { authBusyState(false); authErr(authNetErrText()); }
};
$('auth-to-pass').onclick = () => showAuthStep('pass');
$('auth-pass-to-phone').onclick = () => { if (AUTH_PHONE_OFF) authErr('ورود با شماره موبایل (OTP) موقتاً غیرفعال است — از نام کاربری و رمز عبور استفاده کن'); else showAuthStep('phone'); };
$('auth-pass-login').onclick = async () => {
  if (authBusy) return;
  const username = $('auth-pass-username').value.trim();
  const password = $('auth-pass-password').value;
  if (!username) return authErr('نام کاربری را وارد کنید');
  if (!password) return authErr('رمز عبور را وارد کنید');
  authBusyState(true);
  try {
    const r = await authPost('/api/login', { username, password });
    const d = await r.json().catch(() => ({}));
    authBusyState(false);
    if (!r.ok) { authErr(d.error || 'نام کاربری یا رمز عبور درست نیست'); return; }
    authPhoneVal = '';
    return finishLogin(d);
  } catch (e) { authBusyState(false); authErr(authNetErrText()); }
};
authPhone.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('auth-send').click(); });
authCode.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('auth-verify').click(); });
authName.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('auth-finish').click(); });
const authPU = $('auth-pass-username'), authPP = $('auth-pass-password');
if (authPU) authPU.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('auth-pass-login').click(); });
if (authPP) authPP.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('auth-pass-login').click(); });

// Bug Hunt: Phone+OTP بسته — پنل شماره به‌صورت غیرفعال/هشدار نمایش داده می‌شود و پیش‌فرض ورود رمز عبور است.
if (AUTH_PHONE_OFF) {
  const offNote = $('auth-phone-off');
  if (offNote) offNote.classList.remove('hidden');
  $('auth-phone').disabled = true;
  $('auth-send').disabled = true;
  const ptp = $('auth-pass-to-phone');
  if (ptp) ptp.textContent = 'ورود با شماره موبایل (غیرفعال)';
  showAuthStep('pass');
}

/* APPEARANCE */
function applyAppearance() {
  const D = window.VXDesign;
  if (D) {
    /* VXDesign is the single writer for theme/pref, accent, aurora, radius, etc.
       Never reset theme/pref to a default here — read from the authoritative state. */
    try {
      if (typeof D.setAccent === 'function') D.setAccent(localStorage.getItem('vx_accent') || D.accent || 'blue', localStorage.getItem('vx_accent_custom') || D.accentCustom || '');
      if (typeof D.setFont === 'function') D.setFont(localStorage.getItem('vx_font') || D.font || 'default');
    } catch (e) {}
  } else {
    // Fallback only; bootstrap/design.js should have set theme already.
    const pref = (function(){ try { return localStorage.getItem('vx_theme_pref'); } catch(e){ return null; } })();
    if (!pref) {
      let th = 'night'; try { th = localStorage.getItem('vx_theme') || 'night'; } catch(e){}
      if (th === 'night' || th === 'cyber' || !th) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', th);
    }
    let acc = 'blue'; try { acc = localStorage.getItem('vx_accent') || 'blue'; } catch(e){}
    document.documentElement.setAttribute('data-accent', acc);
  }
  const fs = state.fontScale || 14;
  document.documentElement.style.fontSize = fs + 'px';
  applyBackground();
  let fontKey = 'default'; try { fontKey = localStorage.getItem('vx_font') || 'default'; } catch(e){}
  const FONT_MAP = { default: '', mono: '"JetBrains Mono","Vazirmatn",ui-monospace,monospace', round: '"Nunito","Vazirmatn",system-ui,sans-serif', vazir: '"Vazirmatn","Inter",system-ui,sans-serif' };
  document.body.style.fontFamily = FONT_MAP[fontKey] || '';
}
applyAppearance();

/* ═══════════ SETTINGS SYNC (phase 5E) ═══════════
   Server keeps the authoritative `user.settings` document (privacy,
   notifications, data, appearance, language, chat). The client mirrors it in a
   local cache, applies appearance instantly, and POSTs only the changed paths
   (debounced) to /api/profile/settings. The server also broadcasts
   `settings-updated` over WS so a change on one device lands on the others. */
const VX_SETTINGS_DEFAULTS = {
  privacy: { lastSeen: 'everybody', profilePhoto: 'everybody', bio: 'everybody', birthday: 'contacts', phone: 'nobody', readReceipts: true, presence: true, messages: 'everybody', typing: true, alwaysShare: [], neverShare: [] },
  notifications: { enabled: true, sound: true, preview: true },
  data: { autoDownloadPhotos: true, autoDownloadVideos: false, saveData: false },
  appearance: { theme: 'night', accent: 'blue', bubbleRadius: 'round', reduceGlass: false, aurora: true, power: 'auto', animations: true, wallMotion: false },
  language: { code: 'fa', translateEnabled: false },
  chat: { showTyping: true, enterToSend: true },
  security: { passcode: false, autoLock: 'off', twoFactor: false, twoFactorHint: '', twoFactorRecoveryEmail: '', deleteMessages: 'off', inactiveDelete: 'off', sessionLimit: 0 },
  ai: { enabled: true },
};
function vxSetPath(obj, path, val) {
  const parts = path.split('.'); let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {}; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = val; return obj;
}
function vxDeepMerge(base, patch) {
  const out = (base && typeof base === 'object' && !Array.isArray(base)) ? JSON.parse(JSON.stringify(base)) : {};
  for (const k of Object.keys(patch || {})) {
    const v = patch[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = vxDeepMerge(out[k], v); else out[k] = v;
  }
  return out;
}
const VXSettings = {
  _cache: null, _pending: {}, _timer: null, _loaded: false,
  /* Phase 6: settings broadcast identity. Every flush carries (clientId, rev)
     so a device can recognise and ignore its own echo and every stale frame,
     instead of re-rendering the settings page on a remote write. */
  clientId: 'c' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
  rev: 0, lastFlushAt: 0, lastAppliedRev: 0, lastSentRev: 0,
  get(path, fallback) {
    const read = (src) => path.split('.').reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, src);
    const v = read(this._cache || {});
    if (v !== undefined) return v;
    const dv = read(VX_SETTINGS_DEFAULTS);
    return dv !== undefined ? dv : fallback;
  },
  cache() { return this._cache || JSON.parse(JSON.stringify(VX_SETTINGS_DEFAULTS)); },
  async load() {
    try {
      const r = await api('/api/profile/settings');
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      if (!d.settings) return;
      /* Capture device appearance BEFORE adopting. Theme pref is local-first:
         an explicit/local pref must never be overwritten by server default/old. */
      const localPref = (function(){ try { return localStorage.getItem('vx_theme_pref'); } catch(e){ return null; } })();
      const cap = {
        theme: (window.VXDesign && window.VXDesign.theme) || localStorage.getItem('vx_theme') || 'night',
        accent: localStorage.getItem('vx_accent') || 'blue',
        bubbleRadius: (window.VXDesign && window.VXDesign.bubbleRadius) || 'round',
        aurora: window.VXDesign ? !!window.VXDesign.aurora : true,
        reduceGlass: window.VXDesign ? !!window.VXDesign.reduceGlass : false,
        power: (window.VXDesign && window.VXDesign.power) || 'auto',
        animations: window.VXDesign ? !!window.VXDesign.animations : true,
        wallMotion: window.VXDesign ? !!window.VXDesign.wallMotion : false,
      };
      this.adopt(d.settings, { silent: true, keepTheme: true });
      const sa = (d.stored && d.stored.appearance) || null;
      const finalApp = {};
      for (const k of Object.keys(VX_SETTINGS_DEFAULTS.appearance)) {
        if (k === 'theme') {
          // Local pref/key exists (bootstrap/migration always sets it) => never overwrite with server.
          // Only seed from server if truly no local pref key existed.
          if (localPref) finalApp[k] = cap[k];
          else if (sa && sa[k] !== undefined) finalApp[k] = sa[k];
          else finalApp[k] = cap[k];
        } else {
          finalApp[k] = (sa && sa[k] !== undefined) ? sa[k] : cap[k];
        }
      }
      vxSetPath(this._cache, 'appearance', finalApp);
      this.applyAppearance({ keepTheme: true });
      if (!sa) this.flush();
    } catch (e) {}
  },
  adopt(settings, opts) {
    opts = opts || {};
    const prevTheme = (window.VXDesign && window.VXDesign.theme) || (function(){ try { return localStorage.getItem('vx_theme'); } catch(e){ return null; } })();
    this._cache = vxDeepMerge(VX_SETTINGS_DEFAULTS, settings || {});
    this._loaded = true;
    if (opts.keepTheme && prevTheme) {
      try { vxSetPath(this._cache, 'appearance.theme', prevTheme); } catch(e){}
    }
    this.applyAppearance(opts);
    /* Phase 6: a remote settings write must never rebuild the settings view.
       Patching the handful of live controls in place keeps scroll, focus and
       the back stack exactly where the user left them. */
    if (!opts.silent) this.patchControls();
  },
  /* Re-render the open settings DETAIL pane only, preserving both scroll
     positions and the focused control. Used when a remote write changed a path
     that has no direct control mapping below. */
  softRerender() {
    if (state.nav !== 'settings') return;
    const wrap = document.querySelector('.view-body');
    const pane = wrap && wrap.querySelector('.settings-sub');
    if (!pane) return;
    const scroller = pane.querySelector('.settings-pane-nav') || pane;
    const top = scroller.scrollTop;
    const viewTop = wrap.scrollTop;
    const ae = document.activeElement;
    const focusId = ae && ae.id && pane.contains(ae) ? ae.id : null;
    const selStart = focusId && typeof ae.selectionStart === 'number' ? ae.selectionStart : null;
    try { renderSettingsPage(state.settingsCat, state.settingsSub || null, wrap); } catch (e) { return; }
    const pane2 = wrap.querySelector('.settings-sub');
    if (!pane2) return;
    const scroller2 = pane2.querySelector('.settings-pane-nav') || pane2;
    scroller2.scrollTop = top; wrap.scrollTop = viewTop;
    if (focusId) {
      const el = pane2.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(focusId) : focusId));
      if (el) { try { el.focus({ preventScroll: true }); if (selStart !== null && el.setSelectionRange) el.setSelectionRange(selStart, selStart); } catch (e) {} }
    }
  },
  /* Map the live controls back onto settings paths without a DOM rebuild. */
  patchControls() {
    if (state.nav !== 'settings') return;
    let patched = 0, unmapped = false;
    document.querySelectorAll('.view-body [data-set-path]').forEach((el) => {
      const path = el.dataset.setPath;
      const v = this.get(path);
      const kind = el.dataset.setType || (el.type === 'checkbox' ? 'bool' : 'value');
      if (kind === 'bool') { if (typeof v === 'boolean' && el.checked !== v) { el.checked = v; patched++; } }
      else if (kind === 'value') { const s = v == null ? '' : String(v); if (el.value !== s && el.tagName !== 'BUTTON') { el.value = s; patched++; } }
      else if (kind === 'radio') { const on = String(v) === el.value; if (el.checked !== on) { el.checked = on; patched++; } }
      else if (kind === 'chip') { const list = Array.isArray(v) ? v : [v]; const on = list.some((x) => String(x) === (el.dataset.setValue || '')); if (el.classList.contains('on') !== on) { el.classList.toggle('on', on); patched++; } }
    });
    document.querySelectorAll('.view-body [data-set-toggle]').forEach((sw) => {
      const inp = sw.querySelector('input[type=checkbox]');
      if (!inp) return;
      const v = this.get(inp.dataset.setPath || sw.dataset.setToggle);
      if (typeof v === 'boolean' && inp.checked !== v) { inp.checked = v; patched++; }
    });
    if (!patched) unmapped = !!document.querySelector('.view-body .settings-sub input, .view-body .settings-sub .chip');
    if (unmapped) this.softRerender();
  },

  set(path, value) {
    if (!this._cache) this._cache = JSON.parse(JSON.stringify(VX_SETTINGS_DEFAULTS));
    vxSetPath(this._cache, path, value);
    vxSetPath(this._pending, path, value);
    this.applyAppearance();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 400);
  },
  async flush() {
    const patch = this._pending; this._pending = {};
    if (!Object.keys(patch).length) return;
    /* Phase 6: stamp every write with (clientId, rev). The server echoes both, so
       the WS handler can drop our own broadcast and any out-of-order frame. */
    const rev = ++this.rev;
    this.lastSentRev = rev;
    try {
      const r = await api('/api/profile/settings', { method: 'POST', body: JSON.stringify({ settings: patch, clientId: this.clientId, rev: rev }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { if (d.error) toast(d.error); this.load(); return; }
      if (d.settings) this._cache = vxDeepMerge(VX_SETTINGS_DEFAULTS, d.settings);
      if (Number(d.rev) > this.lastAppliedRev) this.lastAppliedRev = Number(d.rev);
      this.lastFlushAt = Date.now();
    } catch (e) {}
  },
  /* Mirror appearance to localStorage/Design. Theme is controlled by VXDesign pref
     (system/light/dark/schedule) and must not be reset to defaults here. */
  applyAppearance(opts) {
    opts = opts || {};
    const a = (this._cache && this._cache.appearance) || VX_SETTINGS_DEFAULTS.appearance;
    try {
      if (!opts.keepTheme && a.theme && !localStorage.getItem('vx_theme_pref')) {
        localStorage.setItem('vx_theme', a.theme);
      }
      if (a.accent) localStorage.setItem('vx_accent', a.accent);
    } catch (e) {}
    const D = window.VXDesign;
    if (D) {
      if (!opts.keepTheme && a.theme && !localStorage.getItem('vx_theme_pref')) {
        try { D.setTheme(a.theme); } catch(e){}
      }
      if (typeof a.bubbleRadius === 'string') D.setBubbleRadius(a.bubbleRadius);
      if (typeof a.aurora === 'boolean') D.setAurora(a.aurora);
      if (typeof a.reduceGlass === 'boolean') D.setReduceGlass(a.reduceGlass);
      if (typeof a.power === 'string' && typeof D.setPower === 'function') D.setPower(a.power);
      if (typeof a.animations === 'boolean' && typeof D.setAnimations === 'function') D.setAnimations(a.animations);
      if (typeof a.wallMotion === 'boolean' && typeof D.setWallMotion === 'function') D.setWallMotion(a.wallMotion);
    }
    applyAppearance();
  },
};

/* ENTER */
function enterApp() {
  try { window.__vortexAuthAmbient && window.__vortexAuthAmbient.stop && window.__vortexAuthAmbient.stop(); } catch(e) {}
  try { window.__uridoxNeural && window.__uridoxNeural.stop && window.__uridoxNeural.stop(); } catch(e) {}
  $('auth-screen').classList.add('hidden'); $('app').classList.remove('hidden');
  /* deep link / view restore */
  const deep = urlRoom();
  const _sp = new URLSearchParams(location.search);
  const _deepView = _sp.get('view');
  /* لینک‌های دعوت و نمایه از سرور به /app?join=... یا /app?profile=... هدایت می‌شوند.
     اگر همین ابتدا ذخیره نشوند، syncUrl پایین‌تر query را پاک می‌کند. */
  const _joinParam = (_sp.get('join') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (_joinParam) { try { localStorage.setItem('vx_group_invite', _joinParam); } catch (e) {} }
  const _profParam = (_sp.get('profile') || '').trim();
  if (_profParam && /^[A-Za-z0-9_]{1,64}$/.test(_profParam)) state._deepProfile = _profParam;
  if (deep) state._deepRoom = deep;
  if (_deepView === 'settings') {
    state.settingsCat = (typeof resolveCat === 'function' ? resolveCat(_sp.get('cat') || 'main') : (_sp.get('cat') || 'main'));
    state.settingsSub = _sp.get('sub') || null;
    state._deepView = 'settings';
  }
  if (!_deepView) syncUrl(deep, { replace: true });
  wireDesignControls(); renderDesignControls();
  state.userFolders = null; // reload per-account folders now that state.me is known
  renderFolderBar();
  renderNav(); renderDock(); buildChatList(); hydrateRooms().then(() => buildChatList()); renderConvEmpty(); connectWS(); applyVX();
  VXSettings.load();
  restoreScheduled();
  showImpersonateBanner();
  if (isMobile()) { $('chat-list-column').classList.remove('m-open'); $('conversation').classList.remove('chat-open'); }
  initRoomOpenMirror();
  initKeyboardHide();
  initModalHide();
  try { updateBottomNav(); } catch (e) {}
  try { initCalls(); } catch(e) { console.warn('initCalls failed', e); }
  if (state.me.isAdmin) {
    api('/api/admin/users').then((r) => r.json()).then((d) => { if (d.users) { state.users = d.users; buildChatList(); } }).catch(() => {});
    api('/api/admin/requests').then((r) => r.json()).then((d) => { const list = (d.requests || []).filter((s) => s.status === 'pending'); state.signupCount = list.length; renderNav(); }).catch(() => {});
  }
  if (state._deepView === 'settings' && !deep) {
    try { switchNav('settings'); } catch(e) {}
  }
  if (pinIsSet()) pinShow('login');
}

/* The floating bottom pill (chats/contacts/settings/profile) is `position:fixed`
   and would otherwise sit ON TOP of the chat composer on phones — you could not
   type. Mirror the "a real room is open" state onto <body> so CSS can hide the
   pill (Telegram-style) only while an actual conversation is open, without
   hiding it on the settings/profile/contacts views (which also reuse the
   .chat-open slide class). One observer covers every place that toggles it. */
function initRoomOpenMirror() {
  const conv = $('conversation');
  if (!conv || conv._vxRoomMirror) return;
  conv._vxRoomMirror = true;
  const apply = () => {
    const open = isMobile() && !!(state && state.room) && conv.classList.contains('chat-open');
    document.body.classList.toggle('vx-room-open', open);
  };
  new MutationObserver(apply).observe(conv, { attributes: true, attributeFilter: ['class'] });
  apply();
}

/* Hide bottom nav when on-screen keyboard opens (visualViewport resize) */
function initKeyboardHide() {
  if (!window.visualViewport || window.__vxKbHideInit) return;
  window.__vxKbHideInit = true;
  const apply = () => {
    const keyboardOpen = vxKeyboardOpen();
    document.body.classList.toggle('keyboard-open', keyboardOpen);
    if (keyboardOpen) document.body.classList.remove('has-bottom-nav');
    else updateBottomNav();
  };
  window.visualViewport.addEventListener('resize', apply);
  window.visualViewport.addEventListener('scroll', apply);
  apply();
}

/* Hide bottom nav when modals/sheets open */
function initModalHide() {
  if (window.__vxModalHideInit) return;
  window.__vxModalHideInit = true;
  const apply = () => {
    const hasModal = !!document.querySelector('.modal-ov, .u-pop, .sheet, .media-viewer, .img-viewer, .rec-ui, .lightbox');
    if (hasModal) document.body.classList.remove('has-bottom-nav');
    else updateBottomNav();
  };
  new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
  apply();
}

/* ═══════════ PIN LOCK ═══════════ */
const PIN_LS = 'vx_pin';
const PIN_LEN = 6;
let _pinBuf = '';
let _pinMode = 'login';
let _pinErrTimer = null;
function pinIsSet() { return !!localStorage.getItem(PIN_LS); }
async function pinHash(pin) {
  if (window.crypto && crypto.subtle && crypto.subtle.digest) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return pin;
}
async function pinVerify(pin) {
  const h = await pinHash(pin);
  const stored = localStorage.getItem(PIN_LS);
  return h === stored;
}
function pinClearErr() {
  const err = document.getElementById('pin-err'); if (err) err.textContent = '';
  document.querySelectorAll('.pin-dots span.err').forEach((s) => s.classList.remove('err'));
}
function pinUpdateDots() {
  const dots = document.querySelectorAll('#pin-screen .pin-dots span');
  dots.forEach((d, i) => { d.classList.toggle('on', i < _pinBuf.length); });
}
function pinCreateScreen() {
  if ($('pin-screen')) return;
  const pin = document.createElement('div'); pin.id = 'pin-screen'; pin.className = 'hidden';
  pin.innerHTML = '<div class="pin-backdrop"></div>' +
    '<div class="pin-card">' +
    '<div class="pin-title" id="pin-title">یک PIN وارد کنید</div>' +
    '<div class="pin-sub">برای ورود به URIDOX Messenger</div>' +
    '<div class="pin-dots"></div>' +
    '<div class="pin-err" id="pin-err"></div>' +
    '<div class="pin-keypad"></div>' +
    '<div class="pin-forgot" id="pin-forgot">فراموشی PIN؟</div>' +
    '</div>';
  document.body.appendChild(pin);
  const pad = pin.querySelector('.pin-keypad');
  const layout = ['1','2','3','4','5','6','7','8','9','—','0','←'];
  layout.forEach((n) => {
    const b = document.createElement('button'); b.className = 'pin-key';
    if (n === '—') { b.className += ' empty'; }
    else if (n === '←') { b.innerHTML = ic('delete'); b.className += ' back'; }
    else b.textContent = n;
    if (n !== '—') {
      b.onclick = () => {
        if (n === '←') pinBackspace(); else pinInput(n);
      };
    }
    pad.appendChild(b);
  });
  pin.querySelector('.pin-backdrop').onclick = () => { /* don't close by click */ };
  $('pin-forgot').onclick = () => { pinHide(); $('auth-screen').classList.remove('hidden'); $('app').classList.add('hidden'); };
  for (let i = 0; i < PIN_LEN; i++) { const s = document.createElement('span'); pin.querySelector('.pin-dots').appendChild(s); }
}
function pinShow(mode) {
  pinCreateScreen();
  _pinMode = mode; _pinBuf = ''; pinClearErr(); pinUpdateDots();
  const title = $('pin-title');
  if (mode === 'set') { title.textContent = 'تنظیم PIN'; $('pin-sub').textContent = 'یک PIN ۶ رقمی انتخاب کنید'; }
  else if (mode === 'change') { title.textContent = 'تغییر PIN'; $('pin-sub').textContent = 'PIN جدید را وارد کنید'; }
  else { title.textContent = 'PIN وارد کنید'; $('pin-sub').textContent = 'برای ورود به URIDOX Messenger'; }
  $('pin-screen').classList.remove('hidden');
}
function pinHide() { const s = $('pin-screen'); if (s) s.classList.add('hidden'); }
function pinInput(digit) {
  if (_pinBuf.length >= PIN_LEN) return;
  _pinBuf += digit; pinUpdateDots(); pinClearErr();
  if (_pinBuf.length === PIN_LEN) {
    if (_pinMode === 'login') pinLogin();
    else pinSet();
  }
}
function pinBackspace() {
  if (!_pinBuf.length) return;
  _pinBuf = _pinBuf.slice(0, -1); pinUpdateDots(); pinClearErr();
}
async function pinLogin() {
  const ok = await pinVerify(_pinBuf);
  if (ok) { _pinBuf = ''; pinUpdateDots(); pinHide(); }
  else { pinShakeErr('PIN اشتباه است'); }
}
async function pinSet() {
  const h = await pinHash(_pinBuf);
  localStorage.setItem(PIN_LS, h);
  try { api('/api/profile/settings', { method: 'POST', body: JSON.stringify({ pinHash: h }) }); } catch (e) {}
  _pinBuf = ''; pinUpdateDots(); pinHide(); toast('PIN ذخیره شد');
}
function pinShakeErr(msg) {
  const err = $('pin-err'); if (err) err.textContent = msg;
  document.querySelectorAll('#pin-screen .pin-dots span').forEach((s) => s.classList.add('err'));
  clearTimeout(_pinErrTimer);
  _pinErrTimer = setTimeout(pinClearErr, 1200);
}
pinCreateScreen(); // ready before any login

/* NAV */
const NAV = [
  { id: 'chats', label: 'چت‌ها', icon: 'message-square' },
  { id: 'contacts', label: 'مخاطبین', icon: 'contact' },
  { id: 'communities', label: 'کامیونیتی‌ها', icon: 'users' },
  { id: 'channels', label: 'کانال‌ها', icon: 'megaphone' },
  { id: 'discover', label: 'کشف', icon: 'compass' },
  { id: 'ai', label: 'دستیار هوشمند', icon: 'sparkles' },
  { id: 'cloud', label: 'حافظه ابری', icon: 'cloud' },
  { id: 'tasks', label: 'وظایف', icon: 'check-square' },
  { id: 'calendar', label: 'تقویم', icon: 'calendar' },
  { id: 'users', label: 'کاربران', icon: 'users' },
  { id: 'signups', label: 'درخواست تغییر نام', icon: 'user-plus' },
  { id: 'stats', label: 'آمار', icon: 'bar-chart-2' },
  { id: 'audit', label: 'حسابرسی ادمین', icon: 'shield' },
  { id: 'reports', label: 'گزارش‌ها', icon: 'alert-triangle' },
  { id: 'bookmarks', label: 'نشان‌ها', icon: 'bookmark' },
  { id: 'saved', label: 'پیام‌های ذخیره‌شده', icon: 'bookmark' },
  { id: 'settings', label: 'تنظیمات', icon: 'settings' },
];
/* Stage 3 — Telegram-style empty state for the conversation column.
   Built once per login and re-shown whenever no room is open. Every node is
   created explicitly (no innerHTML with user data) and icons go through ic(). */
function renderConvEmpty() {
  const host = $('conv-empty');
  if (!host || host.dataset.built) return;
  host.dataset.built = '1';
  const wrap = document.createElement('div'); wrap.className = 'ce-wrap';
  const mark = document.createElement('div'); mark.className = 'ce-mark';
  mark.setAttribute('aria-hidden', 'true'); mark.textContent = 'U';
  const h = document.createElement('h2'); h.textContent = 'به URIDOX Messenger خوش آمدید';
  const p = document.createElement('p'); p.textContent = 'پیام‌رسان سریع و امن — گفت‌وگو، فایل، ویس و ری‌اکشن، همه در یک‌جا. برای شروع یک گفت‌وگو را انتخاب کنید.';
  const cta = document.createElement('div'); cta.className = 'ce-cta';
  const b1 = document.createElement('button'); b1.className = 'btn primary'; b1.type = 'button';
  b1.innerHTML = ic('square-pen') + '<span>شروع چت جدید</span>';
  b1.onclick = (e) => { e.stopPropagation(); openPencilMenu(e.currentTarget); };
  const b2 = document.createElement('button'); b2.className = 'btn ghost'; b2.type = 'button';
  b2.innerHTML = ic('megaphone') + '<span>کشف کانال‌ها</span>';
  b2.onclick = () => switchNav('discover');
  cta.append(b1, b2);
  const hints = document.createElement('div'); hints.className = 'ce-hints';
  hints.innerHTML = '<span>' + ic('search') + 'جست‌وجوی سریع Ctrl+K</span>'
    + '<span>' + ic('pin') + 'سنجاق گفت‌وگوی مهم</span>'
    + '<span>' + ic('lock') + 'گفت‌وگوی خصوصی و امن</span>';
  wrap.append(mark, h, p, cta, hints);
  host.appendChild(wrap);
  host.setAttribute('role', 'status');
  applyIcons(host);
}

/* The drawer is a stack of cards like every other list in the app, so the 17
   destinations are grouped under section labels instead of one flat run. */
const NAV_GROUPS = [
  { title: 'ناوبری', ids: ['chats', 'contacts', 'communities', 'channels', 'discover'] },
  { title: 'ابزارها', ids: ['ai', 'cloud', 'tasks', 'calendar', 'bookmarks', 'saved'] },
  { title: 'مدیریت', ids: ['users', 'signups', 'stats', 'audit', 'reports'] },
  { title: 'حساب', ids: ['settings'] },
];
function renderNav() {
  if (!state.me) return;
  const sc = $('nav-scroll'); sc.innerHTML = '';
  const nav = $('nav-profile');
  const av = avatarEl(state.me, 'sm'); av.id = 'nav-av'; nav.replaceChild(av, $('nav-av'));
  $('nav-name').textContent = state.me.displayName;
  nav.onclick = () => openOwnProfile();
  const adminOnly = ['users', 'signups', 'stats', 'reports', 'audit'];
  const cards = new Map();
  const cardFor = (title) => {
    if (cards.has(title)) return cards.get(title);
    const group = document.createElement('div'); group.className = 'nav-group';
    const sec = document.createElement('div'); sec.className = 'nav-sec'; sec.textContent = title;
    const card = document.createElement('div'); card.className = 'nav-card';
    group.append(sec, card);
    sc.appendChild(group);
    cards.set(title, card);
    return card;
  };
  NAV.forEach((n) => {
    if (adminOnly.includes(n.id) && !state.me.isAdmin) return;
    const g = NAV_GROUPS.find((x) => x.ids.includes(n.id));
    const card = cardFor(g ? g.title : 'بیشتر');
    const d = document.createElement('div'); d.className = 'nav-item' + (state.nav === n.id ? ' active' : '');
    d.dataset.nav = n.id; d.innerHTML = ic(n.icon) + '<span class="label">' + n.label + '</span>' + (n.id === 'ai' ? '<span class="nav-badge is-ai">AI</span>' : '') + (n.id === 'signups' && state.signupCount ? '<span class="nav-badge">' + state.signupCount + '</span>' : '');
    d.onclick = () => switchNav(n.id); card.appendChild(d);
  });
  luc();
}
$('nav-toggle').onclick = () => { $('nav-sidebar').classList.remove('m-open'); showScrim(false); };
$('nav-pencil').onclick = (e) => { e.stopPropagation(); openPencilMenu(e.currentTarget); };
/* Every menu in the app goes through VXMenu (public/tg/menu.js): one glass
   surface, one focus/keyboard contract, popover on desktop and bottom sheet
   on mobile. */
function vxMenu(anchor, items, ariaLabel, extra) {
  if (!window.VXMenu) return;
  VXMenu.open(Object.assign({ anchor: anchor, items: items, ariaLabel: ariaLabel }, extra || {}));
}
function openPencilMenu(anchor) {
  vxMenu(anchor, [
    { id: 'group', icon: 'square-pen', label: 'گروه جدید', onSelect: () => startGroup() },
    { id: 'channel', icon: 'folder', label: 'کانال جدید', onSelect: () => startGroup(true) },
  ], 'ساخت گروه یا کانال');
}
let pillScrollY = 0, pillHidden = false;
function onPillScroll() {
  /* The pill is the desktop navigation rail, parked at the inline-start edge:
     it never scrolls away. */
  if (window.innerWidth >= 700) { if (pillHidden) { pillHidden = false; document.body.classList.remove('vx-pill-hidden'); } return; }
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  const nav = state.nav || 'chats';
  const inViewMode = nav === 'contacts' || nav === 'settings' || nav === 'profile';
  if (inViewMode) {
    if (y > pillScrollY + 60 && !pillHidden) { pillHidden = true; document.body.classList.add('vx-pill-hidden'); }
    else if (y < pillScrollY - 30 && pillHidden) { pillHidden = false; document.body.classList.remove('vx-pill-hidden'); }
    pillScrollY = y;
  } else { pillHidden = false; document.body.classList.remove('vx-pill-hidden'); pillScrollY = y; }
}
window.addEventListener('scroll', onPillScroll, { passive: true });
function updateBottomNav() {
  const nav = state.nav || 'chats';
  const isTopLevel = (nav === 'chats' && !state.room) || nav === 'contacts' || nav === 'profile' || (nav === 'settings' && (state.settingsCat || 'main') === 'main');
  /* Hide when a room is open, on sub-pages, profile edit, search, media viewer, modals
     — and whenever the login screen is up (e.g. after a dead session was cleared). */
  const roomOpen = !!(state && state.room);
  const hasModal = !!document.querySelector('.modal-ov, .u-pop, .sheet, .media-viewer, .img-viewer');
  const authEl = $('auth-screen'), appEl = $('app');
  const loggedOut = !state.me || !!(authEl && !authEl.classList.contains('hidden')) || !appEl || appEl.classList.contains('hidden');
  const show = isTopLevel && !roomOpen && !hasModal && !loggedOut;
  document.body.classList.toggle('has-bottom-nav', show);
  if (typeof vxmSyncChrome === 'function') { try { vxmSyncChrome(); } catch (e) {} }
}
function switchNav(id) {
  state.nav = id;
  /* A profile panel can be stacked above the shell; close it before routing so
     "settings" never renders behind (or instead of) the profile. */
  try { if (window.VXUserInfo && window.VXUserInfo.close) window.VXUserInfo.close(); } catch (e) {}
  /* The docked info panel belongs to the chat context: leaving it open over
     contacts/settings is the "stale panel" bug reviewers saw at 1280. */
  try { if (window.VXGroupInfo && window.VXGroupInfo.close) window.VXGroupInfo.close(); } catch (e) {}
  updateBottomNav();
  if (id === 'settings') {
    // Restore from URL if present, otherwise default to main
    try {
      const p = new URLSearchParams(location.search);
      if (p.get('view') === 'settings') {
        state.settingsCat = resolveCat(p.get('cat') || 'main');
        state.settingsSub = p.get('sub') || null;
      } else {
        state.settingsCat = 'main';
        state.settingsSub = null;
      }
    } catch(e) { state.settingsCat = 'main'; state.settingsSub = null; }
    state.settingsFocus = null;
    state.settingsStack = [];
  } else {
    state.settingsCat = 'main';
    state.settingsSub = null;
    state.settingsFocus = null;
    state.settingsStack = [];
  }
  updateBottomNav();
  if (isMobile()) $('nav-sidebar').classList.remove('m-open');
  if (id === 'chats') { setMode('chats'); closeDrawers(); if (isMobile()) { $('conversation').classList.remove('chat-open'); } }
  else { setMode('view'); renderView(id); closeDrawers(); if (isMobile()) { $('conversation').classList.add('chat-open'); } }
  /* URL sync */
  if (id === 'settings') {
    try { setSettingsUrl(state.settingsCat || 'main', state.settingsSub || null, true); } catch(e) {}
  } else {
    syncUrl(id === 'chats' ? state.room : null, { view: id === 'chats' ? null : id });
  }
  document.querySelectorAll('.nav-item').forEach((e) => e.classList.toggle('active', e.dataset.nav === id));
  if (pillEl) requestAnimationFrame(() => syncPillIndicator(true));
  if (pillBtns.chats) syncPillBadge(totalUnread());
}
let viewHost = null;
function setMode(mode) {
  if (!viewHost) { viewHost = document.createElement('div'); viewHost.id = 'view-host'; viewHost.className = 'view hidden'; $('conversation').appendChild(viewHost); }
  const chat = mode === 'chats';
  if (chat) { viewHost.dataset.view = ''; viewHost.innerHTML = ''; }
  $('conv-empty').classList.toggle('hidden', chat ? !!state.room : true);
  if (chat && !state.room) renderConvEmpty();
  $('conv-main').classList.toggle('hidden', chat ? !state.room : true);
  viewHost.classList.toggle('hidden', chat);
  if (chat) { $('chat-list-column').classList.remove('hidden'); }
  else {
    /* Phase 5 columns: the list keeps its column beside a full view on wide
       screens; only the phone stacks (view over list). */
    if (isMobile()) $('chat-list-column').classList.add('hidden');
    /* on phones #conversation is translated off-screen until .chat-open — any
       view screen (settings, profile, contacts…) must reveal it too */
    if (isMobile()) $('conversation').classList.add('chat-open');
  }
  /* desktop/tablet grid: collapse the 320px chat-list track while a full view
     is on screen so it never reserves an empty band next to settings/profile */
  $('app').classList.toggle('app-view', !chat);
  $('app').dataset.vxView = chat ? '' : (viewHost.dataset.view || '');
  /* The bottom dock (and everything keyed off `body.has-bottom-nav`, including
     the install card's slot) follows the mode, not just the nav id: closing a
     room from the thread's chevron must bring the dock back. */
  if (typeof updateBottomNav === 'function') { try { updateBottomNav(); } catch (e) {} }
}

/* ── Phase 4: floating glass pill (replaces the old bottom dock) ──
   Four primary destinations: Chats / Contacts / Settings / Profile. Everything
   else (communities, channels, discover, AI, tasks, calendar, bookmarks) stays
   reachable from the sidebar drawer, so nothing is lost by promoting these four.

   The active highlight is a single element that translates between tabs rather
   than four separately-animated backgrounds: one composited transform instead of
   four, which is what keeps this smooth on a weak phone. */
const PILL_TABS = [
  { id: 'chats', label: 'چت‌ها', icon: 'message-square' },
  { id: 'contacts', label: 'مخاطبان', icon: 'contact' },
  { id: 'settings', label: 'تنظیمات', icon: 'settings' },
  { id: 'profile', label: 'پروفایل', icon: 'user' },
];
let pillEl = null, pillIndEl = null, pillBtns = {};

function buildPill() {
  if (pillEl) return pillEl;
  pillEl = document.createElement('nav');
  pillEl.className = 'vx-pill';
  pillEl.setAttribute('role', 'tablist');
  pillEl.setAttribute('aria-label', 'ناوبری اصلی');

  pillIndEl = document.createElement('div');
  pillIndEl.className = 'vx-pill-ind';
  pillEl.appendChild(pillIndEl);

  for (const t of PILL_TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vx-pill-btn';
    b.dataset.pill = t.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', 'false');
    b.setAttribute('aria-label', t.label);
    if (t.id === 'profile') {
      b.innerHTML = '<span class="vx-pill-av" aria-hidden="true">؟</span><span class="lb">' + esc(t.label) + '</span>';
    } else {
      b.innerHTML = ic(t.icon) + '<span class="lb">' + esc(t.label) + '</span>';
    }
    b.onclick = () => {
      if (t.id === 'profile') { try { openOwnProfile(); } catch (e) { switchNav('settings'); } return; }
      switchNav(t.id);
    };
    // Keyboard: Left/Right (RTL-aware) to move between tabs, Home/End to jump.
    b.onkeydown = (e) => movePillFocus(e, b);
    pillBtns[t.id] = b;
    const badge = document.createElement('span');
    badge.className = 'vx-pill-badge';
    badge.hidden = true;
    b.appendChild(badge);
    pillEl.appendChild(b);
  }
  document.body.appendChild(pillEl);
  syncPillOrientation();
  requestAnimationFrame(() => syncPillIndicator(false));
  return pillEl;
}

/* Phase 5: the same pill, laid out by the viewport. On a wide screen it is a
   vertical rail at the inline-start edge; the DOM, the tabs, the keyboard map
   and the indicator are untouched. */
function syncPillOrientation() {
  if (!pillEl) return;
  const vertical = window.innerWidth >= 700;
  pillEl.classList.toggle('vx-pill-vertical', vertical);
  syncPillIndicator(false);
}
let _pillOrientRaf = 0;
window.addEventListener('resize', () => {
  if (_pillOrientRaf) return;
  _pillOrientRaf = requestAnimationFrame(() => { _pillOrientRaf = 0; syncPillOrientation(); });
}, { passive: true });

function movePillFocus(e, from) {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (keys.indexOf(e.key) < 0) return;
  e.preventDefault();
  const list = PILL_TABS.map((t) => pillBtns[t.id]).filter(Boolean);
  const i = list.indexOf(from);
  let n = i;
  // ARIA: "next tab" is ArrowRight in ltr and ArrowLeft in rtl.
  const rtl = (pillEl && getComputedStyle(pillEl).direction === 'rtl');
  const next = rtl ? 'ArrowLeft' : 'ArrowRight';
  if (e.key === 'Home') n = 0;
  else if (e.key === 'End') n = list.length - 1;
  else n = (i + (e.key === next ? 1 : -1) + list.length) % list.length;
  const target = list[n];
  if (target) { target.focus(); }
}

/** Position the morphing highlight under the active tab. */
function syncPillIndicator(animate = true) {
  if (!pillEl || !pillIndEl) return;
  if (!animate) pillIndEl.style.transition = 'none';
  for (const t of PILL_TABS) {
    const b = pillBtns[t.id];
    if (!b) continue;
    const active = pillActiveId() === t.id;
    b.setAttribute('aria-selected', active ? 'true' : 'false');
    b.tabIndex = active ? 0 : -1;
  }
  const activeBtn = pillBtns[pillActiveId()] || pillBtns[PILL_TABS[0].id];
  if (activeBtn) {
    // Measure with rects (not offsetLeft): offsetLeft is direction-dependent and
    // the pill lays out right-to-left under fa, so rects are the only value that
    // is correct in both writing modes.
    const pr = pillEl.getBoundingClientRect();
    const br = activeBtn.getBoundingClientRect();
    if (pr.width > 0 && br.height > 0) {
      const cs = getComputedStyle(pillEl);
      if (pillEl.classList.contains('vx-pill-vertical')) {
        const bt = parseFloat(cs.borderTopWidth) || 0;
        pillIndEl.style.height = br.height + 'px';
        pillIndEl.style.width = '';
        pillIndEl.style.transform = 'translateY(' + Math.round(br.top - pr.top - bt) + 'px)';
      } else {
        const border = parseFloat(cs.borderLeftWidth) || 0;
        pillIndEl.style.height = '';
        pillIndEl.style.width = br.width + 'px';
        pillIndEl.style.transform = 'translateX(' + Math.round(br.left - pr.left - border) + 'px)';
      }
    }
  }
  if (!animate) {
    // force a reflow so the transition we just disabled does not linger
    void pillIndEl.offsetWidth;
    pillIndEl.style.transition = '';
  }
}
function pillActiveId() {
  // Profile is a page/modal, not a nav section. Any secondary nav
  // (discover, ai, tasks…) keeps Chats lit because that is the home family.
  return PILL_TABS.some((t) => t.id === state.nav) ? state.nav : 'chats';
}

/** Total unread across every room, for the pill's Chats badge. */
function totalUnread() {
  try {
    const S = (typeof VXSettings !== 'undefined') ? VXSettings : null;
    const mode = S ? (S.get('notifications.badgeMode') || 'chats') : 'chats';
    let n = 0;
    for (const rid of Object.keys(state.rooms || {})) {
      const r = state.rooms[rid];
      if (!r || r.archived) continue;
      const flags = (state.chatState && state.chatState[rid]) || {};
      if (isChatMutedActive(flags)) continue;
      const unread = computeUnread(rid, r) || 0;
      if (unread > 0) n += (mode === 'messages' ? unread : 1);
    }
    return n;
  } catch(e) { return 0; }
}
function syncPillBadge(total) {
  const b = pillBtns.chats;
  if (!b) return;
  const badge = b.querySelector('.vx-pill-badge');
  if (!badge) return;
  const n = Math.max(0, Number(total) || 0);
  badge.hidden = n <= 0;
  badge.textContent = n > 99 ? '۹۹+' : String(n);
}

function renderDock() {
  buildPill();
  // Profile avatar in the pill
  const av = pillBtns.profile && pillBtns.profile.querySelector('.vx-pill-av');
  if (av) {
    const u = state.me || {};
    av.textContent = '';
    if (u.avatar) { const img = document.createElement('img'); img.src = u.avatar; img.alt = ''; av.appendChild(img); }
    else av.textContent = initial(u.displayName || u.username || '?');
  }
  syncPillIndicator(false);
  syncPillBadge(totalUnread());
}

/* ── Phase 4: design controls (glass + power saving) ──
   The sidebar footer exposes the two switches that belong to the shell itself.
   They read/write VXDesign, which owns detection and persistence. Later slices
   surface the same state on the Power-saving page; these stay as the quick path. */
const POWER_MODES = [
  { id: 'auto', label: 'خودکار', hint: 'بر اساس توان دستگاه تعیین می‌شود' },
  { id: 'saver', label: 'ذخیره باتری', hint: 'بلور و جلوه‌های سنگین خاموش می‌شوند' },
  { id: 'full', label: 'کامل', hint: 'همه جلوه‌ها و بلور فعال' },
];
function renderDesignControls() {
  const g = $('nav-glass'), p = $('nav-power');
  if (!g || !p) return;
  const D = window.VXDesign;
  if (!D) { g.disabled = true; p.disabled = true; return; }
  const glass = !!D.glass;
  g.setAttribute('aria-pressed', glass ? 'true' : 'false');
  g.classList.toggle('is-off', !glass);
  g.setAttribute('aria-label', 'بلور شیشه‌ای ' + (glass ? 'روشن است؛ برای خاموش کردن' : 'خاموش است؛ برای روشن کردن') + ' کلیک کنید');

  const mode = D.power;
  const cur = POWER_MODES.find((m) => m.id === mode) || POWER_MODES[0];
  const lbl = p.querySelector('.label');
  if (lbl) lbl.textContent = cur.label;
  p.dataset.mode = mode;
  p.classList.toggle('is-on', mode === 'saver');
  p.setAttribute('aria-label', 'حالت مصرف انرژی: ' + cur.label + ' — ' + cur.hint + '؛ برای تغییر کلیک کنید');
}
let _designWired = false;
function wireDesignControls() {
  if (_designWired) return;
  _designWired = true;
  const g = $('nav-glass'), p = $('nav-power');
  if (g) g.onclick = () => { const D = window.VXDesign; if (D) { D.toggleGlass(); renderDesignControls(); toast(D.glass ? 'بلور روشن شد' : 'بلور خاموش شد'); } };
  if (p) p.onclick = () => {
    const D = window.VXDesign; if (!D) return;
    // auto → saver → full → auto : the common choice (saver) comes first
    const order = POWER_MODES.map((m) => m.id);
    const next = order[(order.indexOf(D.power) + 1) % order.length];
    D.setPower(next);
    renderDesignControls();
    const cur = POWER_MODES.find((m) => m.id === next) || POWER_MODES[0];
    toast('حالت انرژی: ' + cur.label);
  };
  window.addEventListener('vx-design', renderDesignControls);
}

/* WEBSOCKET */
/* Live delivery hardening: proxies (Render) drop idle sockets, which made an
   incoming message appear late (only after the 2.5s reconnect + reload). We now
   keep the socket warm with an app-level ping, reconnect with backoff + jitter,
   and pull anything missed the moment a reconnect completes. */
let wsRetry = 0, wsPingTimer = null, wsPongAt = 0, wsSawClose = false;
let _wsConnecting = false, _wsStopped = false, _wsRetryTimer = null, _wsConnToken = 0, _wsLastToast = 0, _disconnectToast = null;
function _wsBackoffMs(attempt, retryAfterSec) {
  const base = Math.min(30000, 1000 * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.floor(Math.random() * Math.max(250, Math.floor(base * 0.3)));
  const byAttempt = Math.min(30000, base + jitter);
  const byHeader = retryAfterSec > 0 ? Math.min(30000, Math.max(1000, Math.ceil(retryAfterSec * 1000))) : 0;
  return Math.max(byAttempt, byHeader);
}
function connectWS(force) {
  if (!state.token) return;
  if (_wsStopped && !force) return;
  if (_wsRetryTimer) { clearTimeout(_wsRetryTimer); _wsRetryTimer = null; }
  try {
    if (!force && state.ws && (state.ws.readyState === 0 || state.ws.readyState === 1)) return;
  } catch (e) {}
  if (_wsConnecting) return;
  const appVisible = (() => { try { return $('app') && !$('app').classList.contains('hidden'); } catch (e) { return true; } })();
  if (!appVisible) return;
  _wsConnecting = true;
  const token = ++_wsConnToken;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let ws;
  try {
    ws = new WebSocket(proto + '://' + location.host);
  } catch (e) {
    _wsConnecting = false;
    if (token !== _wsConnToken) return;
    const wait = _wsBackoffMs(wsRetry, 0);
    wsRetry++;
    if (wsRetry >= 6) {
      _wsStopped = true;
      try {
        if (typeof toast === 'function') {
          const msg = '\u0627\u062a\u0635\u0627\u0644 \u0628\u0647 \u0633\u0631\u0648\u0631 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062f. \u0644\u0637\u0641\u0627\u064b \u0628\u0639\u062f\u0627\u064b \u062f\u0648\u0628\u0627\u0631\u0647 \u062a\u0644\u0627\u0634 \u06a9\u0646\u06cc\u062f.';
          _disconnectToast = toast(msg, 'disconnect', { id: 'ws-disconnect', persistent: true });
        }
      } catch (e2) {}
      return;
    }
    _wsRetryTimer = setTimeout(() => { _wsRetryTimer = null; if (state.token && $('app') && !$('app').classList.contains('hidden')) connectWS(); }, wait);
    return;
  }
  state.ws = ws;
  ws.onopen = () => {
    _wsConnecting = false;
    if (token !== _wsConnToken || state.ws !== ws) { try { ws.close(); } catch (e) {} return; }
    try { ws.send(JSON.stringify({ type: 'auth', token: state.token })); } catch (e) {}
    wsPongAt = Date.now();
    if (wsPingTimer) clearInterval(wsPingTimer);
    wsPingTimer = setInterval(() => {
      if (token !== _wsConnToken || state.ws !== ws) { if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null; } return; }
      if (ws.readyState !== 1) return;
      /* Half-open guard: Render's proxy drops idle sockets without a close
         frame. 20s pings keep it warm; a single missed pong is normal, so only
         a full 90s of silence forces a clean reconnect. */
      if (Date.now() - wsPongAt > 90000) { try { ws.close(); } catch (e) {} return; }
      try { ws.send(JSON.stringify({ type: 'ping', t: Date.now() })); } catch (e) {}
    }, 20000);
  };
  ws.onmessage = (ev) => {
    if (state.ws !== ws) return;
    wsPongAt = Date.now();
    try { handleWS(JSON.parse(ev.data)); } catch (e) { try { console.error('WS:', e && e.stack ? e.stack : e); } catch (e2) {} }
  };
  ws.onclose = () => {
    _wsConnecting = false;
    if (token !== _wsConnToken || state.ws !== ws) {
      if (state.ws === ws) state.ws = null;
      return;
    }
    if (wsPingTimer) { clearInterval(wsPingTimer); wsPingTimer = null; }
    state.ws = null;
    wsSawClose = true;
    const wait = _wsBackoffMs(wsRetry, 0);
    wsRetry++;
    try {
      const visible = $('app') && !$('app').classList.contains('hidden');
      if (visible && typeof toast === 'function' && state.token) {
        const msg = (wsRetry >= 6 || _wsStopped)
          ? 'اتصال به سرور برقرار نشد. لطفاً بعداً دوباره تلاش کنید.'
          : 'اتصال قطع شد؛ در حال تلاش برای اتصال مجدد...';
        if (_disconnectToast && _disconnectToast.isConnected) {
          const m = _disconnectToast.querySelector('.toast-msg');
          if (m) m.textContent = msg; else _disconnectToast.textContent = msg;
          _disconnectToast.className = 'toast toast-disconnect';
        } else {
          _disconnectToast = toast(msg, 'disconnect', { id: 'ws-disconnect', persistent: true });
        }
      }
    } catch (e) {}
    if (wsRetry >= 6) {
      _wsStopped = true;
      return; // stop flood loop; will retry on next explicit connectWS(true)/visibility
    }
    _wsRetryTimer = setTimeout(() => {
      _wsRetryTimer = null;
      if (token === _wsConnToken && state.token && $('app') && !$('app').classList.contains('hidden')) connectWS();
    }, wait);
  };
  ws.onerror = () => { /* onclose drives the reconnect */ };
}
try {
  window.addEventListener('online', () => { if (_wsStopped) { _wsStopped = false; wsRetry = Math.max(0, wsRetry - 2); } try { connectWS(true); } catch(e){} });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && _wsStopped && state.token) {
      _wsStopped = false; wsRetry = Math.max(0, wsRetry - 2);
      try { connectWS(true); } catch(e){}
    }
  });
} catch(e){}
/* Fetch whatever was sent while the socket was down so nothing is missed. */
function resyncAfterReconnect() {
  const r = state.room && state.rooms[state.room];
  if (state.room && state.ws && state.ws.readyState === 1) {
    const after = r && r.last ? r.last.time : 0;
    try { state.ws.send(JSON.stringify({ type: 'history', roomId: state.room, after: after || 0 })); } catch (e) {}
  }
  scheduleChatListRefresh(40);
  scheduleRoomsPersist();
}
function handleWS(d) {
  switch (d.type) {
    case 'ready': state.me = d.me; state.groups = d.groups || []; state.chatState = d.chatState || {}; state.readState = d.readState || {}; state.pinned = d.pinned || {}; state.dmRooms = d.dmRooms || []; for (const [rid, pv] of Object.entries(d.previews || {})) { const pr = state.rooms[rid] || (state.rooms[rid] = { messages: [], last: null, unread: 0 }); if (pr.messages.length && !pr.previewOnly) { if (pv && (!pr.last || pv.time > pr.last.time)) { const idx = pr.messages.findIndex((m) => m.id === pv.id); if (idx >= 0) pr.messages[idx] = pv; else { pr.messages.push(pv); pr.lastSync = Date.now(); } pr.last = pv; } pr.unread = pv && (pv.unread !== undefined) ? pv.unread : pr.unread; } else { pr.messages = pv ? [pv] : []; pr.last = pv || null; pr.unread = pv ? (pv.unread || 0) : 0; pr.previewOnly = true; } } loadReactionConfig(); loadAiConfig(); loadTranslations(); loadTranscripts(); syncFoldersFromServer(); renderNav(); renderDock(); buildChatList(); scheduleRoomsPersist(); handleInviteFollow(); handleGroupInvite();
      /* Phase 6: `ready` repeats on every socket reconnect. Nothing here may
         rebuild a screen the user is looking at; the list rebuild above keeps
         its scroll and focus, and a reconnect must not touch the open room. */
      state._wsBooted = true;
      wsRetry = 0; _wsStopped = false;
      if (wsSawClose) {
        wsSawClose = false;
        try {
          /* «متصل شد» replaces «قطع شد» using the same toast id */
          _disconnectToast = toast('متصل شد', 'success', { id: 'ws-disconnect', duration: 2200 });
        } catch (e) { _disconnectToast = null; }
        try { resyncAfterReconnect(); } catch (e) {}
      } else {
        try { if (_disconnectToast) { _disconnectToast.remove(); _disconnectToast = null; } } catch (e) {}
      }
      try { flushOutbox(); } catch (e) {}
      /* چتِ لینک مستقیم فقط وقتی باز می‌شود که WebSocket آماده و احرازهویت شده باشد */
      if (state._deepRoom) { const deep = state._deepRoom; state._deepRoom = null; try { openRoom(deep, { fromHistory: true }); } catch (e) {} }
      /* لینک نمایه (/@username یا /user/username): پس از آماده‌شدن اپ پروفایل را باز کن */
      if (state._deepProfile) { const prof = state._deepProfile; state._deepProfile = null; try { openProfile(prof); } catch (e) {} }
      break;
    case 'users': state.users = d.users || []; scheduleChatListRefresh(); break;
    case 'pong': wsPongAt = Date.now(); break;
    case 'profile-updated': applyProfileUpdate(d); break;
    case 'groups': state.groups = d.groups || []; scheduleChatListRefresh(); break;
    case 'room-read': if (!state.readState[d.roomId]) state.readState[d.roomId] = {}; state.readState[d.roomId][d.username] = d.time; if (d.username === state.me.username && state.rooms[d.roomId]) state.rooms[d.roomId].unread = 0; scheduleChatListRefresh(); scheduleRoomsPersist(); refreshReadTicks(d.roomId); break;
    case 'history': {
      const hrid = d.roomId;
      if (d.incremental && state.rooms[hrid] && state.rooms[hrid].messages && state.rooms[hrid].messages.length && !state.rooms[hrid].previewOnly) {
        mergeHistory(state.rooms[hrid], d.messages || []);
        if (hrid !== state.room) { scheduleChatListRefresh(); scheduleRoomsPersist(); break; }
        if (!state.renderedRooms.has(hrid)) { $('messages').innerHTML = ''; state.lastDay = null; renderMessagesBatch((state.rooms[hrid].messages || []).slice(-MSG_RENDER_LIMIT)); renderReplyCounts(hrid); state.renderedRooms.add(hrid); insertUnreadDivider(hrid); }
        scheduleRoomsPersist();
        break;
      }
      if (hrid !== state.room) { cachePreview(hrid, d.messages); scheduleChatListRefresh(); break; }
      if (hrid) cachePreview(hrid, d.messages);
      if (!state.renderedRooms.has(hrid)) { $('messages').innerHTML = ''; state.lastDay = null; renderMessagesBatch((d.messages || []).slice(-MSG_RENDER_LIMIT)); renderReplyCounts(hrid); state.renderedRooms.add(hrid); insertUnreadDivider(hrid); }
      scheduleRoomsPersist();
      break;
    }
    case 'message': onNewMessage(d.message); scheduleRoomsPersist(); break;
    case 'message-ack': {
      removeOutbox(d.clientId);
      // Update pending message status
      const ackMsg = document.querySelector('.msg[data-id="' + d.clientId + '"] .msg-time');
      if (ackMsg && state.me) {
        const rid = state.room;
        if (rid && isReadByOther && isReadByOther(rid, {from: state.me.username, id: d.id})) {
          ackMsg.innerHTML = ic('check-check') + fmt(Date.now());
        } else {
          ackMsg.innerHTML = ic('check') + fmt(Date.now());
        }
        applyIcons(ackMsg);
      }
      break;
    }
    case 'message-updated': updateMessage(d); scheduleRoomsPersist(); break;
    case 'message-edited': {
      const rr = state.rooms[d.roomId]; if (rr) { const mm = rr.messages.find((x) => x.id === d.id); if (mm) { mm.content = d.content; mm.edited = true; if (Array.isArray(d.edits)) mm.edits = d.edits; } scheduleChatListRefresh(120); }
      const el = document.querySelector('[data-id="' + d.id + '"] .msg-body');
      if (el && typeof d.content === 'string') {
        el.innerHTML = formatText(d.content);
        const t = document.createElement('span'); t.className = 'msg-edited'; t.textContent = ' (ویرایش شد)'; el.appendChild(t);
      }
      const em = document.querySelector('[data-id="' + d.id + '"] .msg-meta'); if (em && !em.querySelector('.msg-ed')) { const ed = document.createElement('span'); ed.className = 'msg-ed'; ed.textContent = 'ویرایش‌شده'; em.insertBefore(ed, em.firstChild); }
      scheduleRoomsPersist();
      break;
    }
    case 'message-deleted': {
      state.deletedIds.add(d.id);
      if (_selectedMsgs.delete(d.id)) {
        renderSelectState();
        if (_selectedMsgs.size === 0) exitSelectMode();
        else renderSelectBar();
      }
      const el = document.querySelector('[data-id="' + d.id + '"]'); if (el) el.remove(); renderPinBar();
      if (d.roomId === state.room) updateMessagesEmpty();
      const rr = state.rooms[d.roomId]; if (rr) { rr.messages = rr.messages.filter((m) => m.id !== d.id); rr.last = rr.messages[rr.messages.length - 1] || null; scheduleChatListRefresh(120); scheduleRoomsPersist(); }
      refreshDeletedRefs(d.id);
      if (d.roomId === state.room) renderReplyCounts(d.roomId);
      break;
    }
    case 'added-to': toast('به «' + (d.name || 'گروه') + '» اضافه شدی'); buildChatList(); break;
    case 'ai-thinking': if (d.roomId === state.room) { const sub = $('conv-sub'); if (sub) sub.textContent = 'هوش مصنوعی در حال فکر کردن…'; } break;
    case 'pinned-updated':
      if (d.personal) { state.chatState = state.chatState || {}; state.chatState[d.roomId] = state.chatState[d.roomId] || {}; state.chatState[d.roomId].pinnedMsgs = d.ids; }
      else state.pinned[d.roomId] = d.ids;
      if (d.roomId === state.room) renderPinBar();
      break;
    case 'room-deleted': {
      delete state.rooms[d.roomId];
      delete state.chatState[d.roomId];
      delete state.readState[d.roomId];
      delete state.pinned[d.roomId];
      if (state.dmRooms) state.dmRooms = state.dmRooms.filter((r) => r !== d.roomId);
      if (state.room === d.roomId) {
        state.room = null;
        const m = $('messages'); if (m) m.innerHTML = '';
        showScrim(false);
      }
      buildChatList();
      break;
    }
    case 'typing': showTyping(d); break;
    case 'error': toast(d.text); break;
    case 'auth-failed': logout(true); break;
    case 'kicked': toast('حساب شما مسدود شد'); logout(true); break;
    case 'premium-changed': if (state.me) { state.me.isPremium = d.isPremium; if (d.entitlements) state.me.entitlements = d.entitlements; renderNav(); } break;
    case 'settings-updated': {
      /* Own echo or an out-of-order frame: update the cache quietly, never
         re-render, never scroll. Only a genuinely newer remote write patches
         the open controls in place. */
      if (!d.settings) break;
      if (d.clientId && d.clientId === VXSettings.clientId) { VXSettings.adopt(d.settings, { silent: true, keepTheme: true }); break; }
      const rev = Number(d.rev) || 0;
      if (rev && rev <= VXSettings.lastAppliedRev) break;
      if (rev) VXSettings.lastAppliedRev = rev;
      VXSettings.adopt(d.settings, { silent: false, keepTheme: true });
      break;
    }
    case 'rename-result': if (state.me) { if (d.approved) { state.me.displayName = d.displayName; toast('نام نمایشی شما تایید شد'); } else toast('درخواست تغییر نام شما رد شد'); renderNav(); } break;
    case 'call:invite': handleWSCall(d); break;
    case 'call:accept': handleWSCall(d); break;
    case 'call:decline': handleWSCall(d); break;
    case 'call:end': handleWSCall(d); break;
    case 'call:busy': handleWSCall(d); break;
  }
}

/* ROOMS */
function dmRoom(u) { if (!state.me) return ''; return 'dm:' + [state.me.username, u.username].sort().join('|'); }
function chatFlags(rid) { return state.chatState[rid] || {}; }
function allRoomIds() {
  if (!state.me) return [];
  const ids = new Set();
  state.groups.forEach((g) => ids.add('group:' + g.id));
  ids.add('dm:' + [state.me.username, BOT_USERNAME].sort().join('|'));
  if (state.me.isAdmin) state.users.filter((u) => u.username !== state.me.username).forEach((u) => ids.add(dmRoom(u)));
  else Object.keys(getContacts()).forEach((u) => ids.add(dmRoom({ username: u })));
  Object.keys(state.rooms).forEach((rid) => { if (state.rooms[rid] && state.rooms[rid].messages && state.rooms[rid].messages.length > 0) ids.add(rid); });
  (state.dmRooms || []).forEach((rid) => ids.add(rid));
  return [...ids];
}
function contactsKey() { return 'vx_contacts_' + (state.me ? state.me.username : ''); }
function getContacts() { try { return JSON.parse(localStorage.getItem(contactsKey()) || '{}'); } catch { return {}; } }
function saveContacts(c) { localStorage.setItem(contactsKey(), JSON.stringify(c)); }
function applyProfileUpdate(d) {
  if (!d || !d.username || !state.me) return;
  const p = d.user || {};
  if (d.username === state.me.username) {
    state.me = Object.assign({}, state.me, p);
    renderNav();
    const tv = document.getElementById('nav-name'); if (tv) tv.textContent = state.me.displayName;
  } else {
    if (typeof p.uid === 'number') state.uidCache[d.username] = p.uid;
    const idx = state.users.findIndex((u) => u.username === d.username);
    if (idx >= 0) state.users[idx] = Object.assign({}, state.users[idx], p);
  }
  if (p.displayName || p.avatar) {
    const c = getContacts();
    if (c[d.username] !== undefined && p.displayName) { c[d.username] = p.displayName; saveContacts(c); }
  }
  scheduleChatListRefresh(0);
  if (state.room) {
    const other = state.room.startsWith('dm:') ? state.room.slice(3).split('|').find((x) => x !== state.me.username) : null;
    if (other === d.username) renderRoomHeader();
  }
  const vh = document.querySelector('#view-host .profile-view');
  if (vh && vh.dataset && vh.dataset.uid === d.username) renderProfile(d.username);
}
function handleInviteFollow() {
  const inviter = localStorage.getItem('vx_inviter');
  if (!inviter || !state.me || inviter === state.me.username) return;
  localStorage.removeItem('vx_inviter');
  const c = getContacts(); c[inviter] = inviter; saveContacts(c);
  const cur = state.users.find((u) => u.username === inviter); if (cur && !(cur.displayName)) { cur.displayName = inviter; }
  toast('با @' + inviter + ' از لینک دعوت آشنا شدی');
  const rid = 'dm:' + [state.me.username, inviter].sort().join('|');
  setTimeout(() => openRoom(rid), 400);
}
function handleGroupInvite() {
  const token = localStorage.getItem('vx_group_invite');
  if (!token || !state.me) return;
  localStorage.removeItem('vx_group_invite');
  api('/api/groups/join/' + encodeURIComponent(token), { method: 'POST' }).then(async (r) => {
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) { toast((d.error || 'لینک دعوت نامعتبر')); return; }
    if (d.pending) {
      toast('درخواست عضویت ارسال شد؛ پس از تأیید ادمین وارد گروه می‌شوی');
      return;
    }
    const gname = (d.group && d.group.name) || 'گروه';
    toast(d.alreadyMember ? ('از قبل عضو «' + gname + '» هستی') : ('به «' + gname + '» پیوستی'));
    buildChatList();
    if (d.group && d.group.id) setTimeout(() => openRoom('group:' + d.group.id), 500);
  }).catch(() => toast('خطا در پیوستن به گروه'));
}
function cachePreview(rid, msgs) { const r = state.rooms[rid] || (state.rooms[rid] = { messages: [], last: null, unread: 0 }); r.messages = msgs; r.last = msgs[msgs.length - 1] || null; r.unread = 0; r.previewOnly = false; r.lastSync = Date.now(); }
function fetchPreviews() { allRoomIds().forEach((rid, i) => setTimeout(() => { if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: 'history', roomId: rid })); }, i * 60)); }

/* CHAT LIST
   Rebuilding must never move the reader: every refresh (WS reconnect, read
   receipt, presence) restores the scroll offset and the focused row, so a
   reconnect in the middle of a list no longer jumps to the top. */
function buildChatList() {
  if (!state.me) return;
  const host = $('cl-items');
  const top = host ? host.scrollTop : 0;
  const ae = document.activeElement;
  const focusRid = (host && ae && host.contains(ae) && ae.closest) ? (function () { const row = ae.closest('[data-room-id]'); return row ? row.dataset.roomId : null; })() : null;
  buildChatListRaw();
  const after = $('cl-items');
  if (after && top) after.scrollTop = top;
  if (focusRid && after) {
    const row = after.querySelector('[data-room-id="' + (window.CSS && CSS.escape ? CSS.escape(focusRid) : focusRid) + '"]');
    if (row) { try { row.focus({ preventScroll: true }); } catch (e) {} }
  }
}
function buildChatListRaw() {
  const wrap = $('cl-items');
  if (!wrap) return;
  if (!state.me) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = '';
  let rooms = allRoomIds().map((rid) => {
    const r = state.rooms[rid] || { messages: [], last: null, unread: 0 }; const last = r.last;
    let title = rid, sub = '', isGroup = rid.startsWith('group:'), isBot = false, online = false;
    if (isGroup) { const g = state.groups.find((x) => 'group:' + x.id === rid); title = g ? g.name : rid; sub = (g ? g.members.length : 0) + ' عضو'; }
    else { const other = rid.slice(3).split('|').find((p) => p !== state.me.username); isBot = other === BOT_USERNAME; const u = state.users.find((x) => x.username === other) || { username: other, displayName: getContacts()[other] || other }; title = isBot ? BOT_NAME : (u.displayName || other); if (state.me.isAdmin) { const fu = state.users.find((x) => x.username === other); online = fu ? !!fu.online && !fu.banned : false; } if (isBot) online = true; }
    const flags = chatFlags(rid); const unread = computeUnread(rid, r);
    const lastMsg = last ? (last.from === state.me.username ? 'شما: ' : '') + previewText(last) : 'چت را شروع کنید';
    return { rid, title, sub, lastMsg, lastTime: last ? last.time : 0, unread, online, pinned: flags.pinned === true, archived: !!flags.archived, muted: !!flags.muted, isBot, isGroup };
  });
  const f = state.chatFilter || 'all';
  rooms = rooms.filter((r) => roomMatchesFolder(r.rid, r, f));
  const blocked = (state.me && Array.isArray(state.me.blocked)) ? state.me.blocked : [];
  rooms = rooms.filter((r) => { if (r.isGroup || r.isBot) return true; const other = r.rid.slice(3).split('|').find((p) => p !== state.me.username); return !blocked.includes(other); });
  if (state.search) { const q = state.search.toLowerCase(); rooms = rooms.filter((r) => r.title.toLowerCase().includes(q)); }
  rooms.sort((a, b) => (b.pinned - a.pinned) || (b.lastTime - a.lastTime));
  const active = rooms.filter((r) => !r.archived);
  const archived = rooms.filter((r) => r.archived);
  const searchHits = !!(state.search && (state.userSearch.length || state.groupSearch.length));
  if (state.search && state.userSearch.length) {
    const head = document.createElement('div'); head.className = 'arch-head static'; head.innerHTML = ic('contact') + '<span>مخاطبین یافت‌شده (' + state.userSearch.length + ')</span>';
    wrap.appendChild(head);
    state.userSearch.forEach((u) => wrap.appendChild(searchUserItemEl(u)));
  }
  if (state.search && state.groupSearch.length) {
    const head = document.createElement('div'); head.className = 'arch-head'; head.innerHTML = ic('search') + '<span>گروه‌ها و کانال‌های یافت‌شده (' + state.groupSearch.length + ')</span>';
    wrap.appendChild(head);
    state.groupSearch.forEach((g) => wrap.appendChild(groupSearchItemEl(g)));
  }
  if (!active.length && !archived.length && !searchHits) {
    if (state.search || (state.chatFilter && state.chatFilter !== 'all')) {
      const isCustom = String(state.chatFilter).indexOf('f:') === 0;
      const inCustom = isCustom && (userFolders().find((x) => 'f:' + x.id === state.chatFilter) || {});
      wrap.innerHTML = '<div class="empty-state"><div class="es-ic">🔍</div><div class="es-title">چتی یافت نشد</div><div class="es-sub">'
        + (state.search
          ? 'برای «' + esc(state.search) + '» چیزی پیدا نشد'
          : (inCustom && inCustom.name
            ? 'هنوز چتی در پوشهٔ «' + esc(inCustom.name) + '» نیست'
            : 'در این دسته چتی وجود ندارد'))
        + '</div></div>';
      applyIcons(wrap);
      syncPillBadge(totalUnread());
      updateFolderCounts();
      return;
    }
    wrap.innerHTML = '<div class="empty-state"><div class="es-ic">💬</div><div class="es-title">چتی یافت نشد</div><div class="es-sub">یک گفتگو را شروع کنید یا از کانال‌های عمومی زیر بپیوندید</div></div><div class="explore-row" id="explore-row"><div class="skeleton" style="flex:0 0 148px;height:120px"></div><div class="skeleton" style="flex:0 0 148px;height:120px"></div><div class="skeleton" style="flex:0 0 148px;height:120px"></div></div>';
    loadExploreRow(wrap.querySelector('#explore-row'));
    applyIcons(wrap);
    syncPillBadge(totalUnread());
    updateFolderCounts();
    return;
  }
  if (archived.length) {
    const head = document.createElement('div'); head.className = 'arch-head'; head.innerHTML = ic('archive') + '<span>آرشیو (' + archived.length + ')</span>'; head.onclick = () => { state.archivedOpen = !state.archivedOpen; buildChatList(); };
    wrap.appendChild(head);
    if (state.archivedOpen) archived.forEach((r) => { const el = chatItemEl(r); el.classList.add('archived'); wrap.appendChild(el); });
  }
  active.forEach((r) => wrap.appendChild(chatItemEl(r)));
  applyIcons(wrap);
  syncPillBadge(totalUnread());
  updateFolderCounts();
}
const GROUP_CAT_LABELS = { tech: 'تکنولوژی', finance: 'مالی و ارز', sports: 'ورزشی', culture: 'فرهنگ و ادب', fun: 'سرگرمی', learn: 'آموزش', media: 'فیلم و رسانه', games: 'بازی', study: 'تحصیلی', other: 'سایر' };
function exploreCardEl(g) {
  const card = document.createElement('div');
  card.className = 'explore-card';
  const av = avatarEl(g.avatar ? { avatar: g.avatar, displayName: g.name } : { displayName: g.name }, 'md');
  card.innerHTML = '<div class="ex-av"></div><div class="ex-name">' + esc(g.name) + '</div><div class="ex-sub">' + (g.members || 0) + ' عضو' + (g.username ? ' • @' + esc(g.username) : '') + '</div>';
  card.querySelector('.ex-av').appendChild(av);
  const join = document.createElement('button');
  join.className = 'btn sm';
  join.textContent = 'عضویت';
  join.setAttribute('aria-label', 'عضویت در ' + (g.name || 'کانال'));
  join.onclick = async () => {
    join.disabled = true;
    try {
      const r = await (await api('/api/groups/' + g.id + '/join', { method: 'POST' })).json().catch(() => ({}));
      if (r && r.ok && r.pending) { toast('درخواست عضویت ارسال شد؛ منتظر تأیید ادمین'); join.disabled = false; }
      else if (r && r.ok) { toast('عضویت انجام شد'); buildChatList(); setTimeout(() => openRoom('group:' + g.id), 300); }
      else { toast((r && r.error) || 'خطا در عضویت'); join.disabled = false; }
    } catch (e) { toast('خطا در عضویت'); join.disabled = false; }
  };
  card.appendChild(join);
  return card;
}
async function loadExploreRow(row) {
  if (!row) return;
  try {
    const d = await (await api('/api/groups/explore')).json().catch(() => ({}));
    const list = (d && d.groups) || [];
    row.innerHTML = '';
    if (!list.length) { row.remove(); return; }
    list.forEach((g) => row.appendChild(exploreCardEl(g)));
  } catch (e) { if (row.isConnected) row.remove(); }
}
function chatItemEl(r) {
  const it = document.createElement('div');
  const unread = (r.unread || 0) > 0;
  it.className = 'chat-item swipe' + (state.room === r.rid ? ' active' : '') + (unread ? ' unread' : '') + (r.pinned ? ' pinned' : '');
  it.dataset.roomId = r.rid;

  let avSrc = null, kindIcon = null;
  if (r.isGroup) {
    const g = state.groups.find((x) => 'group:' + x.id === r.rid);
    if (g && g.avatar) avSrc = g.avatar;
    kindIcon = (g && g.type === 'channel') ? 'megaphone' : 'users';
  } else if (r.isBot) {
    kindIcon = 'bot';
  }
  const av = avatarEl(avSrc ? { avatar: avSrc, displayName: r.title } : (r.isBot ? { displayName: BOT_NAME } : { displayName: r.title }), 'md');

  const tag = r.isBot ? ' <span class="ci-tag bot">BOT</span>' : '';
  const time = r.lastTime ? fmt(r.lastTime) : '';
  const flags = (r.pinned ? '<span class="ci-flag pin" title="سنجاق‌شده">' + ic('pin') + '</span>' : '')
    + (r.muted ? '<span class="ci-flag mute" title="بی‌صدا">' + ic('volume-x') + '</span>' : '');
  /* Telegram shows a draft or a live typing state in place of the preview. */
  const draft = (typeof draftsMap === 'function' ? (draftsMap()[r.rid] || '') : '');
  const typing = !!(state.typingRooms && state.typingRooms[r.rid]);
  const previewText2 = draft ? ('پیش‌نویس: ' + draft) : (typing ? 'در حال نوشتن…' : r.lastMsg);

  const surf = document.createElement('div');
  surf.className = 'ci-surface';
  // role lives on the sliding surface, not the row: the swipe action buttons are
  // siblings of it, so no interactive control ever nests inside a button.
  surf.setAttribute('role', 'button');
  surf.tabIndex = 0;
  surf.setAttribute('aria-label', r.title + (unread ? '، ' + r.unread + ' پیام خوانده‌نشده' : ''));
  surf.innerHTML =
    '<div class="ci-av">' + av.outerHTML
    + (r.online ? '<span class="online-dot"></span>' : '')
    + (kindIcon ? '<span class="ci-type" aria-hidden="true">' + ic(kindIcon) + '</span>' : '')
    + '</div>'
    + '<div class="ci-body">'
    + '<div class="ci-row1"><div class="ci-name">' + esc(r.title) + tag + '</div></div>'
    + '<div class="ci-row2">' + flags
    + '<div class="ci-last' + (draft ? ' draft' : typing ? ' typing' : '') + '">' + esc(previewText2) + '</div>'
    + '</div></div>'
    + '<div class="ci-meta">'
    + '<div class="ci-time">' + esc(time) + '</div>'
    + (unread ? '<div class="ci-badge' + (r.muted ? ' muted' : '') + '">' + (r.unread > 99 ? '۹۹+' : r.unread) + '</div>' : '<span class="ci-badge-spacer" aria-hidden="true"></span>')
    + '</div>';

  // swipe layers: drag toward the writing-mode start to expose the end actions
  const start = document.createElement('div');
  start.className = 'ci-actions start';
  start.innerHTML = '<button class="ci-act read" type="button">' + ic('check-check') + '<span>خوانده شد</span></button>';
  const end = document.createElement('div');
  end.className = 'ci-actions end';
  end.innerHTML = '<button class="ci-act mute" type="button">' + ic(r.muted ? 'volume-2' : 'volume-x') + '<span>' + (r.muted ? 'صدا' : 'بی‌صدا') + '</span></button>'
    + '<button class="ci-act archive" type="button">' + ic(r.archived ? 'archive-restore' : 'archive') + '<span>' + (r.archived ? 'خروج از آرشیو' : 'آرشیو') + '</span></button>';

  it.appendChild(start);
  it.appendChild(end);
  it.appendChild(surf);

  start.querySelector('.ci-act').onclick = (e) => {
    e.stopPropagation(); closeChatSwipe();
    try { markRead(r.rid); buildChatList(); toast('علامت‌گذاری به‌عنوان خوانده‌شده'); } catch (e2) {}
  };
  end.querySelector('.ci-act.mute').onclick = (e) => {
    e.stopPropagation(); const was = r.muted; closeChatSwipe();
    setFlag(r.rid, 'muted', !was); toast(was ? 'صدای چت روشن شد' : 'چت بی‌صدا شد');
  };
  end.querySelector('.ci-act.archive').onclick = (e) => {
    e.stopPropagation(); const was = r.archived; closeChatSwipe();
    setFlag(r.rid, 'archived', !was); toast(was ? 'از آرشیو خارج شد' : 'به آرشیو رفت');
  };

  let suppressClick = false;
  const activate = () => {
    if (suppressClick) return;
    if (document.body.classList.contains('cl-edit')) { it.classList.toggle('picked'); clEditSync(); return; }
    if (openChatSwipeRow === it) { closeChatSwipe(); return; }
    openRoom(r.rid);
  };
  surf.onclick = activate;
  surf.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); activate(); }
    else if (e.key === 'Escape' && openChatSwipeRow === it) closeChatSwipe();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      /* Phase 6: the list is one focus ring — Up/Down walk it, Enter opens. */
      e.preventDefault();
      const rows = Array.from(document.querySelectorAll('#cl-items .chat-item'));
      const i = rows.indexOf(it);
      const next = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      const s = next && next.querySelector('.ci-surface');
      if (s) { try { s.focus({ preventScroll: false }); } catch (er) { s.focus(); } }
    }
  };
  it.oncontextmenu = (e) => { e.preventDefault(); closeChatSwipe(); openChatMenu(e, r.rid); };

  bindChatSwipe(it, surf, () => { suppressClick = true; setTimeout(() => { suppressClick = false; }, 60); });
  return it;
}

/* Edit mode for the chat list: select rows, then act on them. */
function clEditMode() { return document.body.classList.contains('cl-edit'); }
function clEditSync() {
  const n = document.querySelectorAll('#cl-items .chat-item.picked').length;
  const c = document.querySelector('#cl-edit-bar .cle-count');
  if (c) c.textContent = String(n);
}
function toggleClEdit() {
  const on = !clEditMode();
  document.body.classList.toggle('cl-edit', on);
  const btn = $('cl-edit');
  if (btn) btn.textContent = on ? 'تمام' : 'ویرایش';
  document.querySelectorAll('#cl-items .chat-item.picked').forEach((x) => x.classList.remove('picked'));
  let bar = $('cl-edit-bar');
  if (on && !bar) {
    bar = document.createElement('div');
    bar.id = 'cl-edit-bar';
    bar.innerHTML = '<span class="cle-count">0</span>'
      + '<button type="button" data-cle="read">خوانده شد</button>'
      + '<button type="button" data-cle="archive">آرشیو</button>'
      + '<button type="button" data-cle="mute">بی‌صدا</button>';
    $('chat-list-column').appendChild(bar);
    bar.querySelectorAll('[data-cle]').forEach((b) => { b.onclick = () => clEditApply(b.dataset.cle); });
  }
  if (bar) bar.hidden = !on;
  clEditSync();
}
function clEditApply(kind) {
  const picked = Array.from(document.querySelectorAll('#cl-items .chat-item.picked')).map((x) => x.dataset.roomId);
  picked.forEach((rid) => {
    if (kind === 'read') { try { markRead(rid); } catch (e) {} }
    else if (kind === 'archive') { setFlag(rid, 'archived', true); }
    else if (kind === 'mute') { setFlag(rid, 'muted', true); }
  });
  if (picked.length) toast(kind === 'read' ? 'خوانده شد' : kind === 'archive' ? 'به آرشیو رفت' : 'بی‌صدا شد');
  toggleClEdit();
  buildChatList();
}
$('cl-edit').onclick = toggleClEdit;

/* ── swipe behaviour ──
   One rule works in both writing modes: dragging toward the mode's *start*
   exposes the actions parked at the *end* (mute/archive), the reverse exposes
   the start actions (mark read). Past 80px the layer opens so its buttons can
   be tapped; a shorter drag snaps back. */
var openChatSwipeRow = null;
function closeChatSwipe() {
  if (!openChatSwipeRow) return;
  const surf = openChatSwipeRow.querySelector('.ci-surface');
  if (surf) surf.style.transform = '';
  openChatSwipeRow.classList.remove('open');
  openChatSwipeRow = null;
}
function chatSwipeOutside(e) {
  if (!openChatSwipeRow) return;
  if (openChatSwipeRow.contains(e.target)) {
    document.addEventListener('pointerdown', chatSwipeOutside, { once: true, capture: true });
    return;
  }
  closeChatSwipe();
}
function bindChatSwipe(row, surf, onDragged) {
  const startEl = row.querySelector('.ci-actions.start');
  const endEl = row.querySelector('.ci-actions.end');
  let sx = 0, sy = 0, mx = 0, rtl = false, active = false, decided = false;
  const THRESH = 80, MAX = 210;

  surf.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (openChatSwipeRow && openChatSwipeRow !== row) closeChatSwipe();
    sx = e.clientX; sy = e.clientY; mx = 0;
    active = true; decided = false;
    rtl = (getComputedStyle(row).direction === 'rtl');
  });

  surf.addEventListener('pointermove', (e) => {
    if (!active) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!decided) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if (Math.abs(dy) > Math.abs(dx)) { active = false; return; } // vertical scroll wins
      decided = true;
      row.classList.add('swiping');
      surf.style.transition = 'none';
      try { surf.setPointerCapture(e.pointerId); } catch (err) {}
    }
    const towardStart = rtl ? dx : -dx;
    const endW = endEl.offsetWidth, startW = startEl.offsetWidth;
    let x = dx;
    if (towardStart > 0) {
      // revealing the END layer — never pull past its own width
      x = rtl ? Math.min(x, endW) : Math.max(x, -endW);
    } else {
      x = rtl ? Math.max(x, -startW) : Math.min(x, startW);
    }
    mx = Math.max(-MAX, Math.min(MAX, x));
    surf.style.transform = 'translateX(' + mx + 'px)';
    endEl.style.visibility = towardStart > 0 ? 'visible' : 'hidden';
    startEl.style.visibility = towardStart < 0 ? 'visible' : 'hidden';
  });

  const finish = () => {
    if (!active) return;
    active = false;
    if (!decided) { return; }
    surf.style.transition = '';
    row.classList.remove('swiping');
    endEl.style.visibility = '';
    startEl.style.visibility = '';
    const towardStart = rtl ? mx : -mx;
    const endW = endEl.offsetWidth, startW = startEl.offsetWidth;
    if (Math.abs(towardStart) >= THRESH) {
      surf.style.transform = towardStart > 0
        ? 'translateX(' + (rtl ? endW : -endW) + 'px)'
        : 'translateX(' + (rtl ? -startW : startW) + 'px)';
      row.classList.add('open');
      openChatSwipeRow = row;
      setTimeout(() => document.addEventListener('pointerdown', chatSwipeOutside, { once: true, capture: true }), 0);
    } else {
      surf.style.transform = '';
      if (openChatSwipeRow === row) openChatSwipeRow = null;
    }
    onDragged();
    mx = 0;
  };
  surf.addEventListener('pointerup', finish);
  surf.addEventListener('pointercancel', finish);
  surf.addEventListener('lostpointercapture', finish);
}
function searchUserItemEl(u) {
  const it = document.createElement('div'); it.className = 'chat-item'; it.dataset.uname = u.username;
  const surf = document.createElement('div');
  surf.className = 'ci-surface';
  surf.setAttribute('role', 'button');
  surf.tabIndex = 0;
  surf.setAttribute('aria-label', (u.displayName || u.username) + '، نام کاربری @' + u.username);
  surf.innerHTML = '<div class="ci-av">' + avatarEl(u, 'md').outerHTML + '</div><div class="ci-body"><div class="ci-row1"><div class="ci-name">' + esc(u.displayName || u.username) + '</div></div><div class="ci-row2"><div class="ci-last" dir="ltr">@' + esc(u.username) + '</div></div></div>';
  const go = () => openDM(u.username);
  surf.onclick = go;
  surf.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); go(); } };
  it.appendChild(surf);
  return it;
}
function groupSearchItemEl(g) {
  const isJoined = state.groups.some((x) => x.id === g.id);
  const it = document.createElement('div'); it.className = 'chat-item'; it.dataset.gid = g.id;
  const av = avatarEl(g.avatar ? { avatar: g.avatar, displayName: g.name } : { displayName: g.name }, 'md');
  const kind = (g.type === 'channel' ? 'کانال' : 'گروه');
  const sub = kind + ' • ' + (g.members || 0) + ' عضو' + (g.description ? ' • ' + esc(String(g.description).slice(0, 40)) : '');
  const surf = document.createElement('div');
  surf.className = 'ci-surface';
  surf.innerHTML = '<div class="ci-av">' + av.outerHTML + '<span class="ci-type" aria-hidden="true">' + ic(g.type === 'channel' ? 'megaphone' : 'users') + '</span></div><div class="ci-body"><div class="ci-row1"><div class="ci-name">' + esc(g.name) + (g.username ? ' <span style="font-size:10px;opacity:.7" dir="ltr">@' + esc(g.username) + '</span>' : '') + '</div></div><div class="ci-row2"><div class="ci-last">' + sub + '</div></div></div>';
  const join = document.createElement('button');
  join.className = 'btn sm';
  join.style.cssText = 'margin-inline:8px;flex:0 0 auto';
  join.textContent = isJoined ? 'ورود' : 'عضویت';
  join.setAttribute('aria-label', (isJoined ? 'ورود به ' : 'عضویت در ') + g.name);
  const openIt = (e) => {
    if (e) e.stopPropagation();
    if (isJoined) { openRoom('group:' + g.id); return; }
    api('/api/groups/' + g.id + '/join', { method: 'POST' }).then((r) => r.json().catch(() => ({}))).then((d) => {
      if (!d.ok) { toast((d && d.error) || 'خطا در عضویت'); return; }
      if (d.pending) { toast('درخواست عضویت ارسال شد؛ منتظر تأیید ادمین'); return; }
      toast('عضویت انجام شد');
      setTimeout(() => openRoom('group:' + g.id), 300);
    }).catch(() => toast('خطا در عضویت'));
  };
  join.onclick = openIt;
  surf.setAttribute('role', 'button');
  surf.tabIndex = 0;
  surf.setAttribute('aria-label', g.name + '، ' + kind + '، ' + (g.members || 0) + ' عضو');
  surf.onclick = () => openIt();
  surf.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); openIt(); } };
  it.appendChild(surf);
  it.appendChild(join);
  return it;
}
function computeUnread(rid, r) {
  if (typeof computeUnreadRaw === 'function') return computeUnreadRaw(rid, r);
  if (!r) return 0;
  if (r.previewOnly) return r.unread || 0;
  if (!r.last) return 0;
  const rs = state.readState[rid] || {};
  var uname = (state.me && state.me.username) || null;
  if (!uname && state.token) {
    try { var _p = String(state.token).split('.')[1]; var _j = JSON.parse(atob(_p.replace(/-/g,'+').replace(/_/g,'/'))); uname = _j.sub || _j.username || null; } catch(e){}
  }
  if (!uname) uname = 'user';
  const read = rs[uname] || 0;
  if (r.last.time <= read) return 0;
  return (r.messages || []).filter((m) => m.time > read && m.from !== uname).length;
}
function roomMembers(rid) { if (rid.startsWith('dm:')) return rid.slice(3).split('|'); if (rid.startsWith('group:')) { const g = state.groups.find((x) => 'group:' + x.id === rid); return g && Array.isArray(g.members) ? g.members : []; } return []; }
function isReadByOther(rid, m) { const rs = state.readState[rid] || {}; return roomMembers(rid).some((u) => u !== state.me.username && (rs[u] || 0) >= m.time); }
function refreshReadTicks(rid) { if (rid !== state.room) return; const r = state.rooms[rid]; if (!r) return; document.querySelectorAll('#messages .bubble').forEach((b) => { const m = r.messages.find((x) => x.id === b.dataset.id); if (!m || m.from !== state.me.username) return; const span = b.querySelector('.msg-meta .msg-time'); if (!span) return; /* Both delivered and read use the double check; only the colour flips. */ span.classList.toggle('is-read', isReadByOther(rid, m)); }); }
function previewText(m) {
  if (!m) return '';
  if (m.kind === 'image') return '📷 تصویر';
  if (m.kind === 'gif') return '🎞 GIF';
  if (m.kind === 'album') { const n = Array.isArray(m.album) ? m.album.length : 0; return '🖼 کلاژ' + (n ? ' (' + n + ')' : ''); }
  if (m.kind === 'video') return '🎬 ویدیو';
  if (m.kind === 'file') return '📎 فایل' + (m.name ? ': ' + m.name : '');
  if (m.kind === 'audio') return '🎵 ' + (m.name ? m.name : 'موسیقی');
  if (m.kind === 'voice') return '🎙 پیام صوتی';
  if (m.kind === 'sticker') return 'استیکر';
  if (m.kind === 'poll') return '📊 نظرسنجی';
  if (m.kind === 'checklist') return '✅ چک‌لیست';
  if (m.kind === 'location') return '📍 ' + ((m.geo && m.geo.label) || (m.content || 'موقعیت')).slice(0, 50);
  if (m.kind === 'contact') return '👤 ' + (((m.contact && (m.contact.name || m.contact.username)) || m.content || 'مخاطب'));
  const text = String(m.content || '');
  // لینکهای دعوت طولانی در پیشنمایش لیست چت، کد دعوت را از چپ میبریدند.
  // نمایش برچسب کوتاه فارسی و جداسازی directional، هم خوانایی و هم ellipsis درست را حفظ میکند.
  if (/\/join\//i.test(text)) return 'پیوند دعوت';
  return text.slice(0, 60);
}
function msgSenderName(m) {
  if (!m) return '';
  if (m.from === state.me.username) return 'شما';
  const uid = m.from || '';
  const u = state.users.find((x) => x.username === uid);
  return m.fromName || (u && u.displayName) || uid || '';
}
/* ── Phase 4 slice B: folders ──
   Six built-in smart folders plus user folders. User folders are stored
   per-account in localStorage for now; slice D moves them to the server so they
   follow the account across devices. */
const SMART_FOLDERS = [
  { id: 'all', label: 'همه' },
  { id: 'unread', label: 'خوانده‌نشده' },
  { id: 'private', label: 'خصوصی' },
  { id: 'groups', label: 'گروه‌ها' },
  { id: 'channels', label: 'کانال‌ها' },
  { id: 'bots', label: 'ربات‌ها' },
];
function folderLSKey() { return 'vxFolders:' + ((state.me && state.me.username) || 'anon'); }
function userFolders() {
  if (!state.userFolders) {
    let v = [];
    try { const raw = localStorage.getItem(folderLSKey()); v = raw ? JSON.parse(raw) : []; } catch (e) { v = []; }
    state.userFolders = Array.isArray(v) ? v.filter((f) => f && f.id && f.name) : [];
  }
  return state.userFolders;
}
function saveUserFolders(list) {
  const prev = state.userFolders;
  const prevLen = Array.isArray(prev) ? prev.length : 0;
  const max = foldersMax();
  /* کاربرِ نسخهٔ قدیمی ممکن است بیش از سقف پوشه داشته باشد: کوتاه‌کردن آزاد است،
     فقط بزرگ‌ترکردن جلوی growth را می‌گیرد. */
  if (list.length > max && list.length > prevLen) { toast('حداکثر ' + max + ' پوشه می‌توانی بسازی'); return false; }
  state.userFolders = list;
  try { localStorage.setItem(folderLSKey(), JSON.stringify(list)); } catch (e) {}
  /* پوشه‌ها روی سرور ذخیره می‌شوند تا در دستگاه‌های دیگر هم بیایند. */
  api('/api/folders', { method: 'POST', body: JSON.stringify({ folders: list }) })
    .then(async (r) => {
      if (r.ok) return;
      const d = await r.json().catch(() => ({}));
      /* برگشت فقط وقتی معتبر است که نسخهٔ قبلی واقعاً یک فهرست بوده باشد؛
         وگرنه نباید کش محلی را با null پاک کنیم. */
      if (Array.isArray(prev)) {
        state.userFolders = prev;
        try { localStorage.setItem(folderLSKey(), JSON.stringify(prev)); } catch (e) {}
      }
      toast(d.error || 'پوشه ذخیره نشد');
      try { renderFolderBar(); buildChatList(); } catch (e) {}
    })
    .catch(() => {});
  return true;
}
/* همگام‌سازی پوشه‌ها با سرور؛ اگر سرور خالی باشد و نسخهٔ محلی داشته باشیم،
   همان یک‌بار به سرور منتقل می‌شود (مهاجرت از حالت localStorage). */
async function syncFoldersFromServer() {
  let local = [];
  try { const raw = localStorage.getItem(folderLSKey()); local = raw ? JSON.parse(raw) : []; } catch (e) { local = []; }
  try {
    const r = await api('/api/folders');
    if (!r.ok) return;
    const d = await r.json().catch(() => ({}));
    const server = Array.isArray(d.folders) ? d.folders : [];
    /* مهاجرت یک‌بارهٔ کش محلی؛ فهرستِ بیشتر از سقف فقط محلی می‌ماند تا کاربر
       خودش کوتاهش کند (سرور هم رشد از صفر را نمی‌پذیرد). */
    const max = foldersMax();
    if (!server.length && Array.isArray(local) && local.length) {
      if (local.length <= max) { saveUserFolders(local); return; }
      /* فهرست بیش از سقف از نسخهٔ قدیمی: دست‌نخورده محلی می‌ماند تا کاربر
         خودش کوتاهش کند؛ سرور خالی نمی‌شود و localStorage پاک نمی‌شود. */
      return;
    }
    state.userFolders = server;
    try { localStorage.setItem(folderLSKey(), JSON.stringify(server)); } catch (e) {}
    try { renderFolderBar(); buildChatList(); } catch (e) {}
  } catch (e) {}
}
function groupTypeOf(rid) {
  const g = state.groups.find((x) => 'group:' + x.id === rid);
  return g ? (g.type || 'group') : 'group';
}
function roomDisplayTitle(rid) {
  if (rid.startsWith('group:')) {
    const g = state.groups.find((x) => 'group:' + x.id === rid);
    return g ? g.name : rid;
  }
  const other = rid.slice(3).split('|').find((p) => p !== (state.me && state.me.username));
  if (!other) return rid;
  if (other === BOT_USERNAME) return BOT_NAME;
  const u = (state.users || []).find((x) => x.username === other);
  if (u && u.displayName) return u.displayName;
  const c = getContacts();
  if (c[other]) return c[other];
  if (state.me && state.me.username === other) return state.me.displayName || other;
  return other;
}
/** Does this room belong to the given folder? Shared by the list and the counters. */
function roomMatchesFolder(rid, r, fid) {
  if (!fid || fid === 'all') return true;
  if (fid === 'unread') return computeUnread(rid, r) > 0;
  const isGroup = rid.startsWith('group:');
  let other = null, isBot = false;
  if (!isGroup) {
    other = rid.slice(3).split('|').find((p) => p !== (state.me && state.me.username));
    isBot = other === BOT_USERNAME;
  }
  if (fid === 'private') return !isGroup && !isBot;
  if (fid === 'groups') return isGroup && groupTypeOf(rid) !== 'channel';
  if (fid === 'channels') return isGroup && groupTypeOf(rid) === 'channel';
  if (fid === 'bots') return isBot;
  if (fid.indexOf('f:') === 0) {
    const f = userFolders().find((x) => 'f:' + x.id === fid);
    return !!(f && Array.isArray(f.chats) && f.chats.indexOf(rid) >= 0);
  }
  return true;
}
function folderUnread(fid) {
  let n = 0;
  try {
    for (const rid in state.rooms) {
      const r = state.rooms[rid];
      if (!r || r.archived) continue;
      if (!roomMatchesFolder(rid, r, fid)) continue;
      n += (fid === 'unread' ? (computeUnread(rid, r) > 0 ? 1 : 0) : (computeUnread(rid, r) || 0));
    }
  } catch (e) { return 0; }
  return n;
}
function selectFolder(fid) {
  state.chatFilter = fid;
  renderFolderBar();
  buildChatList();
}
/** Refresh only the unread counts — avoids re-rendering (and stealing focus). */
function updateFolderCounts() {
  const bar = $('cl-tabs');
  if (!bar) return;
  bar.querySelectorAll('.vx-folder').forEach((b) => {
    const n = folderUnread(b.dataset.folder);
    const cnt = b.querySelector('.cnt');
    if (!cnt) return;
    cnt.hidden = !n;
    cnt.textContent = n > 99 ? '۹۹+' : String(n || '');
    const label = b.firstChild ? (b.firstChild.textContent || '').trim() : '';
    b.setAttribute('aria-label', label + (n ? '، ' + n + ' خوانده‌نشده' : ''));
  });
}
function renderFolderBar() {
  const bar = $('cl-tabs');
  if (!bar) return;
  // selection rebuilds every node — remember which folder had focus so keyboard
  // navigation doesn't drop the user back onto <body> after each arrow press
  const prev = document.activeElement;
  const keepFocus = (prev && prev.classList && prev.classList.contains('vx-folder') && prev.dataset)
    ? prev.dataset.folder : null;
  const cur = state.chatFilter || 'all';
  const all = SMART_FOLDERS.concat(userFolders().map((f) => ({ id: 'f:' + f.id, label: f.name, custom: true })));
  bar.innerHTML = '';
  for (const f of all) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vx-folder' + (f.custom ? ' custom' : '');
    b.dataset.folder = f.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', cur === f.id ? 'true' : 'false');
    b.tabIndex = cur === f.id ? 0 : -1;
    const n = folderUnread(f.id);
    b.innerHTML = esc(f.label) + '<span class="cnt"' + (n ? '' : ' hidden') + '>' + (n > 99 ? '۹۹+' : (n || '')) + '</span>';
    b.setAttribute('aria-label', f.label + (n ? '، ' + n + ' خوانده‌نشده' : ''));
    let suppressClick = false;
    if (f.custom) {
      b.oncontextmenu = (e) => { e.preventDefault(); suppressClick = true; setTimeout(() => { suppressClick = false; }, 400); openFolderManager(f.id); };
      let lp = null;
      b.addEventListener('pointerdown', () => {
        lp = setTimeout(() => { lp = null; suppressClick = true; openFolderManager(f.id); }, 550);
      });
      const cancelLp = () => { if (lp) { clearTimeout(lp); lp = null; } };
      b.addEventListener('pointerup', cancelLp);
      b.addEventListener('pointerleave', cancelLp);
      b.addEventListener('pointercancel', cancelLp);
    }
    b.onclick = () => { if (suppressClick) return; selectFolder(f.id); };
    b.onkeydown = (e) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      e.preventDefault();
      const list = Array.prototype.slice.call(bar.querySelectorAll('.vx-folder'));
      const i = list.indexOf(b);
      const rtl = getComputedStyle(bar).direction === 'rtl';
      const nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
      let n2 = i;
      if (e.key === 'Home') n2 = 0;
      else if (e.key === 'End') n2 = list.length - 1;
      else n2 = (i + (e.key === nextKey ? 1 : -1) + list.length) % list.length;
      const t = list[n2];
      if (t) { t.focus(); t.click(); }
    };
    bar.appendChild(b);
  }
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'vx-folder-add';
  add.setAttribute('aria-label', 'ساخت پوشه تازه');
  add.setAttribute('title', 'پوشه تازه');
  add.innerHTML = ic('plus');
  add.onclick = () => openFolderManager(null);
  bar.appendChild(add);
  applyIcons(bar);
  if (keepFocus) {
    const again = bar.querySelector('.vx-folder[data-folder="' + keepFocus + '"]');
    if (again) { try { again.focus({ preventScroll: true }); } catch (e) { again.focus(); } }
  }
  // Edge fade (24px) on side with more content, active on initial state
  if (!bar._vxTabsFadeBound) {
    bar._vxTabsFadeBound = true;
    bar.addEventListener('scroll', () => updateClTabsFades(bar), { passive: true });
    window.addEventListener('resize', () => updateClTabsFades(bar));
  }
  requestAnimationFrame(() => updateClTabsFades(bar));
}

function updateClTabsFades(bar) {
  bar = bar || $('cl-tabs');
  if (!bar) return;
  // ensure wrapper with overlay fades exists (non-scrolling container)
  ensureClTabsWrap(bar);
  const sw = bar.scrollWidth, cw = bar.clientWidth, sl = bar.scrollLeft;
  const max = sw - cw;
  if (max <= 1) {
    bar.style.webkitMaskImage = 'none';
    bar.style.maskImage = 'none';
    setClTabEdgeFades(bar, false, false);
    return;
  }
  const dir = (getComputedStyle(bar).direction || document.documentElement.getAttribute('dir') || 'rtl');
  let fromStart, fromEnd, fadeLeft, fadeRight;
  if (dir === 'rtl') {
    if (sl < 0) fromStart = Math.abs(sl);
    else fromStart = sl; // 0 or Firefox-like positive from start
    fromEnd = Math.max(0, max - fromStart);
    fadeRight = fromStart > 1 ? '24px' : '0px'; // physical right = logical start
    fadeLeft = fromEnd > 1 ? '24px' : '0px';    // physical left = logical end
  } else {
    fromStart = Math.max(0, sl);
    fromEnd = Math.max(0, max - fromStart);
    fadeLeft = fromStart > 1 ? '24px' : '0px';
    fadeRight = fromEnd > 1 ? '24px' : '0px';
  }
  const mask = 'linear-gradient(90deg, transparent 0, #000 ' + fadeLeft + ', #000 calc(100% - ' + fadeRight + '), transparent 100%)';
  bar.style.webkitMaskImage = mask;
  bar.style.maskImage = mask;
  setClTabEdgeFades(bar, fadeLeft !== '0px', fadeRight !== '0px');
}

function ensureClTabsWrap(bar) {
  if (!bar || (bar.parentElement && bar.parentElement.classList && bar.parentElement.classList.contains('cl-tabs-wrap'))) return;
  const parent = bar.parentNode;
  if (!parent) return;
  const wrap = document.createElement('div');
  wrap.className = 'cl-tabs-wrap';
  parent.insertBefore(wrap, bar);
  wrap.appendChild(bar);
  const left = document.createElement('div'); left.className = 'cl-tab-fade cl-tab-fade-left';
  const right = document.createElement('div'); right.className = 'cl-tab-fade cl-tab-fade-right';
  wrap.appendChild(left); wrap.appendChild(right);
}

function setClTabEdgeFades(bar, showLeft, showRight) {
  const wrap = bar && bar.parentElement && bar.parentElement.classList.contains('cl-tabs-wrap') ? bar.parentElement : null;
  if (!wrap) return;
  const left = wrap.querySelector('.cl-tab-fade-left');
  const right = wrap.querySelector('.cl-tab-fade-right');
  if (left) left.classList.toggle('is-visible', !!showLeft);
  if (right) right.classList.toggle('is-visible', !!showRight);
}

/** Create or edit a user folder: name + the chats it contains. */
function openFolderManager(folderId) {
  closeChatSwipe();
  const existing = folderId ? userFolders().find((f) => 'f:' + f.id === folderId) : null;
  const rooms = allRoomIds().slice().sort((a, b) => (roomDisplayTitle(a) || '').localeCompare(roomDisplayTitle(b) || ''));
  const chosen = new Set(existing && Array.isArray(existing.chats) ? existing.chats : []);
  const rows = rooms.map((rid) => {
    const checked = chosen.has(rid) ? ' checked' : '';
    return '<label class="u-pop-check"><input type="checkbox" data-rid="' + escAttr(rid) + '"' + checked + '><span>' + esc(roomDisplayTitle(rid)) + '</span></label>';
  }).join('');
  const others = userFolders().filter((f) => f.id !== (existing && existing.id));
  const pop = document.createElement('div');
  pop.className = 'u-pop';
  pop.innerHTML = '<div class="u-pop-box vx-folder-box">'
    + '<div class="u-pop-title">' + (existing ? 'ویرایش پوشه' : 'پوشه تازه') + '</div>'
    + (others.length ? '<div class="vx-folder-strip">' + others.map((f) => '<button type="button" class="chip" data-edit="' + escAttr(f.id) + '">' + esc(f.name) + '</button>').join('') + '</div>' : '')
    + '<input class="inp" data-k="name" placeholder="نام پوشه" value="' + escAttr(existing ? existing.name : '') + '" maxlength="24">'
    + '<div class="u-pop-checks" data-k="chats" tabindex="-1">' + rows + '</div>'
    + '<div class="u-pop-actions">'
    + (existing ? '<button class="btn sm danger" data-k="del">حذف</button>' : '')
    + '<button class="btn sm ghost" data-k="0">انصراف</button>'
    + '<button class="btn sm" data-k="1">ذخیره</button>'
    + '</div></div>';
  const close = () => pop.remove();
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
  pop.querySelector('[data-k="0"]').onclick = close;
  const del = pop.querySelector('[data-k="del"]');
  if (del) del.onclick = () => {
    if (!saveUserFolders(userFolders().filter((f) => f.id !== existing.id))) return;
    if (state.chatFilter === 'f:' + existing.id) state.chatFilter = 'all';
    close(); renderFolderBar(); buildChatList(); toast('پوشه حذف شد');
  };
  pop.querySelectorAll('[data-edit]').forEach((btn) => btn.onclick = () => { close(); openFolderManager('f:' + btn.dataset.edit); });
  const inp = pop.querySelector('[data-k="name"]');
  const save = () => {
    const name = (inp.value || '').trim();
    if (!name) { toast('نام پوشه را بنویس'); inp.focus(); return; }
    const picked = Array.prototype.slice.call(pop.querySelectorAll('[data-k="chats"] input:checked')).map((c) => c.dataset.rid);
    const list = userFolders().slice();
    if (existing) {
      const i = list.findIndex((f) => f.id === existing.id);
      if (i >= 0) list[i] = { id: existing.id, name: name, chats: picked };
      else list.push({ id: existing.id, name: name, chats: picked });
    } else {
      list.push({ id: 'u' + Date.now().toString(36), name: name, chats: picked });
    }
    if (!saveUserFolders(list)) return;
    close(); renderFolderBar(); buildChatList(); toast('پوشه ذخیره شد');
  };
  pop.querySelector('[data-k="1"]').onclick = save;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.body.appendChild(pop);
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
}
$('cl-search-input').addEventListener('input', (e) => { state.search = e.target.value; syncSearchClear(); scheduleGroupSearch(state.search); buildChatList(); });
function syncSearchClear() {
  const x = $('cl-search-x'); if (x) x.hidden = !$('cl-search-input').value;
}
function clearChatSearch() {
  const i = $('cl-search-input'); i.value = ''; state.search = ''; state.groupSearch = []; state.userSearch = [];
  syncSearchClear(); scheduleGroupSearch(''); buildChatList(); i.focus();
}
if ($('cl-search-x')) $('cl-search-x').onclick = clearChatSearch;
let _gsTimer = null;
function scheduleGroupSearch(q) {
  clearTimeout(_gsTimer);
  const s = String(q || '').trim();
  if (s.length < 1) { state.groupSearch = []; state.userSearch = []; return; }
  _gsTimer = setTimeout(() => {
    api('/api/groups/search?q=' + encodeURIComponent(s)).then((r) => r.json()).then((d) => { if ((d || {}).groups) { state.groupSearch = d.groups; buildChatList(); } }).catch(() => { if (state.groupSearch.length) { state.groupSearch = []; buildChatList(); } });
    /* people too: the chat-list search should find contacts, not only chats */
    api('/api/users/search?q=' + encodeURIComponent(s)).then((r) => r.json()).then((d) => {
      const list = ((d || {}).users || []).filter((u) => u && u.username && u.username !== (state.me && state.me.username));
      state.userSearch = list;
      buildChatList();
    }).catch(() => {});
  }, 280);
}
$('cl-new').onclick = (e) => { e.stopPropagation(); openNewMenu(e.currentTarget); };
$('cl-menu').onclick = () => { const open = !$('nav-sidebar').classList.contains('m-open'); $('nav-sidebar').classList.toggle('m-open', open); showScrim(open); };
/* PART 2 — conversation, messages, composer, details */
function openRoom(rid, opts) {
  closeMsgCtx();
  exitSelectMode();
  closeEmojiPop();
  closeAttachPop();
  attachSelection = [];
  /* تب پنل ایموجی عمداً ریست نمی‌شود؛ آخرین تب انتخابی کاربر حفظ می‌شود. */
  state.room = rid; state.replyTo = null;
  setReply(null);
  document.querySelectorAll('.chat-item').forEach((e) => e.classList.toggle('active', e.dataset.roomId === rid));
  renderRoomHeader();
  setMode('chats');
  updateAutoTrBanner();
  restoreDraft(rid);
  /* نشانی صفحه = چت باز + شناسهٔ عددی طرف مقابل (در نوار آدرس مرورگر دیده می‌شود) */
  syncUrl(rid, { replace: !!(opts && opts.fromHistory) });
  if (isMobile()) { $('conversation').classList.add('chat-open'); showScrim(false); if (!(opts && opts.fromHistory) && isCapacitor) _vxStack.push({ vx: 1, nav: 'chats', room: rid, view: null }); }
  /* «سین» بعد از باز شدن واقعی پنل گفت‌وگو ثبت می‌شود (نه قبل از آن) */
  /* شمارش نخوانده‌ها با تراشهٔ زمانِ خواندنِ «قبل از باز شدن» (کش نشده در صفحه) */
  var _preOpenRead = ((state.readState[rid] || {})[state.me.username] || 0);
  state._unreadHint = { rid, count: computeUnread(rid, state.rooms[rid] || {}), mark: _preOpenRead };
  markRead(rid);
  const roomCache = state.rooms[rid] || {};
  const cachedMsgs = roomCache.messages || [];
  const canRenderCache = cachedMsgs.length && !roomCache.previewOnly;
  const cacheFresh = canRenderCache && (Date.now() - (roomCache.lastSync || 0)) < 45000;
  const hasPreview = roomCache.previewOnly && cachedMsgs.length;
  if (state.ws && state.ws.readyState === 1) {
    if (canRenderCache) {
      $('messages').innerHTML = ''; state.lastDay = null; renderMessagesBatch(cachedMsgs.slice(-MSG_RENDER_LIMIT)); state.renderedRooms.add(rid);
    } else if (hasPreview) {
      $('messages').innerHTML = ''; state.lastDay = null; renderMessagesBatch(cachedMsgs.slice(-MSG_RENDER_LIMIT));
      // رومِ only-preview را «رندرنشده» نگه می‌داریم تا وقتی پاسخ history می‌رسد
      // لیست کامل پیام‌ها جایگزین پیش‌نمایش شود (نه فقط یک پیام).
    }
    if (!cacheFresh) {
      const lastT = canRenderCache ? (cachedMsgs[cachedMsgs.length - 1] && cachedMsgs[cachedMsgs.length - 1].time) : 0;
      state.ws.send(JSON.stringify(lastT ? { type: 'history', roomId: rid, after: lastT } : { type: 'history', roomId: rid }));
    }
  } else {
    $('messages').innerHTML = ''; state.lastDay = null; renderMessagesBatch(cachedMsgs.slice(-MSG_RENDER_LIMIT)); state.renderedRooms.add(rid);
  }
  updateMessagesEmpty();
  insertUnreadDivider(rid);
  renderPinBar();
  updateChannelBar();
}
/* ---------- Per-chat auto-translate (2.2) ---------- */
function autoTrKey() { return 'vx_autotr_' + (state.me ? state.me.username : 'anon'); }
function autoTrMap() { try { return JSON.parse(localStorage.getItem(autoTrKey()) || '{}') || {}; } catch (e) { return {}; } }
function autoTrGet(rid) { return autoTrMap()[rid] || ''; }
function autoTrSet(rid, lang) {
  const m = autoTrMap();
  if (lang) m[rid] = lang; else delete m[rid];
  try { localStorage.setItem(autoTrKey(), JSON.stringify(m)); } catch (e) {}
  updateAutoTrBanner();
}
function updateAutoTrBanner() {
  const el = $('autotr-banner');
  if (!el) return;
  const rid = state.room;
  const lang = rid ? autoTrGet(rid) : '';
  if (!lang) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  el.innerHTML = ic('languages') + '<span>ترجمه خودکار پیام‌های دریافتی به <b>' + esc(lang) + '</b> روشن است.</span>'
    + '<button type="button" class="autotr-x" data-act="off">خاموش کردن</button>';
  const off = el.querySelector('[data-act="off"]');
  if (off) off.onclick = () => { autoTrSet(rid, ''); toast('ترجمه خودکار خاموش شد'); };
  applyIcons(el);
}
/* ---------- Draft sync (2.5) — per-chat drafts survive reload ---------- */
function draftsKey() { return 'vx_drafts_' + (state.me ? state.me.username : 'anon'); }
function draftsMap() { try { return JSON.parse(localStorage.getItem(draftsKey()) || '{}') || {}; } catch (e) { return {}; } }
function saveDraft(rid, text) {
  if (!rid) return;
  const m = draftsMap();
  if (text && text.trim()) m[rid] = text; else delete m[rid];
  try { localStorage.setItem(draftsKey(), JSON.stringify(m)); } catch (e) {}
}
function restoreDraft(rid) {
  const ta = $('composer-input');
  if (!ta || !rid) return;
  const d = draftsMap()[rid] || '';
  if (d) { ta.value = d; syncComposerState(); }
}
let _draftTimer = null;
function scheduleDraftSave() {
  if (_draftTimer) clearTimeout(_draftTimer);
  _draftTimer = setTimeout(() => { if (state.room) saveDraft(state.room, $('composer-input') ? $('composer-input').value : ''); }, 300);
}
/* ---------- Offline outbox (P1) ---------- */
function outboxKey() { return 'vx_outbox_' + (state.me ? state.me.username : 'anon'); }
function outboxList() { try { return JSON.parse(localStorage.getItem(outboxKey()) || '[]') || []; } catch (e) { return []; } }
function outboxSave(list) { try { localStorage.setItem(outboxKey(), JSON.stringify(list)); } catch (e) {} }
function enqueueOutbox(item) { const l = outboxList(); l.push(item); outboxSave(l); }
function removeOutbox(clientId) { if (!clientId) return; outboxSave(outboxList().filter((x) => x.clientId !== clientId)); }
function flushOutbox() {
  if (!state.ws || state.ws.readyState !== 1) return;
  const list = outboxList();
  if (!list.length) return;
  const remaining = [];
  for (const item of list) {
    try { 
      // Update status in UI if exists
      const msgEl = document.querySelector('.msg[data-id="' + item.clientId + '"] .msg-time');
      if (msgEl) {
        msgEl.innerHTML = ic('clock') + fmt(Date.now());
        msgEl.querySelectorAll('svg').forEach(s => applyIcons ? applyIcons(s) : null);
      }
      state.ws.send(JSON.stringify(item)); 
    } catch (e) { 
      remaining.push(item); 
      // Mark as failed
      const msgEl = document.querySelector('.msg[data-id="' + item.clientId + '"] .msg-time');
      if (msgEl) {
        msgEl.innerHTML = ic('alert-circle') + fmt(Date.now());
      }
    }
  }
  outboxSave(remaining);
  if (list.length - remaining.length > 0) {
    toast('ارسال ' + (list.length - remaining.length) + ' پیام از صف');
  }
  if (remaining.length > 0) {
    toast(remaining.length + ' پیام در صف باقی ماند');
  }
}
function openAutoTranslatePicker(rid) {
  const opts = ['فارسی', 'انگلیسی', 'عربی', 'ترکی', 'روسی', 'آلمانی'];
  const cur = autoTrGet(rid);
  const items = opts.map((lang) => ({
    id: 'lang-' + lang,
    icon: lang === cur ? 'check' : 'languages',
    label: lang,
    checked: lang === cur,
    onSelect: () => { autoTrSet(rid, lang); toast('ترجمه خودکار به ' + lang + ' روشن شد'); },
  }));
  if (cur) items.push({ id: 'off', icon: 'x', label: 'خاموش کردن', danger: true, separatorBefore: true, onSelect: () => { autoTrSet(rid, ''); toast('ترجمه خودکار خاموش شد'); } });
  items.push({ id: 'cancel', label: 'انصراف', cancel: true });
  VXMenu.open({
    id: 'autotr',
    ariaLabel: 'ترجمه خودکار به…',
    headerHTML: '<div class="vx-menu-head-tx"><div class="vx-menu-head-nm">ترجمه خودکار به…</div></div>',
    items: items,
    /* A language list belongs to no row: on the phone it is the sheet, on
       the desktop a centred popover. */
    sheet: true,
  });
}
function roomTitle(rid) { if (rid.startsWith('group:')) { const g = state.groups.find((x) => 'group:' + x.id === rid); return g ? g.name : rid; } const other = rid.slice(3).split('|').find((p) => p !== state.me.username); if (other === BOT_USERNAME) return BOT_NAME; const u = state.users.find((x) => x.username === other); return u ? (u.displayName || other) : (getContacts()[other] || other); }
function roomOnline(rid) { if (rid.startsWith('group:')) { const g = state.groups.find((x) => 'group:' + x.id === rid); return g ? g.members.length + ((g.type || 'group') === 'channel' ? ' مشترک' : ' عضو') : ''; } const other = rid.slice(3).split('|').find((p) => p !== state.me.username); if (other === BOT_USERNAME) return 'آنلاین'; const u = state.users.find((x) => x.username === other); if (state.me.isAdmin) return u ? (u.online && !u.banned ? 'آنلاین' : 'آفلاین') : ''; return ''; }
/* ---------- UID طرف مقابل ----------
   ربات UID رزروشده دارد و هرگز fetch نمی‌شود.
   لیست کاربران فقط برای ادمین پر می‌شود، پس برای بقیهٔ کاربران UID را
   یک‌بار از /api/user می‌گیریم و کش می‌کنیم تا در هدر چت نمایش داده شود. */
function knownUid(username) {
  const u = (state.users || []).find((x) => x.username === username);
  if (u && typeof u.uid === 'number') return u.uid;
  if (state.me && state.me.username === username && typeof state.me.uid === 'number') return state.me.uid;
  return state.uidCache[username] || null;
}
function fetchUid(username) {
  if (!username || username === BOT_USERNAME || knownUid(username)) return;
  if (state.uidCache[username] === 0) return;
  api('/api/user/' + encodeURIComponent(username)).then((r) => r.json()).then((d) => {
    if (!d || !d.u) return;
    state.uidCache[username] = d.u.uid;
    const i = (state.users || []).findIndex((x) => x.username === username);
    if (i !== -1) state.users[i] = { ...state.users[i], uid: d.u.uid };
    if (state.room && state.room.startsWith('dm:') && state.room.slice(3).split('|').indexOf(username) !== -1) {
      renderRoomHeader();
      /* UID تازه باید در نشانی صفحه بنشیند. چون room از قبل در URL هست،
         شرط urlRoom مانع کار می‌شد؛ باید فقط حین بازگردانی از history ساکت بمانیم. */
      syncUrl(state.room, { replace: true });
    }
  }).catch(() => {});
}
function roomUid(rid) {
  if (!rid || !rid.startsWith('dm:')) return null;
  const other = rid.slice(3).split('|').find((p) => p !== state.me.username);
  if (!other) return null;
  if (other === BOT_USERNAME) return BOT_UID;
  const uid = knownUid(other);
  if (!uid) fetchUid(other);
  return uid;
}
function renderRoomHeader() {
  roomUid(state.room); /* فقط برای کامل شدن نشانی صفحه (uid در URL می‌ماند) */
  const on = roomOnline(state.room);
  $('conv-name').textContent = roomTitle(state.room);
  /* شناسهٔ عددی عمداً روی صفحه نمایش داده نمی‌شود؛ فقط در نشانی مرورگر است */
  $('conv-sub').textContent = on || '';
  let avSrc = null;
  if (state.room && state.room.startsWith('group:')) { const g = state.groups.find((x) => 'group:' + x.id === state.room); if (g && g.avatar) avSrc = g.avatar; }
  const av = avatarEl(avSrc ? { avatar: avSrc, displayName: roomTitle(state.room) } : { displayName: roomTitle(state.room) }, 'sm');
  av.id = 'conv-av'; const old = $('conv-av'); if (old) old.replaceWith(av);
  $('conv-name').onclick = $('conv-av').onclick = () => { if (!state.room) return; openRoomInfo(state.room); };
  $('conv-name').style.cursor = 'pointer';
  /* دکمه تماس فقط در چت‌های دو نفره (DM) */
  const cb = $('conv-call');
  if (cb) {
    const isDm = state.room && state.room.startsWith('dm:');
    cb.style.display = isDm ? 'flex' : 'none';
    cb.onclick = (e) => { e.stopPropagation(); try { if (!state.room) { toast('ابتدا یک گفتگو را باز کنید'); return; } if (CALL.active) { endCall(); } else { startCallFromRoom(); } } catch (err) { toast('خطا در کلیک دکمه تماس: ' + (err && err.message)); } };
  }
}
// conv-info button removed per user request; room info still accessible via other entry points.
$('conv-more').onclick = (e) => { e.stopPropagation(); if (!state.room) return; openRoomInfo(state.room); };
/* فاز ۳: خلاصهٔ امروز — اگر ارائه‌دهنده‌ای نباشد، دکمه غیرفعال می‌ماند. */
if ($('conv-ai')) $('conv-ai').onclick = () => {
  if (!AI_CAP.enabled) { toast('هوش مصنوعی تنظیم نشده است.'); return; }
  if (!state.room) { toast('اول یک گفتگو را باز کنید'); return; }
  aiDigestSheet();
};
/* دکمهٔ برگشت داخل چت (گوشهٔ بالای صفحهٔ چت): همیشه برمی‌گردد به صفحهٔ اصلی
   لیست چت‌ها (/app) — نه به چت قبلی در history مرورگر. */
$('conv-back').onclick = () => {
  state._restoringNav = true;
  try {
    const vw = (viewHost && !viewHost.classList.contains('hidden')) ? viewHost.dataset.view : null;
    state.room = null;
    state.nav = 'chats';
    if (viewHost && !viewHost.classList.contains('hidden')) { viewHost.innerHTML = ''; viewHost.dataset.view = ''; }
    setMode('chats');
    $('conversation').classList.remove('chat-open');
    $('chat-list-column').classList.add('m-open');
    showScrim(false); closeDrawers();
    buildChatList();
    document.querySelectorAll('.nav-item').forEach((e) => e.classList.toggle('active', e.dataset.nav === 'chats'));
    /* نشانی صفحه هم به /app برگردد تا رفرش، همان لیست چت را باز کند */
    try { history.replaceState({ vx: 1, nav: 'chats', room: null, view: vw || null }, '', location.pathname); } catch (e) {}
  } finally { state._restoringNav = false; }
};
$('scrim').onclick = () => closeDrawers();
$('conv-search').onclick = () => { const sb = $('conv-searchbox'); const wasHidden = sb.classList.contains('hidden'); sb.classList.toggle('hidden'); if (wasHidden) { $('conv-search-input').value = ''; $('conv-search-input').focus(); searchChatMessages(''); } else { searchChatMessages(''); } };
$('conv-search-input').addEventListener('input', (e) => { searchChatMessages(e.target.value); });
$('conv-search-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('conv-search-input').value = ''; searchChatMessages(''); $('conv-searchbox').classList.add('hidden'); } if (e.key === 'Enter') { e.preventDefault(); const msgs = document.querySelectorAll('#messages .msg'); let found = null; for (const w of msgs) { if (!w.classList.contains('search-hide')) { found = w; break; } } if (found) { found.scrollIntoView({ behavior: 'smooth', block: 'center' }); found.querySelector('.bubble').style.transition = 'box-shadow 0.3s'; found.querySelector('.bubble').style.boxShadow = '0 0 0 2px var(--accent)'; setTimeout(() => { const b = found.querySelector('.bubble'); if (b) b.style.boxShadow = ''; }, 1500); } } });
function searchChatMessages(q) {
  const msgs = document.querySelectorAll('#messages .msg');
  if (!q) { msgs.forEach((w) => { w.classList.remove('search-hide'); w.style.boxShadow = ''; const body = w.querySelector('.msg-body'); if (body) body.querySelectorAll('mark.search-hl').forEach((m) => { m.replaceWith(document.createTextNode(m.textContent)); }); }); return; }
  const ql = q.toLowerCase();
  msgs.forEach((w) => {
    const id = w.dataset.id;
    const r = state.rooms[state.room];
    const m = r ? r.messages.find((x) => x.id === id) : null;
    const bubble = w.querySelector('.bubble');
    const body = w.querySelector('.msg-body');
    const domText = (bubble ? bubble.textContent : (w.textContent || '')).toLowerCase();
    const fromName = (m ? (m.fromName || m.from || '') : '').toLowerCase();
    const match = domText.includes(ql) || fromName.includes(ql);
    w.classList.toggle('search-hide', !match);
    if (match && body && (!m || (m.kind !== 'image' && m.kind !== 'video' && m.kind !== 'voice' && m.kind !== 'file' && m.kind !== 'audio' && m.kind !== 'sticker' && m.kind !== 'poll' && m.kind !== 'checklist'))) {
      const orig = body.textContent || '';
      const idx = orig.toLowerCase().indexOf(ql);
      if (idx >= 0) {
        body.textContent = '';
        body.appendChild(document.createTextNode(orig.slice(0, idx)));
        const mark = document.createElement('mark');
        mark.className = 'search-hl';
        mark.textContent = orig.slice(idx, idx + q.length);
        body.appendChild(mark);
        body.appendChild(document.createTextNode(orig.slice(idx + q.length)));
      }
    }
  });
}


/* ── Notification dispatch (Phase 1-c, single path) ── */
function getRoomNotifyType(rid) {
  if (!rid) return 'private';
  if (rid.startsWith('group:')) {
    try { const g = (state.groups||[]).find(x => 'group:' + x.id === rid || String(x.id) === rid.slice(6)); if (g && (g.type === 'channel' || g.isChannel)) return 'channel'; } catch(e) {}
    return 'group';
  }
  return 'private';
}
function isChatMutedActive(flags) {
  if (!flags) return false;
  const mu = flags.mutedUntil;
  if (mu === 'forever') return true;
  if (typeof mu === 'number') return mu > Date.now();
  if (!mu && flags.muted === true) return true; // legacy
  return false;
}
function getChatNotifConfig(rid, msg) {
  // Returns { show, preview, sound, muted, skipBadge }
  const S = (typeof VXSettings !== 'undefined') ? VXSettings : null;
  const get = (p, d) => { try { const v = S && S.get(p); return v === undefined ? d : v; } catch(e) { return d; } };
  const globalOn = get('notifications.enabled', true);
  const type = getRoomNotifyType(rid);
  const base = 'notifications.' + type;
  const legacyKey = type === 'private' ? 'notifications.privateMessages' : type === 'group' ? 'notifications.groupMessages' : 'notifications.channelMessages';
  let show = get(base + '.show', get(legacyKey, true));
  let preview = get(base + '.preview', get('notifications.preview', true));
  let sound = get(base + '.sound', 'default');
  const inAppSound = get('notifications.inAppSound', true);
  const desktop = get('notifications.desktop', true);
  const flags = (state.chatState && state.chatState[rid]) || {};
  const muted = isChatMutedActive(flags);
  // Per-chat exceptions override (show/preview/sound) when present
  if (flags.notify && typeof flags.notify === 'object') {
    if ('show' in flags.notify) show = !!flags.notify.show;
    if ('preview' in flags.notify) preview = !!flags.notify.preview;
    if ('sound' in flags.notify && flags.notify.sound != null) sound = flags.notify.sound;
  }
  if (!globalOn) show = false;
  if (muted) { show = false; sound = 'none'; }
  return { type, show, preview, sound: inAppSound ? sound : 'none', desktop, muted, skipBadge: muted };
}
function dispatchChatNotification(m, opts) {
  opts = opts || {};
  if (!m || !m.roomId) return;
  if (state.me && m.from === state.me.username) return;
  const rid = m.roomId;
  const isActive = rid === state.room && !document.hidden;
  const cfg = getChatNotifConfig(rid, m);
  // Unread/badge: "اگر برای چت خاموش است ... نه افزایش نشان" - skip badge increment for muted
  if (!isActive) {
    const r = state.rooms[rid];
    if (r) {
      // compute unread normally but respect mute for global badge; store raw unread on room
      r.unread = computeUnreadRaw(rid, r);
      r.unreadForBadge = cfg.skipBadge ? 0 : r.unread;
    }
  }
  // No sound/desktop for active room or muted/disabled
  if (isActive) return;
  // Silent send: still counts unread, but never sounds or pops a notification.
  if (m.silent) return;
  if (cfg.sound && cfg.sound !== 'none') playNotifSoundName(cfg.sound);
  if (cfg.show && cfg.desktop && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const title = (typeof roomTitle === 'function') ? roomTitle(rid) : 'پیام جدید';
      const body = cfg.preview ? (typeof previewText === 'function' ? previewText(m) : '') : 'پیام جدید';
      new Notification(title, { body: body || '' });
    } catch(e) {}
  }
}
function computeUnreadRaw(rid, r) {
  if (!r) return 0;
  if (r.previewOnly) return r.unread || 0;
  if (!r.last) return 0;
  const rs = (state.readState || {})[rid] || {};
  var uname = (state.me && state.me.username) || null;
  if (!uname && state.token) { try { var _p = String(state.token).split('.')[1]; var _j = JSON.parse(atob(_p.replace(/-/g,'+').replace(/_/g,'/'))); uname = _j.sub || _j.username || null; } catch(e){} }
  if (!uname) uname = 'user';
  const read = rs[uname] || 0;
  if (r.last.time <= read) return 0;
  return (r.messages || []).filter((m) => m.time > read && m.from !== uname).length;
}

function onNewMessage(m) {
  const rid = m.roomId; const r = state.rooms[rid] || (state.rooms[rid] = { messages: [], last: null, unread: 0 }); r.previewOnly = false;
  // Prevent duplicates - check by id
  if (m.id && r.messages.find(x => x.id === m.id)) return;
  // Also check for duplicate content from same user in last 30 seconds
  if (m.from === state.me?.username && r.messages.length > 0) {
    for (let i = r.messages.length - 1; i >= 0; i--) {
      const last = r.messages[i];
      if (last.from === m.from && last.content === m.content) {
        // If same content within 30 seconds, skip
        if (Math.abs((m.time || 0) - (last.time || 0)) < 30000) {
          return;
        }
        break;
      }
    }
  }
  r.messages.push(m); if (r.messages.length > HISTORY_CAP) r.messages = r.messages.slice(-HISTORY_CAP); r.last = m; r.lastSync = Date.now();
  if (rid.startsWith('dm:') && m.from !== state.me.username && !getContacts()[m.from] && m.from !== BOT_USERNAME) { const c = getContacts(); const u = state.users.find((x) => x.username === m.from); c[m.from] = u ? (u.displayName || m.from) : m.from; saveContacts(c); }
  if (rid === state.room) { addMessage(m); if (m.from === state.me.username || isNearBottom()) scrollBottom(); markRead(rid); renderReplyCounts(state.room);
    /* per-chat auto-translate (2.2): explicit opt-in per chat, never silent */
    const trLang = autoTrGet(rid);
    if (trLang && m.kind === 'text' && m.from !== state.me.username && AI_CAP.enabled) {
      setTimeout(() => {
        if (state.room !== rid) return;
        const el = document.querySelector('#messages .msg[data-id="' + m.id + '"]');
        const bub = el ? el.querySelector('.bubble') : null;
        if (bub) aiTranslateMessage(m, bub, trLang);
      }, 350);
    }
  }
  else { dispatchChatNotification(m); }
  scheduleChatListRefresh(rid === state.room ? 120 : 250);
}
function pushNotification(m) {
  // Unified dispatch path (Phase 1-c). Kept for compatibility.
  try { dispatchChatNotification(m); } catch(e) {}
}
function scrollBottom() { const c = $('messages'); c.scrollTop = c.scrollHeight; }
let _pinIdx = 0;
function canPinMessages(rid) {
  if (!rid) return false;
  if (rid.startsWith("dm:")) return true;
  if (rid.startsWith("group:")) {
    if (state.me && state.me.isAdmin) return true;
    const g = (state.groups || []).find((x) => "group:" + x.id === rid);
    if (!g) return false;
    if (g.owner === (state.me && state.me.username)) return true;
    const m = (g.members || []).find((x) => x.username === (state.me && state.me.username));
    if (!m || (m.role !== "owner" && m.role !== "admin")) return false;
    const gs = g.settings || {};
    if (gs.permissions && gs.permissions.pinMessages === false) return false;
    const rights = (gs.admins && gs.admins[state.me.username] && gs.admins[state.me.username].rights) || {};
    return rights.pinMessages !== false;
  }
  return false;
}
function pinnedMsgs(rid) {
  const globalIds = Array.isArray(state.pinned && state.pinned[rid]) ? state.pinned[rid] : [];
  /* `pinned` روی chatState بولینِ «چت سنجاق‌شده» است؛ پیام‌های سنجاق‌شدهٔ شخصی
     در `pinnedMsgs` هستند (دادهٔ قدیمی ممکن است هنوز آرایه در `pinned` باشد). */
  const chSt = (state.chatState && state.chatState[rid]) || {};
  const personalRaw = Array.isArray(chSt.pinnedMsgs) ? chSt.pinnedMsgs : chSt.pinned;
  const personalIds = Array.isArray(personalRaw) ? personalRaw : [];
  const ids = globalIds.concat(personalIds.filter((x) => globalIds.indexOf(x) < 0));
  const all = ((state.rooms[rid] || {}).messages) || [];
  return ids.map((id) => all.find((m) => m.id === id)).filter(Boolean);
}
function pinPreview(m) {
  if (!m) return "";
  if (m.kind === "text" || m.kind === "system") return esc(String(m.content || "").slice(0, 90));
  const icn = m.kind === "image" || m.kind === "gif" ? "image" : m.kind === "video" ? "video" : m.kind === "audio" || m.kind === "voice" ? "music" : m.kind === "file" ? "file" : "pin";
  return ic(icn) + "<span>" + esc(String(m.name || m.content || roomTitle(m.roomId || state.room) || "پیام")) + "</span>";
}
const _pinDismissed = new Map();
function renderPinBar() {
  const bar = $("pin-bar"); if (!bar) return;
  const msgs = pinnedMsgs(state.room);
  if (!msgs.length) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }
  const sig = msgs.map((m) => m.id).join("|");
  if (_pinDismissed.get(state.room) === sig) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }
  bar.classList.remove("hidden");
  if (_pinIdx >= msgs.length) _pinIdx = 0;
  const m = msgs[_pinIdx];
  const many = msgs.length > 1;
  bar.dataset.count = String(msgs.length);
  bar.innerHTML = '<button type="button" class="pin-bar-main" data-a="jump" aria-label="رفتن به پیام سنجاق‌شده">'
    + '<span class="pin-bar-stripe" aria-hidden="true"></span>'
    + ((m.kind === "image" || m.kind === "video" || m.kind === "gif") && (m.url || m.src) ? '<span class="pin-bar-thumb" aria-hidden="true"><img src="' + escAttr(m.url || m.src) + '" alt=""></span>' : "")
    + '<span class="pin-bar-body"><span class="pin-bar-ttl">' + ic("pin") + '<span>پیام سنجاق‌شده</span>' + (many ? ' <span class="pin-bar-count" dir="ltr">' + faNum(_pinIdx + 1) + "/" + faNum(msgs.length) + "</span>" : "") + '</span><span class="pin-bar-txt">' + pinPreview(m) + "</span></span>"
    + (many ? '<span class="pin-bar-list" aria-hidden="true">' + ic("list") + "</span>" : "")
    + "</button>"
    + (many ? '<button type="button" class="pin-bar-nav" data-a="prev" aria-label="سنجاق قبلی">' + ic("chevron-right") + "</button>" + '<button type="button" class="pin-bar-nav" data-a="next" aria-label="سنجاق بعدی">' + ic("chevron-left") + "</button>" : "")
    + '<button type="button" class="pin-bar-x" data-a="dismiss" aria-label="پنهان کردن نوار سنجاق">' + ic("x") + "</button>";
  applyIcons(bar);
  const jump = bar.querySelector('[data-a="jump"]'); if (jump) jump.onclick = () => { jumpToMsg(m.id); if (many) toast('سنجاق ' + faNum(_pinIdx + 1) + ' از ' + faNum(msgs.length)); };
  const prev = bar.querySelector('[data-a="prev"]'); if (prev) prev.onclick = () => { _pinIdx = (_pinIdx - 1 + msgs.length) % msgs.length; renderPinBar(); jumpToMsg(msgs[_pinIdx].id); };
  const next = bar.querySelector('[data-a="next"]'); if (next) next.onclick = () => { _pinIdx = (_pinIdx + 1) % msgs.length; renderPinBar(); jumpToMsg(msgs[_pinIdx].id); };
  /* × hides the banner for this session only — it does not unpin. Unpin stays
     on the message's own context menu. A new pin re-shows the banner. */
  const dismiss = bar.querySelector('[data-a="dismiss"]'); if (dismiss) dismiss.onclick = () => {
    _pinDismissed.set(state.room, sig);
    bar.classList.add("hidden"); bar.innerHTML = "";
    toast('نوار سنجاق پنهان شد — پیام همچنان سنجاق است');
  };
}
function pinToggle(msgId, scope) {
  return api("/api/pin", { method: "POST", body: JSON.stringify({ roomId: state.room, msgId: msgId, scope: scope || "global" }) })
    .then((r) => r.json()).then((d) => {
      if (d.error) { toast(d.error); return d; }
      if (d.ids) { state.pinned[state.room] = d.ids; }
      renderPinBar();
      toast((d.ids && d.ids.includes(msgId)) ? "پیام سنجاق شد" : "سنجاق برداشته شد");
      return d;
    }).catch(() => ({}));
}
function jumpToMsg(id) { const el = document.querySelector('#messages .msg[data-id="' + id + '"]'); if (!el) { toast('پیام هدف در این گفتگو بارگذاری نشده'); return; } el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('pin-highlight'); void el.offsetWidth; el.classList.add('pin-highlight'); setTimeout(() => el.classList.remove('pin-highlight'), 1400); }
function isNearBottom() { const c = $('messages'); return !!c && (c.scrollHeight - c.scrollTop - c.clientHeight) < 90; }
function updateScrollFab() {
  const fab = $('scroll-fab'), c = $('messages');
  if (!fab || !c) return;
  const near = isNearBottom();
  fab.classList.toggle('hidden', near);
  let badge = fab.querySelector('.sf-badge');
  if (near) { if (badge) badge.remove(); return; }
  const cr = c.getBoundingClientRect();
  const below = Array.from(c.querySelectorAll('.msg')).filter((el) => el.getBoundingClientRect().top > cr.bottom - 4).length;
  if (below > 0) {
    if (!badge) { badge = document.createElement('span'); badge.className = 'sf-badge'; fab.appendChild(badge); }
    badge.textContent = below > 99 ? '۹۹+' : String(below).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  } else if (badge) badge.remove();
}
$('scroll-fab').onclick = () => { scrollBottom(); };
$('messages').addEventListener('scroll', updateScrollFab);
try { new MutationObserver(updateScrollFab).observe($('messages'), { childList: true }); } catch (e) {}

/* Chat list header: transparent at the top, glass once the list scrolls under it
   (the source keeps the bar's material tied to the list's offset). */
(function initClHeadGlass() {
  const scroller = $('cl-items'), col = $('chat-list-column'), head = document.querySelector('.cl-head');
  if (!scroller || !head) return;
  let raf = 0;
  const sync = () => {
    raf = 0;
    const on = scroller.scrollTop > 4;
    head.classList.toggle('is-scrolled', on);
    if (col) col.classList.toggle('is-scrolled', on);
  };
  /* The list must clear the whole floating stack: header + search + chips,
     including the safe-area top inset and the gaps between the pieces. */
  const measure = () => {
    if (!col) return;
    const top = document.querySelector('.cl-top');
    const hh = top ? top.offsetHeight : 0;
    if (hh > 20) col.style.setProperty('--cl-chrome-h', (hh + 8) + 'px');
  };
  measure();
  window.addEventListener('resize', measure);
  const topEl = document.querySelector('.cl-top');
  if (topEl && typeof ResizeObserver === 'function') {
    try { new ResizeObserver(measure).observe(topEl); } catch (e) {}
  }
  scroller.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
  sync();
})();

/* Back-swipe: a 20px edge strip (right in RTL) drags the chat aside and the
   list back in; past 80px it pops. A dedicated strip avoids fighting the
   swipe-to-reply gesture on bubbles. */
(function initBackSwipe() {
  const conv = $('conversation');
  if (!conv) return;
  const zone = document.createElement('div');
  zone.id = 'back-swipe-zone';
  zone.setAttribute('aria-hidden', 'true');
  conv.appendChild(zone);
  const rtl = () => getComputedStyle(document.documentElement).direction === 'rtl';
  let sx = 0, sy = 0, dx = 0, active = false, decided = false;
  zone.addEventListener('pointerdown', (e) => {
    if (!conv.classList.contains('chat-open')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    sx = e.clientX; sy = e.clientY; dx = 0; active = true; decided = false;
    try { zone.setPointerCapture(e.pointerId); } catch (err) {}
  });
  zone.addEventListener('pointermove', (e) => {
    if (!active) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!decided) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(my) > Math.abs(mx)) { active = false; return; }
      decided = true;
      conv.style.transition = 'none';
      const cl = $('chat-list-column'); if (cl) cl.style.transition = 'none';
    }
    const dir = rtl() ? 1 : -1;
    dx = Math.max(0, mx * dir);
    conv.style.transform = 'translateX(' + (dx * .4 * dir) + 'px)';
    const cl = $('chat-list-column');
    if (cl) cl.style.transform = 'translateX(' + ((rtl() ? -30 + dx * .1 : 30 - dx * .1)) + '%)';
  });
  const end = () => {
    if (!active) return;
    active = false;
    if (!decided) return;
    const dir = rtl() ? 1 : -1;
    const dur = '280ms cubic-bezier(.4,0,.2,1)';
    const cl = $('chat-list-column');
    conv.style.transition = 'transform ' + dur;
    if (cl) cl.style.transition = 'transform ' + dur;
    if (dx > 80) {
      conv.style.transform = 'translateX(' + (100 * dir) + '%)';
      if (cl) cl.style.transform = 'translateX(0)';
      setTimeout(() => {
        conv.style.transition = ''; conv.style.transform = '';
        if (cl) { cl.style.transition = ''; cl.style.transform = ''; }
        const back = $('conv-back'); if (back) back.click();
      }, 240);
    } else {
      conv.style.transform = '';
      if (cl) cl.style.transform = '';
    }
    dx = 0;
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
})();
function daySep(t) { const d = new Date(t); const s = d.toLocaleDateString('fa-IR'); return s; }
// یافتن همهٔ ایموجی‌های متن به صورت خوشه‌های تک‌دیداری (grapheme cluster)
function emojiRuns(text) {
  if (!text || typeof text !== 'string') return [];
  const out = [];
  const hasSeg = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';
  if (hasSeg) {
    const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
    for (const s of seg.segment(text)) {
      const g = s.segment;
      if (/^[\p{Extended_Pictographic}\p{Emoji_Presentation}][\uFE0F\u200D\p{Extended_Pictographic}\p{Emoji_Presentation}]*$/u.test(g)) out.push(g);
    }
    return out;
  }
  const re = /[\p{Extended_Pictographic}]/gu;
  return (text.match(re) || []);
}
function emojiOnly(text) {
  if (!text || typeof text !== 'string') return false;
  const t = text.trim();
  if (!t) return false;
  const tokens = t.split(/\s+/);
  if (tokens.some((s) => !s)) return false;
  return tokens.every((s) => /^[\p{Extended_Pictographic}\p{Emoji_Presentation}][\uFE0F\u200D\p{Extended_Pictographic}\p{Emoji_Presentation}]*$/u.test(s));
}
function emojiCount(text) {
  return emojiRuns(text).length;
}
// آیا کنار پیام آواتار نمایش داده شود؟ فقط در گروه‌ها (نه چت خصوصی، نه کانال)
function showMsgAvatar() {
  if (!state.room || !state.room.startsWith('group:')) return false;
  const g = state.groups.find((x) => 'group:' + x.id === state.room);
  return !g || (g.type || 'group') !== 'channel';
}
/* نوار اعتبار پست: برچسب «ربات»، برچسب «تولید شده با هوش مصنوعی» و لینک منبع.
   داده‌ها ساختاریافته‌اند (m.ai / m.source) و هرگز داخل متن پیام نیستند، پس
   اینجا جداگانه و با escaping کامل رندر می‌شوند. */
function provenanceEl(m) {
  const isBot = !!(m.fromBot || (m.ai && m.ai.generated) ||
    ((state.users.find((u) => u.username === m.from) || {}).isBot) ||
    m.from === BOT_USERNAME);
  const ai = (m.ai && m.ai.generated) ? (m.ai.label || 'تولید شده با هوش مصنوعی') : '';
  const src = (m.source && typeof m.source === 'object') ? m.source : null;
  if (!isBot && !ai && !src) return null;

  const row = document.createElement('div'); row.className = 'msg-prov';
  let html = '';
  if (isBot) html += '<span class="prov-bot" title="این پیام را یک ربات فرستاده">' + ic('robot') + 'ربات</span>';
  if (ai) html += '<span class="prov-ai">' + ic('sparkles') + esc(ai) + '</span>';
  if (src && src.url) {
    // sanitizeLinkHref فقط http/https را قبول می‌کند و
    // نام کاربری/رمز و کاراکترهای کنترلی را رد می‌کند.
    const href = VXSanitize.sanitizeLinkHref(src.url);
    if (href) {
      const site = src.site || (() => { try { return new URL(href).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
      html += '<a class="prov-src" href="' + escAttr(href) + '" target="_blank" rel="noopener noreferrer" rel="noopener noreferrer nofollow ugc">'
        + ic('link') + '<span>' + esc(src.title ? src.title + ' — ' + site : ('منبع: ' + site)) + '</span></a>';
    }
  }
  row.innerHTML = html;
  return row.childNodes.length ? row : null;
}
/* Stage 3 — placeholder shown while a room has no messages (before history
   arrives or when the room is simply empty). Text-only DOM (textContent),
   token-driven CSS, aria-live for screen readers. */
/* Stage 3 — unread divider: Telegram-style «پیام‌های نخوانده» marker.
   Captured at open time (before markRead consumes the counter) and
   inserted before the first unread incoming message once the history
   batch renders. DOM-only: disappearing on reload matches Telegram. */
function insertUnreadDivider(rid) {
  const hint = state._unreadHint;
  if (!hint || hint.rid !== rid || hint.count <= 0) return;
  const r = state.rooms[rid];
  const box = $('messages');
  if (!r || !r.messages || !box) return;
  const first = r.messages.find((m) => m.time > hint.mark && m.from !== state.me.username);
  if (!first) return;
  const old = box.querySelector('.unread-sep'); if (old) old.remove();
  let target = null;
  for (const n of box.querySelectorAll('.msg')) { if (n.dataset.id === first.id) { target = n; break; } }
  if (!target) return;
  const sep = document.createElement('div');
  sep.className = 'unread-sep';
  sep.setAttribute('role', 'separator');
  sep.innerHTML = '<span>' + ic('mail') + 'پیام‌های نخوانده</span>';
  target.parentElement.insertBefore(sep, target);
  delete state._unreadHint;
}

function updateMessagesEmpty() {
  const box = $('messages');
  if (!box || !state.room) return;
  let p = box.querySelector('.msgs-empty');
  if (box.children.length) { if (p) p.remove(); return; }
  const rid = state.room;
  const isGroup = rid.startsWith('group:');
  let avSrc = null, title = '', other = null;
  if (isGroup) {
    const g = state.groups.find((x) => 'group:' + x.id === rid);
    title = g ? g.name : rid;
    avSrc = g && g.avatar ? g.avatar : null;
  } else {
    other = rid.slice(3).split('|').find((u) => u !== state.me.username) || rid;
    title = roomTitle(rid);
    const u = state.users.find((x) => x.username === other);
    avSrc = u && u.avatar ? u.avatar : null;
  }
  if (!p) {
    p = document.createElement('div');
    p.className = 'msgs-empty';
    p.setAttribute('role', 'status');
    p.setAttribute('aria-live', 'polite');
    const wrap = document.createElement('div'); wrap.className = 'me-wrap';
    wrap.appendChild(avatarEl(avSrc ? { avatar: avSrc, displayName: title } : { displayName: title }, 'lg'));
    const h = document.createElement('h3'); h.textContent = title;
    const sub = document.createElement('p');
    sub.textContent = (isGroup && !roomCanPost(rid)) ? 'هنوز پیامی در این کانال منتشر نشده است.' : (isGroup ? 'اولین پیام این گفت‌وگو را بفرست.' : 'هنوز پیامی نیست. اولین پیام را بفرست.');
    wrap.append(h, sub);
    p.appendChild(wrap);
  }
  box.appendChild(p);
}
function renderMessagesBatch(messages) {
  const box0 = $('messages');
  if (box0) { const ph0 = box0.querySelector('.msgs-empty'); if (ph0) ph0.remove(); }
  if (!messages.length) { updateMessagesEmpty(); return; }
  // Remove duplicates in the batch
  const seen = new Set();
  messages = messages.filter(m => {
    if (!m || !m.id) return true;
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
  const msgs = $('messages');
  const frag = document.createDocumentFragment();
  const rmap = replyCountMap(messages);
  
  for (const m of messages) {
    try {
    const d = new Date(m.time); const ds = d.toLocaleDateString('fa-IR');
    if (ds !== state.lastDay) {
      state.lastDay = ds;
      const sep = document.createElement('div'); sep.className = 'day-sep';
      sep.innerHTML = '<span>' + ds + '</span>';
      frag.appendChild(sep);
    }
    const mine = m.from === state.me.username;
    const wrap = document.createElement('div'); wrap.className = 'msg ' + (mine ? 'mine' : ''); wrap.dataset.id = m.id; wrap.dataset.from = m.from || '';
    /* Grouping needs the timestamp: same sender + gap < 5min stays one run. */
    wrap.dataset.time = String(m.time || '');
    /* Telegram parity: پیام‌های خروجی هرگز آواتار فرستنده ندارند */
    if (showMsgAvatar() && !mine) {
      const av = avatarEl(state.users.find((u) => u.username === m.from) || { displayName: m.from }, 'xs');
      wrap.innerHTML = '<div class="msg-av">' + av.outerHTML + '</div>';
    } else {
      wrap.classList.add('no-av');
    }
    const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.dataset.id = m.id; bubble.dataset.from = m.from || '';
    // پست‌های رباتی: برچسب «ربات»، برچسب هوش مصنوعی، لینک منبع و شمار بازدید
    const prov = provenanceEl(m);
    if (prov) bubble.appendChild(prov);
    // inline reply quote (quoted message preview)
    if (m.replyTo && m.replyTo.id) {
      bubble.appendChild(replyRef(m.replyTo));
    } else if (m.replyToId) {
      const orig = (state.rooms[state.room] || {}).messages.find((x) => x.id === m.replyToId);
      if (orig) bubble.appendChild(replyRef(orig));
    }
    /* Telegram marks forwarded messages above the text, in the brand blue. */
    if (m.fwdFrom) {
      const fwd = document.createElement('div');
      fwd.className = 'fwd-label';
      const fwdName = m.fwdFrom === state.me.username ? 'شما' : ((state.users.find((u) => u.username === m.fwdFrom) || {}).displayName || m.fwdFrom);
      fwd.textContent = 'فوروارد از: ' + fwdName;
      bubble.appendChild(fwd);
    }
    const bodyNode = bodyEl(m);
    bubble.appendChild(bodyNode);
    // ── فاز ۳: ترجمه/رونویسی همیشه «زیر» پیام اصلی می‌نشیند ──
    if (state.transcripts && state.transcripts[m.id]) bubble.appendChild(aiTranscriptEl(m.id));
    if (state.translations && state.translations[m.id]) bubble.appendChild(aiTranslationEl(m.id));
    if (BOOKMARK_IDLE.has((m.roomId || state.room) + '|' + m.id)) {
      const savedBadge = document.createElement('span');
      savedBadge.className = 'msg-saved';
      savedBadge.title = 'در پیام‌های ذخیره‌شده';
      savedBadge.innerHTML = ic('bookmark');
      bubble.appendChild(savedBadge);
      applyIcons(savedBadge);
    }
    const meta = document.createElement('div'); meta.className = 'msg-meta';
    let statusHtml = '';
    let statusRead = false;
    if (mine) {
      if (m.status === 'queued' || m.pending) {
        statusHtml = ic('clock');
      } else if (m.status === 'failed') {
        statusHtml = ic('alert-circle');
      } else if (isReadByOther(state.room, m)) {
        statusHtml = ic('check-check');
        statusRead = true;
      } else {
        statusHtml = ic('check-check');
      }
    }
    const timeHtml = '<span class="msg-time' + (statusRead ? ' is-read' : '') + '">' + fmt(m.time) + statusHtml + '</span>';
    let extraMeta = '';
    // شمار بازدید یکتا — فقط عدد، نه هویت بیننده
    if (typeof m.views === 'number' && m.views > 0) extraMeta += '<span class="msg-views" title="تعداد بازدیدکننده">' + ic('gauge') + ' ' + m.views.toLocaleString('fa-IR') + '</span>';
    meta.innerHTML = extraMeta + ((m.edited || m.editedAt) ? '<span class="msg-ed">ویرایش‌شده</span>' + timeHtml : timeHtml);
    /* Telegram iOS keeps the time on its own line at the bubble's trailing
       edge, never inline with the text. */
    bubble.appendChild(meta);
    applyReplyBadge(wrap, m, rmap);
    wrap.appendChild(bubble);
    const hasReactions = (m.reactions && typeof m.reactions === 'object' && !Array.isArray(m.reactions) && Object.keys(m.reactions).some((k) => (Array.isArray(m.reactions[k]) ? m.reactions[k].length > 0 : !!m.reactions[k])));
    if (hasReactions) wrap.appendChild(reactionsEl(m));
    const actions = document.createElement('div'); actions.className = 'msg-actions';
    let actionsHTML = '<button class="icon-btn" data-a="smile" aria-label="واکنش">' + ic('smile') + '</button><button class="icon-btn" data-a="reply" aria-label="پاسخ">' + ic('reply') + '</button><button class="icon-btn" data-a="forward" aria-label="فوروارد">' + ic('forward') + '</button>';
    if (m.from === state.me.username) actionsHTML += '<button class="icon-btn danger" data-a="delete" aria-label="حذف پیام">' + ic('trash-2') + '</button>';
    actionsHTML += '<button class="icon-btn" data-a="more" aria-label="گزینه‌های بیشتر">' + ic('more-vertical') + '</button>';
    actions.innerHTML = actionsHTML;
    actions.querySelector('[data-a="smile"]').onclick = (e) => { e.stopPropagation(); openReactionPicker(m, bubble); };
    actions.querySelector('[data-a="reply"]').onclick = (e) => { e.stopPropagation(); setReply(m); };
    actions.querySelector('[data-a="forward"]').onclick = (e) => { e.stopPropagation(); openForward(m.id); };
    if (m.from === state.me.username) actions.querySelector('[data-a="delete"]').onclick = async (e) => { e.stopPropagation(); const d = await askDeleteScope(); if (d) sendDeleteMsg(m.id, d.forEveryone); };
    actions.querySelector('[data-a="more"]').onclick = (e) => { e.stopPropagation(); const w = e.target.closest('.msg'); const anchor = w ? (w.querySelector('.bubble') || w) : null; openMsgCtx(m, anchor, { x: e.clientX, y: e.clientY }); };
    wrap.appendChild(actions);
    // new mini reply + reaction rail (desktop)
    const miniReply=document.createElement('button'); miniReply.className='msg-mini-reply'; miniReply.innerHTML=ic('reply'); miniReply.title='پاسخ'; miniReply.setAttribute('aria-label','پاسخ به پیام'); miniReply.onclick=(e)=>{ e.stopPropagation(); setReply(m); }; wrap.appendChild(miniReply);
    const rail=document.createElement('div'); rail.className='msg-react-rail';
    const mainEm=document.createElement('button'); mainEm.className='rr-main'; mainEm.textContent='😊'; mainEm.title='واکنش'; mainEm.setAttribute('aria-label','واکنش سریع'); rail.appendChild(mainEm);
    const pop=document.createElement('div'); pop.className='rr-pop';
    const more=document.createElement('button'); more.className='rr-more'; more.innerHTML=ic('more-horizontal'); more.title='همه ایموجی‌ها'; more.onclick=(e)=>{ e.stopPropagation(); openReactionPicker(m,bubble); }; pop.appendChild(more);
    REACTIONS.forEach(em=>{ const b=document.createElement('button'); b.className='rr-emoji'; b.textContent=em; b.onclick=(e)=>{ e.stopPropagation(); toggleReaction(m.id,em,m.roomId||state.room,m); }; pop.appendChild(b); });
    rail.appendChild(pop); wrap.appendChild(rail);
    if (m.kind === 'sticker') {
      wrap.classList.add('msg-sticker', 'emoji-enter');
      setTimeout(() => wrap.classList.remove('emoji-enter'), 500);
    } else if ((!m.kind || m.kind === 'text') && emojiOnly(m.content) && emojiCount(m.content) < 5) {
      const cnt = emojiCount(m.content);
      wrap.classList.add('msg-emoji-only', 'emoji-enter');
      const fs = cnt <= 1 ? 64 : cnt === 2 ? 46 : cnt === 3 ? 38 : 32;
      bubble.style.fontSize = fs + 'px';
      setTimeout(() => wrap.classList.remove('emoji-enter'), 500);
    }
    frag.appendChild(wrap);
    } catch (err) {
      try { console.error('msg render fail', m && m.id, err); } catch (e) {}
      const fb = document.createElement('div');
      fb.className = 'msg ' + ((m && m.from === state.me.username) ? 'mine' : '') + ' no-av';
      if (m && m.id) fb.dataset.id = m.id;
      const fbub = document.createElement('div'); fbub.className = 'bubble'; fbub.dataset.id = m && m.id; fbub.dataset.from = m && m.from;
      fbub.textContent = (m && (m.content || m.name)) || '⚠️';
      fb.appendChild(fbub);
      frag.appendChild(fb);
    }
  }
  
  msgs.appendChild(frag);
  applyMsgGrouping(msgs);
  applyIcons(msgs);
  scrollBottom();
}
/* فاز ۵C — گروه‌بندی پیام‌های پشت‌سرهم یک فرستنده.
   فقط کلاس روی گره‌های موجود می‌گذارد، پس هم برای رندر کامل و هم برای
   append تدریجی (پیام تازه) درست کار می‌کند. روز-جداکننده گروه را می‌شکند. */
function applyMsgGrouping(container) {
  const c = container || $('messages');
  if (!c) return;
  const nodes = Array.from(c.querySelectorAll('.msg'));
  for (const n of nodes) n.classList.remove('grp-first', 'grp-mid', 'grp-last', 'grp-only');
  /* Telegram: same sender stays grouped only while the gap is under 5 minutes. */
  const sameRun = (a, b) => {
    if (!a || !b || a.dataset.from !== b.dataset.from || a.nextElementSibling !== b) return false;
    const ta = Number(a.dataset.time || 0), tb = Number(b.dataset.time || 0);
    if (!ta || !tb) return true;
    return Math.abs(tb - ta) < 5 * 60 * 1000;
  };
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const prev = nodes[i - 1];
    const next = nodes[i + 1];
    const contPrev = sameRun(prev, n);
    const contNext = sameRun(n, next);
    if (!contPrev && !contNext) n.classList.add('grp-only');
    else if (!contPrev) n.classList.add('grp-first');
    else if (!contNext) n.classList.add('grp-last');
    else n.classList.add('grp-mid');
  }
}
function addMessage(m) {
  if (!m) return;
  // Check if message already exists in DOM
  if (m.id && document.querySelector('.msg[data-id="' + m.id + '"]')) return;
  renderMessagesBatch([m]);
}
function replyCountMap(arr) {
  const map = {};
  for (const x of arr) {
    const t = (x && x.replyTo && x.replyTo.id) || (x && x.replyToId);
    if (t) map[t] = (map[t] || 0) + 1;
  }
  return map;
}
function applyReplyBadge(wrap, m, map) {
  const id = m ? m.id : (wrap && wrap.dataset.id);
  if (!id || !wrap) return;
  const meta = wrap.querySelector('.msg-meta');
  if (!meta) return;
  const arr = (state.rooms[state.room] || {}).messages || [];
  const n = (map || replyCountMap(arr))[id] || 0;
  let rc = meta.querySelector('.msg-rc');
  if (!n) { if (rc) rc.remove(); return; }
  if (!rc) { rc = document.createElement('span'); rc.className = 'msg-rc'; rc.title = 'پاسخ‌ها'; rc.setAttribute('role', 'button'); meta.appendChild(rc); }
  rc.innerHTML = ic('corner-up-right') + '<b>' + n.toLocaleString('fa-IR') + '</b>';
  rc.onclick = (ev) => { ev.stopPropagation();
    const first = arr.find((x) => ((x.replyTo && x.replyTo.id) || x.replyToId) === id);
    if (first) jumpToMsg(first.id);
  };
  applyIcons(rc);
}
function renderReplyCounts(rid) {
  if (rid !== state.room) return;
  const map = replyCountMap((state.rooms[rid] || {}).messages || []);
  document.querySelectorAll('#messages .msg[data-id]').forEach((el) => {
    applyReplyBadge(el, null, map);
  });
}
function refreshDeletedRefs(id) {
  document.querySelectorAll('.reply-ref[data-target="' + id + '"]').forEach((r) => {
    r.classList.add('deleted');
    const tx = r.querySelector('.rr-text'); if (tx) tx.textContent = 'پیام حذف شده';
    const ic = r.querySelector('.rr-ico'); if (ic) ic.replaceWith(Object.assign(document.createElement('i'), { className: 'rr-ico' }));
    r.onclick = null; r.setAttribute('aria-label', 'پیام حذف شده');
  });
  if (state.replyTo && state.replyTo.id === id) {
    const bar = $('reply-bar');
    if (bar && !bar.classList.contains('hidden')) {
      const tx = bar.querySelector('.rp-txt'); if (tx) tx.textContent = 'پیام حذف شده';
    }
  }
}
function replyRef(rt) {
  const r = document.createElement('div'); r.className = 'reply-ref';
  let from = '', txt = '', targetId = '';
  if (rt && typeof rt.snippet === 'string') {
    from = rt.name === state.me.username ? 'شما' : ((state.users.find((u) => u.username === rt.name) || {}).displayName || rt.name || '');
    txt = rt.snippet; targetId = rt.id || '';
  } else if (rt) {
    from = rt.from === state.me.username ? 'شما' : (rt.fromName || roomTitle(rt.roomId || state.room));
    txt = previewText(rt); targetId = rt.id || '';
  }
  if (!txt) txt = 'پیام';
  const deleted = !!targetId && state.deletedIds && state.deletedIds.has(targetId);
  if (deleted) { from = ''; txt = 'پیام حذف شده'; }
  if (targetId) r.setAttribute('data-target', targetId);
  r.innerHTML = (deleted ? '<span class="rr-from rr-del"><i data-lucide="trash-2" class="rr-ico"></i>پیام حذف شده</span>' : '<span class="rr-from"><i data-lucide="corner-up-right" class="rr-ico"></i>' + esc(from) + '</span><span class="rr-text">' + esc(txt) + '</span>');
  if (!deleted && targetId) {
    r.setAttribute('role', 'button'); r.title = 'پرش به پیام'; r.setAttribute('aria-label', 'پرش به پیام');
    r.onclick = (ev) => { ev.stopPropagation(); if (targetId) jumpToMsg(targetId); };
  }
  if (deleted) r.classList.add('deleted');
  applyIcons(r);
  return r;
}
function contactEl(m) {
  const c = m.contact || {};
  const name = String(c.name || c.displayName || c.username || m.content || 'مخاطب');
  const phone = String(c.phone || '');
  const username = String(c.username || '');
  const d = document.createElement('div');
  d.className = 'contact-card';
  const av = '<div class="contact-card-av">' + ic('user') + '</div>';
  const phoneHtml = phone ? '<div class="contact-card-phone">' + esc(phone) + '</div>' : (username ? '<div class="contact-card-phone muted">@' + esc(username) + '</div>' : '');
  d.innerHTML = av + '<div class="contact-card-body"><div class="contact-card-name">' + esc(name) + '</div>' + phoneHtml + '</div>';
  if (username) {
    d.setAttribute('role', 'button');
    d.tabIndex = 0;
    d.title = 'مشاهده پروفایل';
    const open = () => { try { if (typeof renderProfile === 'function') renderProfile(username); else if (typeof openUserProfile === 'function') openUserProfile(username); } catch (e) {} };
    d.onclick = open;
    d.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  }
  applyIcons(d);
  return d;
}
/* ═══════════════ پخش‌کنندهٔ موسیقی اختصاصی ═══════════════
   یک پخش‌کنندهٔ واحد برای همهٔ فایل‌های صوتی گفتگو: نوار چسبیده زیر
   هدر گفتگو + صفحهٔ تمام‌قد با کاور چرخان، صف پخش، تصادفی و تکرار. */
const VXM = { audio: null, queue: [], index: -1, track: null, shuffle: false, repeat: 'off', cards: new Set(), plate: null, full: null, built: false, lastPlaying: null, lastKey: '' };
function vxmFmt(s) {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
}
function vxmTrackFromMsg(m) {
  const u = (m && (m.src || m.url)) || '';
  if (!u) return null;
  return {
    url: u,
    name: m.name || 'فایل صوتی',
    artist: msgSenderName(m) || '',
    duration: (typeof m.duration === 'number' && isFinite(m.duration) && m.duration > 0) ? m.duration : 0,
    msgId: m.id,
    roomId: m.roomId || state.room,
    time: m.time || 0
  };
}
function vxmQueueFor(m) {
  try {
    const rid = m.roomId || state.room;
    const arr = (rid && state.rooms[rid] && state.rooms[rid].messages) || [];
    return arr.filter((x) => x && x.kind === 'audio' && (x.src || x.url)).map(vxmTrackFromMsg).filter(Boolean);
  } catch (e) { return []; }
}
function vxmSeekRatio(e, el) {
  const r = el.getBoundingClientRect();
  let p = (e.clientX - r.left) / Math.max(1, r.width);
  try { if (getComputedStyle(el).direction === 'rtl') p = 1 - p; } catch (err) {}
  return Math.max(0, Math.min(1, p));
}
function vxmEnsure() {
  if (VXM.built) return;
  VXM.built = true;
  const a = new Audio();
  a.preload = 'metadata';
  VXM.audio = a;
  try { a.volume = Math.max(0, Math.min(1, parseFloat(localStorage.getItem('vx_music_volume') || '1') || 1)); } catch (e) {}
  a.addEventListener('play', () => {
    if (window._cva && window._cva !== a) { try { window._cva.pause(); } catch (e) {} }
    window._cva = a;
    vxmPaint();
  });
  a.addEventListener('pause', () => vxmPaint());
  a.addEventListener('timeupdate', () => vxmPaint());
  a.addEventListener('loadedmetadata', () => vxmPaint(true));
  a.addEventListener('volumechange', () => {
    try { localStorage.setItem('vx_music_volume', String(a.volume)); } catch (e) {}
    vxmPaint();
  });
  a.addEventListener('ended', () => {
    if (VXM.repeat === 'one') { try { a.currentTime = 0; a.play().catch(() => {}); } catch (e) {} return; }
    if (VXM.index < VXM.queue.length - 1) vxmStep(1);
    else if (VXM.repeat === 'all' && VXM.queue.length) vxmPlayAt(0);
    else vxmPaint(true);
  });
  /* A single failure fires both `error` and the play() rejection; show the
     message once per track instead of stacking two identical toasts. */
  a.addEventListener('error', () => {
    VXM.lastErrKey = VXM.track ? (VXM.track.msgId + ':' + VXM.track.url) : '';
    if (VXM.track && VXM.errShown !== VXM.lastErrKey) { VXM.errShown = VXM.lastErrKey; toast('پخش این فایل صوتی ممکن نیست'); }
    vxmPaint(true);
  });

  const plate = document.createElement('div');
  plate.id = 'vx-music-plate';
  plate.className = 'vxm-plate hidden';
  plate.setAttribute('role', 'region');
  plate.setAttribute('aria-label', 'پخش‌کنندهٔ موسیقی');
  plate.innerHTML = '<button type="button" class="vxm-cover" data-vxm="expand" aria-label="باز کردن پخش‌کننده">' + ic('music') + '</button>'
    + '<button type="button" class="vxm-meta" data-vxm="expand"><span class="vxm-title"></span><span class="vxm-artist"></span></button>'
    + '<div class="vxm-ctrls">'
    +   '<button type="button" class="vxm-ib" data-vxm="prev" aria-label="قبلی">' + ic('skip-back') + '</button>'
    +   '<button type="button" class="vxm-ib vxm-play" data-vxm="toggle" aria-label="پخش/توقف">' + ic('play') + '</button>'
    +   '<button type="button" class="vxm-ib" data-vxm="next" aria-label="بعدی">' + ic('skip-forward') + '</button>'
    +   '<button type="button" class="vxm-ib vxm-vol-btn" data-vxm="vol" aria-label="صدا" aria-haspopup="true">' + ic('volume-2') + '</button>'
    +   '<button type="button" class="vxm-ib vxm-close" data-vxm="close" aria-label="بستن">' + ic('x') + '</button>'
    + '</div>'
    + '<div class="vxm-line" data-vxm-seek><div class="vxm-fill"></div></div>'
    + '<div class="vxm-vol-pop" hidden><input type="range" min="0" max="100" value="100" step="1" aria-label="صدا"></div>';
  VXM.plate = plate;

  const full = document.createElement('div');
  full.id = 'vx-music-full';
  full.className = 'vxm-full hidden';
  full.setAttribute('role', 'dialog');
  full.setAttribute('aria-modal', 'true');
  full.setAttribute('aria-label', 'پخش‌کنندهٔ موسیقی');
  full.innerHTML = '<div class="vxm-aurora" aria-hidden="true"></div>'
    + '<div class="vxm-full-head">'
    +   '<button type="button" class="vxm-ib" data-vxm="collapse" aria-label="بستن">' + ic('chevron-down') + '</button>'
    +   '<div class="vxm-full-head-txt"><span>در حال پخش</span><small class="vxm-full-from"></small></div>'
    +   '<button type="button" class="vxm-ib" data-vxm="close" aria-label="بستن">' + ic('x') + '</button>'
    + '</div>'
    + '<div class="vxm-full-body">'
    +   '<div class="vxm-disc"><div class="vxm-disc-cover">' + ic('music') + '</div></div>'
    +   '<div class="vxm-full-info"><div class="vxm-full-title"></div><div class="vxm-full-artist"></div></div>'
    +   '<div class="vxm-seek"><input type="range" min="0" max="1000" value="0" step="1" aria-label="نوار پیشرفت"></div>'
    +   '<div class="vxm-times"><span class="vxm-cur">0:00</span><span class="vxm-dur">0:00</span></div>'
    +   '<div class="vxm-full-controls">'
    +     '<button type="button" class="vxm-ib" data-vxm="shuffle" aria-label="تصادفی">' + ic('shuffle') + '</button>'
    +     '<button type="button" class="vxm-ib big" data-vxm="prev" aria-label="قبلی">' + ic('skip-back') + '</button>'
    +     '<button type="button" class="vxm-play-big" data-vxm="toggle" aria-label="پخش/توقف">' + ic('play') + '</button>'
    +     '<button type="button" class="vxm-ib big" data-vxm="next" aria-label="بعدی">' + ic('skip-forward') + '</button>'
    +     '<button type="button" class="vxm-ib" data-vxm="repeat" aria-label="تکرار">' + ic('repeat') + '</button>'
    +   '</div>'
    +   '<div class="vxm-volume">' + ic('volume-2') + '<input type="range" min="0" max="100" value="100" step="1" aria-label="صدا"></div>'
    +   '<div class="vxm-queue"><div class="vxm-queue-title">صف پخش</div><div class="vxm-queue-list"></div></div>'
    + '</div>';
  VXM.full = full;

  function act(e) {
    const b = e.target.closest('[data-vxm]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const what = b.dataset.vxm;
    if (what === 'toggle') vxmToggle();
    else if (what === 'prev') vxmStep(-1);
    else if (what === 'next') vxmStep(1);
    else if (what === 'close') vxmClose();
    else if (what === 'expand') vxmOpenFull();
    else if (what === 'collapse') vxmCloseFull();
    else if (what === 'vol') { var pop = plate.querySelector('.vxm-vol-pop'); if (pop) pop.hidden = !pop.hidden; }
    else if (what === 'shuffle') { VXM.shuffle = !VXM.shuffle; vxmPaint(true); }
    else if (what === 'repeat') { VXM.repeat = VXM.repeat === 'off' ? 'all' : (VXM.repeat === 'all' ? 'one' : 'off'); vxmPaint(true); }
  }
  plate.addEventListener('click', act);
  full.addEventListener('click', act);
  full.addEventListener('click', (e) => {
    if (e.target === full || (e.target.classList && e.target.classList.contains('vxm-aurora'))) vxmCloseFull();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && VXM.full && !VXM.full.classList.contains('hidden')) vxmCloseFull();
  });

  const line = plate.querySelector('.vxm-line');
  let seeking = false;
  const seekAt = (e) => {
    if (!a || !isFinite(a.duration) || !a.duration) return;
    a.currentTime = Math.max(0, Math.min(a.duration, vxmSeekRatio(e, line) * a.duration));
    vxmPaint(true);
  };
  line.addEventListener('pointerdown', (e) => { seeking = true; try { line.setPointerCapture(e.pointerId); } catch (err) {} seekAt(e); });
  line.addEventListener('pointermove', (e) => { if (seeking) seekAt(e); });
  line.addEventListener('pointerup', () => { seeking = false; });
  line.addEventListener('pointercancel', () => { seeking = false; });

  const range = full.querySelector('.vxm-seek input');
  range.addEventListener('input', () => {
    if (a && isFinite(a.duration) && a.duration > 0) a.currentTime = (Number(range.value) / 1000) * a.duration;
  });
  const vol = full.querySelector('.vxm-volume input');
  const plateVol = plate.querySelector('.vxm-vol-pop input');
  const plateVolBtn = plate.querySelector('.vxm-vol-btn');
  function syncVolume() {
    const lvl = a ? Math.round((a.muted ? 0 : a.volume) * 100) : 100;
    if (vol && Number(vol.value) !== lvl) vol.value = String(lvl);
    if (plateVol && Number(plateVol.value) !== lvl) plateVol.value = String(lvl);
    if (plateVolBtn) plateVolBtn.innerHTML = ic(lvl === 0 ? 'volume-x' : 'volume-2');
  }
  function setVolume(level) {
    if (!a) return;
    const v = Math.max(0, Math.min(1, level / 100));
    a.volume = v; a.muted = v === 0;
    syncVolume();
  }
  vol.addEventListener('input', () => setVolume(Number(vol.value)));
  if (plateVol) plateVol.addEventListener('input', () => setVolume(Number(plateVol.value)));
  syncVolume();
  document.addEventListener('click', (e) => {
    const pop = plate.querySelector('.vxm-vol-pop');
    if (pop && !pop.hidden && !e.target.closest('.vxm-vol-pop') && !e.target.closest('.vxm-vol-btn')) pop.hidden = true;
  });
  full.querySelector('.vxm-queue-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-qidx]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    vxmPlayAt(Number(b.dataset.qidx));
  });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => { if (VXM.audio) VXM.audio.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler('pause', () => { if (VXM.audio) VXM.audio.pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', () => vxmStep(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => vxmStep(1));
      navigator.mediaSession.setActionHandler('seekto', (d) => { if (VXM.audio && d && d.seekTime != null) VXM.audio.currentTime = d.seekTime; });
    } catch (e) {}
  }

  /* The mini player is global chrome: it lives on <body> and floats above the
     bottom pill (or above the composer inside a chat) instead of being tied to
     one conversation's header. */
  document.body.appendChild(plate);
  document.body.appendChild(full);
  applyIcons(plate);
  applyIcons(full);
}
function vxmRenderQueue() {
  const full = VXM.full;
  if (!full) return;
  const list = full.querySelector('.vxm-queue-list');
  if (!list) return;
  if (!VXM.queue.length) { list.innerHTML = '<div class="vxm-qempty">صف پخش خالی است</div>'; return; }
  list.innerHTML = VXM.queue.map((t, i) => '<button type="button" class="vxm-qitem' + (i === VXM.index ? ' active' : '') + '" data-qidx="' + i + '">'
    + '<span class="vxm-qcover">' + ic('music') + '</span>'
    + '<span class="vxm-qmeta"><b>' + esc(t.name || '') + '</b><small>' + esc(t.artist || '') + '</small></span>'
    + '<span class="vxm-qdur">' + vxmFmt(t.duration) + '</span></button>').join('');
  applyIcons(list);
}
function vxmPaint(force) {
  const a = VXM.audio;
  if (!a) return;
  const plate = VXM.plate, full = VXM.full;
  if (!plate || !full) return;
  const hasTrack = !plate.classList.contains('hidden');
  document.body.classList.toggle('vxm-active', hasTrack);
  vxmSyncChrome();
  const t = VXM.track;
  const dur = (isFinite(a.duration) && a.duration > 0) ? a.duration : ((t && t.duration) || 0);
  const cur = a.currentTime || 0;
  const pct = dur ? Math.max(0, Math.min(100, cur / dur * 100)) : 0;
  const playing = !a.paused;
  const key = t ? (t.roomId + ':' + t.msgId + ':' + t.url) : '';
  if (force || key !== VXM.lastKey) {
    VXM.lastKey = key;
    plate.querySelector('.vxm-title').textContent = t ? t.name : '';
    plate.querySelector('.vxm-artist').textContent = t ? (t.artist || '') : '';
    full.querySelector('.vxm-full-title').textContent = t ? t.name : '';
    full.querySelector('.vxm-full-artist').textContent = t ? (t.artist || '') : '';
    full.querySelector('.vxm-full-from').textContent = t ? (t.artist || '') : '';
    vxmRenderQueue();
  }
  if (force || playing !== VXM.lastPlaying) {
    VXM.lastPlaying = playing;
    plate.classList.toggle('is-playing', playing);
    full.classList.toggle('is-playing', playing);
    const disc = full.querySelector('.vxm-disc');
    if (disc) disc.classList.toggle('playing', playing);
    const icn = playing ? 'pause' : 'play';
    const pb = plate.querySelector('.vxm-play');
    if (pb) { pb.innerHTML = ic(icn); applyIcons(pb); }
    const fb = full.querySelector('.vxm-play-big');
    if (fb) { fb.innerHTML = ic(icn); applyIcons(fb); }
    const sh = full.querySelector('[data-vxm="shuffle"]');
    if (sh) sh.classList.toggle('on', VXM.shuffle);
    const rp = full.querySelector('[data-vxm="repeat"]');
    if (rp) { rp.classList.toggle('on', VXM.repeat !== 'off'); rp.classList.toggle('one', VXM.repeat === 'one'); }
  }
  plate.querySelector('.vxm-fill').style.width = pct + '%';
  const curEl = full.querySelector('.vxm-cur');
  const durEl = full.querySelector('.vxm-dur');
  if (curEl) curEl.textContent = vxmFmt(cur);
  if (durEl) durEl.textContent = vxmFmt(dur);
  const range = full.querySelector('.vxm-seek input');
  if (range && document.activeElement !== range) range.value = String(Math.round(pct * 10));
  const vol = full.querySelector('.vxm-volume input');
  if (vol && document.activeElement !== vol) vol.value = String(Math.round((a.volume || 0) * 100));
  if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && dur) {
    try { navigator.mediaSession.setPositionState({ duration: dur, playbackRate: a.playbackRate || 1, position: Math.min(dur, cur) }); } catch (e) {}
  }
  VXM.cards.forEach((fn) => { try { fn(); } catch (e) {} });
}
/* Show the floating mini player only where the brief allows it: everywhere
   except Contacts and Settings. Music keeps playing while it is hidden. */
function vxmSyncChrome() {
  const plate = VXM.plate;
  if (!plate) return;
  const inView = viewHost && !viewHost.classList.contains('hidden');
  const view = inView ? (viewHost.dataset.view || '') : '';
  const suppressed = view === 'contacts' || view === 'settings' || ((state && state.nav) === 'settings' && !state.room);
  plate.classList.toggle('vxm-suppressed', suppressed);
}
function vxmMediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.name, artist: t.artist || 'VortexGram', album: 'VortexGram' });
  } catch (e) {}
}
function vxmPlayAt(i, q) {
  vxmEnsure();
  if (q) VXM.queue = q;
  if (!VXM.queue.length) return;
  i = Math.max(0, Math.min(i, VXM.queue.length - 1));
  VXM.index = i;
  const t = VXM.queue[i];
  VXM.track = t;
  const a = VXM.audio;
  try { a.src = t.url; a.load(); } catch (e) {}
  a.play().catch(() => {
    const k = t.msgId + ':' + t.url;
    if (VXM.errShown !== k) { VXM.errShown = k; toast('پخش این فایل صوتی ممکن نیست'); }
  });
  VXM.plate.classList.remove('hidden');
  vxmPaint(true);
  vxmMediaSession(t);
}
function vxmPlayMessage(m) {
  const track = vxmTrackFromMsg(m);
  if (!track) { toast('فایل صوتی در دسترس نیست'); return; }
  const q = vxmQueueFor(m);
  let i = q.findIndex((x) => x.msgId === track.msgId && x.url === track.url);
  if (i < 0) { q.push(track); i = q.length - 1; }
  vxmPlayAt(i, q);
}
function vxmStep(step) {
  if (!VXM.queue.length) return;
  let i = VXM.index;
  if (step > 0 && VXM.shuffle && VXM.queue.length > 1) {
    let n = i;
    while (n === i) n = Math.floor(Math.random() * VXM.queue.length);
    vxmPlayAt(n);
    return;
  }
  i += step;
  if (i < 0) i = (VXM.repeat === 'all') ? VXM.queue.length - 1 : 0;
  if (i >= VXM.queue.length) i = (VXM.repeat === 'all') ? 0 : VXM.queue.length - 1;
  if (i === VXM.index) { vxmPaint(true); return; }
  vxmPlayAt(i);
}
function vxmToggle() {
  vxmEnsure();
  const a = VXM.audio;
  if (!a) return;
  if (!a.src) {
    if (VXM.queue.length) vxmPlayAt(Math.max(0, VXM.index));
    return;
  }
  if (a.paused) a.play().catch(() => toast('پخش این فایل صوتی ممکن نیست'));
  else a.pause();
}
function vxmOpenFull() {
  vxmEnsure();
  if (!VXM.full) return;
  VXM.full.classList.remove('hidden');
  requestAnimationFrame(() => { VXM.full.classList.add('is-open'); });
  document.body.classList.add('vxm-lock');
  vxmPaint(true);
}
function vxmCloseFull() {
  if (!VXM.full) return;
  VXM.full.classList.remove('is-open');
  document.body.classList.remove('vxm-lock');
  setTimeout(() => { if (VXM.full && !VXM.full.classList.contains('is-open')) VXM.full.classList.add('hidden'); }, 220);
}
function vxmClose() {
  const a = VXM.audio;
  if (a) {
    try { a.pause(); } catch (e) {}
    try { a.removeAttribute('src'); a.load(); } catch (e) {}
  }
  VXM.track = null;
  VXM.index = -1;
  VXM.lastKey = '';
  if (VXM.plate) VXM.plate.classList.add('hidden');
  vxmCloseFull();
  vxmPaint(true);
}
function audioEl(m) {
  const u = m.src || m.url || '';
  const d = document.createElement('div');
  d.className = 'audio-card';
  const title = esc(m.name || 'فایل صوتی');
  const dur = (typeof m.duration === 'number' && isFinite(m.duration) && m.duration > 0) ? fmtDur(Math.round(m.duration)) : (m.size ? fmtBytes(m.size) : '');
  d.innerHTML = '<button class="audio-play" type="button" aria-label="پخش">' + ic('play') + '</button>'
    + '<div class="audio-meta"><div class="audio-title">' + title + '</div><div class="audio-sub">' + esc(dur) + '</div></div>'
    + '<button class="audio-open" type="button" aria-label="باز کردن پخش‌کننده">' + ic('list-music') + '</button>';
  const btn = d.querySelector('.audio-play');
  const sub = d.querySelector('.audio-sub');
  const baseSub = dur;
  const isActive = () => !!(VXM.track && VXM.track.msgId === m.id && VXM.track.url === u);
  const setBtn = (name, label) => { if (btn) { btn.innerHTML = ic(name); btn.setAttribute('aria-label', label); applyIcons(btn); } };
  const paint = () => {
    if (!d.isConnected) { VXM.cards.delete(paint); return; }
    if (!isActive()) { setBtn('play', 'پخش'); if (baseSub) sub.textContent = baseSub; return; }
    const a = VXM.audio;
    const playing = a && !a.paused;
    setBtn(playing ? 'pause' : 'play', playing ? 'مکث' : 'پخش');
    if (a && isFinite(a.duration) && a.duration > 0) sub.textContent = fmtDur(a.currentTime) + ' / ' + fmtDur(a.duration);
    else if (baseSub) sub.textContent = baseSub;
  };
  btn.onclick = (e) => {
    e.stopPropagation();
    if (isActive() && VXM.audio) {
      if (VXM.audio.paused) VXM.audio.play().catch(() => {});
      else VXM.audio.pause();
      return;
    }
    vxmPlayMessage(m);
  };
  d.querySelector('.audio-open').onclick = (e) => {
    e.stopPropagation();
    if (!isActive()) vxmPlayMessage(m);
    vxmOpenFull();
  };
  VXM.cards.add(paint);
  applyIcons(d);
  paint();
  return d;
}
function _wrapSpoiler(m, el) {
  if (!m || !m.spoiler) return el;
  const wrap = document.createElement('div'); wrap.className = 'msg-spoiler';
  el.classList.add('spoiler-target');
  wrap.appendChild(el);
  const veil = document.createElement('button'); veil.type = 'button'; veil.className = 'spoiler-veil';
  veil.innerHTML = ic('eye-off') + '<span>اسپویلر</span>';
  veil.onclick = (e) => { e.stopPropagation(); el.classList.remove('spoiler-target'); veil.remove(); };
  wrap.appendChild(veil);
  return wrap;
}
function _captionAbove(b, m, el) {
  if (!m || !m.captionAbove || !m.content) return;
  const cap = el.querySelector && el.querySelector('.media-cap'); if (cap) cap.remove();
  const c = document.createElement('div'); c.className = 'media-cap above'; c.textContent = m.content;
  b.appendChild(c);
}
function bodyEl(m) {
  const b = document.createElement('div'); b.className = 'msg-body';
  if (m.kind === 'image' || m.kind === 'video' || m.kind === 'gif') { const el = mediaEl(m); _captionAbove(b, m, el); b.appendChild(_wrapSpoiler(m, el)); }
  else if (m.kind === 'album') { const el = albumEl(m); _captionAbove(b, m, el); b.appendChild(_wrapSpoiler(m, el)); }
  else if (m.kind === 'voice') { b.appendChild(voiceEl(m)); }
  else if (m.kind === 'audio') { b.appendChild(audioEl(m)); }
  else if (m.kind === 'file') { b.appendChild(fileEl(m)); }
  else if (m.kind === 'sticker') { const s = document.createElement('img'); s.className = 'sticker'; s.src = m.sticker || m.content; b.appendChild(s); }
  else if (m.kind === 'poll') { b.appendChild(pollEl(m)); }
  else if (m.kind === 'checklist') { b.appendChild(checklistEl(m)); }
  else if (m.kind === 'location') { b.appendChild(window.VXMapLocationCard ? window.VXMapLocationCard(m) : document.createTextNode(m.content || '📍')); }
  else if (m.kind === 'contact') { b.appendChild(contactEl(m)); }
  else if (m.kind === 'system') { b.innerHTML = '<div class="sys-msg">' + ic('pin') + '<span>' + esc(m.content || '') + '</span></div>'; }
  else { b.innerHTML = formatText(m.content || ''); }
  if (m.edited || m.editedAt) { const t = document.createElement('span'); t.className = 'msg-edited'; t.textContent = ' (ویرایش شد)'; b.appendChild(t); }
  return b;
}
/* MARKDOWN TEXT FORMATTING (inline: bold, italic, code, strikethrough, links, mentions) */
function formatText(t) {
  if (!t) return '';
  let html = VXSanitize.formatText(t);
  // Handle code blocks with triple backticks
  html = html.replace(/```([^\n]*)\n([\s\S]*?)```/g, (match, lang, code) => {
    const escaped = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return '<div class="code-block"><div class="code-header"><span>' + (lang || 'code') + '</span><button class="code-copy" onclick="copyCodeBlock(this)"><i data-lucide="copy" style="width:12px;height:12px;"></i> کپی</button></div><div class="code-content"><code>' + escaped + '</code></div></div>';
  });
  // Also handle pre/code blocks
  html = html.replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/g, (match, code) => {
    const escaped = code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const unescaped = escaped.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return '<div class="code-block"><div class="code-header"><span>code</span><button class="code-copy" onclick="copyCodeBlock(this)"><i data-lucide="copy" style="width:12px;height:12px;"></i> کپی</button></div><div class="code-content"><code>' + unescaped + '</code></div></div>';
  });
  // Apply icons after a short delay
  setTimeout(() => {
    document.querySelectorAll('.code-copy i[data-lucide]').forEach(i => {
      if (typeof lucide !== 'undefined') lucide.createIcons({ nodes: [i] });
    });
  }, 0);
  return html;
}

window.copyCodeBlock = function(btn) {
  try {
    const block = btn.closest('.code-block');
    const code = block.querySelector('code').textContent;
    navigator.clipboard.writeText(code).then(() => {
      const original = btn.innerHTML;
      btn.innerHTML = '<i data-lucide="check" style="width:12px;height:12px;"></i> کپی شد';
      if (typeof lucide !== 'undefined') {
        lucide.createIcons({ nodes: [btn.querySelector('i')] });
      }
      setTimeout(() => {
        btn.innerHTML = original;
        if (typeof lucide !== 'undefined') {
          lucide.createIcons({ nodes: [btn.querySelector('i')] });
        }
      }, 1500);
    });
  } catch(e) {}
};
function mediaEl(m) {
  const d = document.createElement('div'); d.className = 'media'; if (m.size) d.dataset.size = String(m.size);
  const u = m.src || m.url;
  if (!u) {
    /* اگر URLی نرسید، هیچ درخواستی برای «undefined» زده نشود و به‌جای حباب
       خالی، پیام قابل فهم نشان داده شود. */
    d.classList.add('media-missing');
    d.textContent = m.name ? 'فایل در دسترس نیست' : 'رسانه در دسترس نیست';
    if (m.content) { const c = document.createElement('div'); c.className = 'media-cap'; c.textContent = m.content; d.appendChild(c); }
    return d;
  }
  if (m.kind === 'video') {
    const v = document.createElement('video');
    v.controls = false; v.preload = 'metadata'; v.playsInline = true; v.muted = true; v.loop = false;
    v.className = 'bubble-video';
    // Poster from first frame (canvas) — avoids black thumbnail before play.
    const genPoster = () => {
      try {
        if (v.videoWidth && v.videoHeight && !v.poster) {
          const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
          cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
          v.poster = cv.toDataURL('image/jpeg', 0.72);
        }
      } catch (e) {}
    };
    v.addEventListener('loadeddata', genPoster, { once: true });
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = 0.05; } catch (e) {} }, { once: true });
    v.addEventListener('loadedmetadata', () => {
      // Short silent videos loop like GIFs.
      try { if ((v.duration || 0) > 0 && v.duration < 15 && v.muted) v.loop = true; } catch (e) {}
    }, { once: true });
    setTimeout(genPoster, 1500);
    attachVideoTransfer(d, v, u);
    // Central play button overlay (no native controls).
    const playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'bubble-video-play'; playBtn.setAttribute('aria-label', 'پخش ویدیو'); playBtn.innerHTML = ic('play');
    playBtn.onclick = (e) => { e.stopPropagation(); openViewer(u, 'video'); };
    d.appendChild(v); d.appendChild(playBtn);
    // Duration badge.
    const badge = document.createElement('span'); badge.className = 'bubble-video-dur'; badge.textContent = '';
    v.addEventListener('loadedmetadata', () => { try { badge.textContent = vxpFmt(v.duration); } catch (e) {} }, { once: true });
    d.appendChild(badge);
    v.onclick = () => { if (v.src) openViewer(u, 'video'); };
  } else if (m.kind === 'gif') {
    /* GIF باید بی‌درنگ خودش را نشان بدهد؛ attachImageTransfer دانلودِ دستی
       می‌خواهد و تا وقتی کاربر روی دکمه نزند src اصلاً ست نمی‌شود، یعنی پیامِ
       ارسال‌شده مثل خالی به نظر می‌رسید. اینجا دانلود خودکار است، ولی مثل بقیه
       با هدر احراز هویده انجام می‌شود و اگر شکست خورد مستقیم از سرور می‌خواند. */
    const im = document.createElement('img');
    im.loading = 'lazy'; im.decoding = 'async'; im.alt = '';
    attachGifInline(d, im, u);
    warmMedia(u);
    d.appendChild(im);
  } else {
    const im = document.createElement('img'); im.loading = 'lazy'; im.alt = '';
    attachImageTransfer(d, im, u);
    warmMedia(u);
    d.appendChild(im);
  }
  if (m.content) { const c = document.createElement('div'); c.className = 'media-cap'; c.textContent = m.content; d.appendChild(c); }
  return d;
}
/* ---------- پخش GIF: پشت‌سرهم یا فقط یک‌بار ---------- */
/* با <img> نمی‌شود جلوی حلقه را گرفت، پس مدت کل GIF را از روی frame delayها
   می‌خوانیم و بعد از یک پخش کامل، آخرین فریم را روی canvas ثابت می‌کنیم. */
function gifLoopEnabled() { return localStorage.getItem('vx_gif_loop') !== '0'; }
/* مجموع delay فریم‌ها بر حسب میلی‌ثانیه؛ اگر GIF نبود یا خراب بود 0. */
function gifTotalDuration(ab) {
  try {
    const b = new Uint8Array(ab);
    if (b.length < 14 || b[0] !== 0x47 || b[1] !== 0x49 || b[2] !== 0x46) return 0;
    let p = 13;
    if (b[10] & 0x80) p += 3 * (1 << ((b[10] & 7) + 1)); /* جدول رنگ سراسری */
    let total = 0, frames = 0;
    while (p < b.length) {
      const blk = b[p];
      if (blk === 0x3B) break;                              /* پایان فایل */
      if (blk === 0x21) {                                   /* extension */
        if (b[p + 1] === 0xF9 && p + 6 <= b.length) total += (b[p + 4] | (b[p + 5] << 8)) * 10;
        let q = p + 2;
        while (q < b.length && b[q]) q += b[q] + 1;
        p = q + 1;
        continue;
      }
      if (blk === 0x2C) {                                   /* image descriptor */
        frames++;
        const flags = b[p + 9];
        let q = p + 11;                                     /* LZW min code size */
        if (flags & 0x80) q += 3 * (1 << ((flags & 7) + 1));
        while (q < b.length && b[q]) q += b[q] + 1;
        p = q + 1;
        continue;
      }
      p++;
    }
    return frames ? total : 0;
  } catch (e) { return 0; }
}
/* بعد از ms، فریم فعلی (آخرین فریم) روی canvas قفل می‌شود */
function freezeGifOnce(im, ms, blobUrl, src) {
  if (!(ms > 0)) return;
  setTimeout(() => {
    if (!im.isConnected) return;
    const w = im.naturalWidth, h = im.naturalHeight;
    if (!w || !h) return;
    try {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(im, 0, 0, w, h);
      cv.className = im.className;
      cv.style.cssText = im.style.cssText;
      cv.setAttribute('role', 'img');
      cv.dataset.gifSrc = src || '';
      cv.onclick = () => openViewer(blobUrl || cv.dataset.gifSrc, 'image', src);
      im.replaceWith(cv);
    } catch (e) {}
  }, ms + 80);
}
/* اگر تنظیم «یک‌بار» است، مدت GIF را می‌خوانیم و freezes می‌کنیم.
   منبع اول: همان blob که قبلاً کش شده (بدون شبکه)، بعد: IndexedDB،
   و برای GIFهای استاتیک خودمان (/img/gifs/) یک fetch ساده. */
function applyGifPlayback(im, src, blob) {
  if (gifLoopEnabled() || !im) return;
  const run = (ab) => { if (!ab) return; const d = gifTotalDuration(ab); if (d > 0) freezeGifOnce(im, d, im.src, src); };
  if (blob) { blob.arrayBuffer().then(run).catch(() => {}); return; }
  if (!src) return;
  if (src.startsWith('/img/')) { fetch(src).then((r) => (r.ok ? r.arrayBuffer() : null)).then(run).catch(() => {}); return; }
  vxIdbGet(src).then((b) => { if (b) run(b.arrayBuffer()); }).catch(() => {});
}

/* نمایش درجای GIF: برخلاف تصویر معمولی، بدون کلیک کاربر دانلود می‌شود. */
function attachGifInline(holder, im, src) {
  const cached = __memCache.get(src);
  if (cached) { im.src = cached; applyGifPlayback(im, src, null); im.onclick = () => openViewer(cached, 'image', src); im.classList.add('loaded'); return; }
  const ov = document.createElement('div'); ov.className = 'dl-overlay';
  const ring = dlRing(holder.closest('.album-item') ? 46 : 64);
  holder.appendChild(ov);
  let done = false;
  const finish = (blobUrl, blob) => {
    done = true;
    im.src = blobUrl;
    im.onclick = () => openViewer(blobUrl, 'image', src);
    im.classList.add('loaded');
    holder.classList.remove('dl-loading');
    ov.remove();
    applyGifPlayback(im, src, blob || null);
  };
  vxIdbGet(src).then((b) => { if (b && !done) finish(URL.createObjectURL(b), b); });
  fetchMediaStream(src, (p) => dlSet(ring, p), (blb) => {
    if (done) return;
    const u = URL.createObjectURL(blb);
    memCacheSet(src, u, blb);
    finish(u, blb);
  }, () => {
    /* اگر دانلود احراز‌هویده شکست خورد، کوکی نشست را امتحان می‌کنیم */
    if (done) return;
    done = true;
    im.src = src;
    im.onclick = () => openViewer(src, 'image', src);
    im.addEventListener('load', () => { im.classList.add('loaded'); holder.classList.remove('dl-loading'); ov.remove(); });
    im.addEventListener('error', () => { ov.remove(); dlErr(ring); });
  });
}

function albumEl(m) {
  const d = document.createElement('div'); d.className = 'album-grid';
  const urls = m.album || m.urls || (m.src ? [m.src] : m.url ? [m.url] : []);
  d.dataset.n = String(Math.min(10, urls.length));
  /* یک آیتم ⇒ مثل یک رسانهٔ معمولی نمایش داده می‌شود، نه شبکهٔ ۱×۱ */
  if (urls.length === 1) return mediaEl({ kind: 'image', src: urls[0], content: m.content });
  urls.forEach((url) => {
    const item = document.createElement('div'); item.className = 'album-item'; item.dataset.size = String((m.sizes && m.sizes[urls.indexOf(url)]) || m.size || 0);
    const isVid = /\.(mp4|webm|ogv|ogg)$/i.test(url);
    const isGif = /\.gif$/i.test(url);
    if (isVid) {
      const v = document.createElement('video'); v.loading = 'lazy'; v.playsInline = true; v.muted = true;
      attachVideoTransfer(item, v, url);
      v.onclick = () => { if (v.src) openViewer(url, 'video'); };
      item.appendChild(v);
    } else if (isGif) {
      const im = document.createElement('img'); im.loading = 'lazy'; im.alt = '';
      attachGifInline(item, im, url);
      im.onclick = () => { if (im.src) openViewer(im.src, 'image', url); };
      item.appendChild(im);
    } else {
      const im = document.createElement('img'); im.loading = 'lazy'; im.alt = '';
      attachImageTransfer(item, im, url);
      warmMedia(url);
      im.onclick = () => { if (im.src) openViewer(im.src, 'image', url); };
      item.appendChild(im);
    }
    d.appendChild(item);
  });
  if (m.content) { const c = document.createElement('div'); c.className = 'media-cap'; c.textContent = m.content; d.appendChild(c); }
  return d;
}
function fileEl(m) {
  const d = document.createElement('div'); d.className = 'file-row';
  d.innerHTML = '<span class="file-ic">' + ic('file') + '</span><div class="file-info"><div class="file-name">' + esc(m.name || 'فایل') + '</div><div class="file-size">' + (m.size ? fmtBytes(m.size) : '') + '</div></div>';
  const btn = document.createElement('button'); btn.className = 'file-dl'; btn.title = 'دانلود'; btn.setAttribute('aria-label', 'دانلود فایل'); btn.innerHTML = ic('download');
  d.appendChild(btn);
  const startSize = (m.size ? fmtBytes(m.size) : '');
  const sizeEl = d.querySelector('.file-size');
  const stop = () => { btn.innerHTML = ic('download'); btn.onclick = start; };
  function start() {
    const ring = dlRing(30);
    btn.innerHTML = ''; btn.appendChild(ring);
    sizeEl.classList.remove('err-txt');
    sizeEl.textContent = startSize;
    const src = m.src || m.url || '';
    const ok = (blb) => {
      dlSet(ring, 100);
      const url = URL.createObjectURL(blb);
      const a = document.createElement('a'); a.href = url; a.download = m.name || 'file';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 2000);
      setTimeout(stop, 900);
    };
    const fail = () => {
      dlErr(ring);
      sizeEl.classList.add('err-txt'); sizeEl.textContent = 'خطا — دوباره تلاش';
      btn.innerHTML = ic('refresh-cw');
      btn.onclick = () => { sizeEl.classList.remove('err-txt'); sizeEl.textContent = startSize; start(); };
    };
    // فایلی که قبلا دانلود شده در کشِ IndexedDB نگه داشته می‌شود (مثل عکس/ویدیو)؛
    // دفعه‌ی بعد بدون دانلود مجدد از همین کش داده می‌شود. ایدرز فایل یکتاست و عوض نمی‌شود.
    vxIdbGet(src).then((blb) => {
      if (blb) return ok(blb);
      fetchMediaStream(src, (p) => dlSet(ring, p), (blb) => {
        try { const bu = URL.createObjectURL(blb); memCacheSet(src, bu, blb); } catch (e) {}
        ok(blb);
      }, fail);
    });
  }
  btn.onclick = start;
  return d;
}
function voiceEl(m) {
  const d = document.createElement('div');
  d.className = 'voice-cap';
  const u = m.src || m.url;
  const dur = m.duration ? Math.round(m.duration) : 0;
  const n = 46;
  const waveArr = (Array.isArray(m.wave) && m.wave.length > 2) ? m.wave.slice(0, n) : null;
  const bars = [];
  for (let i = 0; i < n; i++) {
    let h;
    if (waveArr) {
      h = (typeof waveArr[i] === 'number' && isFinite(waveArr[i])) ? waveArr[i] : 0.3;
    } else {
      h = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + String(u || m.id || i).length));
      h *= 0.55 + 0.45 * Math.sin(Math.PI * (i / (n - 1)));
    }
    bars.push(Math.max(0.1, Math.min(1, h)));
  }
  const waveHtml = bars.map((h) => '<i style="height:' + Math.round(h * 100) + '%"></i>').join('');
  d.innerHTML = '<button class="voice-play" aria-label="پخش" title="پخش">' + ic('play') + '</button>'
    + '<div class="voice-main">'
    +   '<div class="voice-wave" dir="ltr">' + waveHtml + '</div>'
    +   '<div class="voice-foot"><span class="voice-time">' + (dur ? fmtDur(dur) : '0:00') + '</span>'
    +   '<button class="voice-speed" title="سرعت پخش" aria-label="سرعت پخش">1x</button></div>'
    + '</div>'
    + '<audio preload="metadata"></audio>';

  const btn = d.querySelector('.voice-play');
  const aud = d.querySelector('audio');
  const setVoiceBtn = (icon, label) => { btn.innerHTML = ic(icon); btn.setAttribute('aria-label', label); btn.title = label; };
  const speedBtn = d.querySelector('.voice-speed');
  const timeEl = d.querySelector('.voice-time');
  const waveEl = d.querySelector('.voice-wave');
  const barEls = Array.from(d.querySelectorAll('.voice-wave > i'));
  const speeds = [1, 1.5, 2];
  let speedIdx = 0;
  if (speedBtn) speedBtn.onclick = () => { speedIdx = (speedIdx + 1) % speeds.length; const s = speeds[speedIdx]; aud.playbackRate = s; speedBtn.textContent = s + 'x'; speedBtn.title = 'سرعت ' + s; };
  const totalDur = dur || 0;
  let audioLoaded = false;

  function fmtDur(s) { const m = Math.floor(s / 60); const sec = Math.floor(s % 60); return m + ':' + String(sec).padStart(2, '0'); }

  /* فقط وقتی واقعاً درخواست شبکه شروع شد تایمر خطا معنا دارد؛ پیش از آن
     عنصر صدا اصلاً src ندارد و تایمر زودهنگام همهٔ ویس‌ها را «خطا» می‌کرد. */
  let loadTimer = null;
  function clearLoadTimer() { if (loadTimer) { clearTimeout(loadTimer); loadTimer = null; } }
  function failLoad() {
    clearLoadTimer();
    audioLoaded = false;
    d.classList.remove('voice-loading');
    d.classList.add('voice-error');
    setVoiceBtn('refresh-cw', 'تلاش دوباره');
    if (window.luc) window.luc();
  }

  function loadAudio() {
    if (audioLoaded && !d.classList.contains('voice-error')) return;
    clearLoadTimer();
    audioLoaded = true;
    d.classList.remove('voice-error');
    setVoiceBtn('loader', 'در حال بارگذاری');
    d.classList.add('voice-loading');
    /* Use direct src for streaming + Range support (Safari/iOS needs this) */
    aud.src = u;
    aud.load();
    loadTimer = setTimeout(() => { if (d.classList.contains('voice-loading')) failLoad(); }, 15000);
  }

  const toggle = () => {
    if (aud.paused) {
      if (window._cva && window._cva !== aud) { window._cva.pause(); window._cva.currentTime = 0; }
      window._cva = aud;
      const retry = d.classList.contains('voice-error');
      loadAudio();
      aud.play().catch((err) => {
        /* مسدودشدن پخش خودکار خطای فایل نیست؛ فقط گلایف پخش بماند. */
        if (err && err.name === 'NotAllowedError') { d.classList.remove('voice-loading'); setVoiceBtn('play', 'پخش'); return; }
        if (retry || aud.error) failLoad();
      });
    } else {
      aud.pause();
    }
  };
  btn.onclick = (e) => { e.stopPropagation(); toggle(); };
  btn.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };

  speedBtn.onclick = (e) => {
    e.stopPropagation();
    speedIdx = (speedIdx + 1) % speeds.length;
    aud.playbackRate = speeds[speedIdx];
    speedBtn.textContent = speeds[speedIdx] + 'x';
  };
  function paint() {
    const rawDur = (typeof aud.duration === 'number' && isFinite(aud.duration)) ? aud.duration : 0;
    const t = totalDur || rawDur || 0;
    const cur = aud.currentTime || 0;
    const frac = t > 0 ? Math.min(1, Math.max(0, cur / t)) : 0;
    d.style.setProperty('--prog', (frac * 100) + '%');
    for (let i = 0; i < n; i++) {
      const pos = (i + 0.5) / n;
      barEls[i].classList.toggle('done', frac > pos);
    }
    timeEl.textContent = aud.paused ? fmtDur(t) : fmtDur(cur);
  }

  function seekFromEvent(e) {
    const rect = waveEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const rawDur = (typeof aud.duration === 'number' && isFinite(aud.duration)) ? aud.duration : 0;
    const t = totalDur || rawDur || 0;
    if (t > 0) { aud.currentTime = x * t; paint(); }
  }

  let seeking = false;
  waveEl.addEventListener('pointerdown', (e) => {
    if (d.classList.contains('voice-loading') || d.classList.contains('voice-error')) return;
    e.preventDefault(); e.stopPropagation();
    seeking = true;
    waveEl.setPointerCapture(e.pointerId);
    seekFromEvent(e);
  });
  waveEl.addEventListener('pointermove', (e) => { if (seeking) seekFromEvent(e); });
  waveEl.addEventListener('pointerup', () => { seeking = false; });
  waveEl.addEventListener('pointercancel', () => { seeking = false; });

  aud.onloadedmetadata = () => {
    clearLoadTimer();
    d.classList.remove('voice-loading');
    /* Metadata can arrive after play() started (a fresh send re-loads the same
       file), so the glyph must follow the media, not assume a paused state. */
    if (aud.paused) { setVoiceBtn('play', 'پخش'); d.classList.remove('voice-playing'); }
    else { setVoiceBtn('pause', 'توقف'); d.classList.add('voice-playing'); }
    const dur = (typeof aud.duration === 'number' && isFinite(aud.duration)) ? aud.duration : totalDur;
    if (!totalDur && dur) timeEl.textContent = fmtDur(dur);
    luc();
  };
  aud.onerror = () => {
    clearLoadTimer();
    failLoad();
  };
  aud.addEventListener('loadedmetadata', clearLoadTimer, { once: true });
  aud.addEventListener('error', clearLoadTimer, { once: true });
  aud.onplay = () => { d.classList.add('voice-playing'); d.classList.remove('voice-error'); setVoiceBtn('pause', 'توقف'); paint(); luc(); showNowPlaying(aud, (m&&m.name)||'ویس', totalDur); };
  function showNowPlaying(aud, name, duration) {
    const bars = [document.getElementById('now-playing'), document.getElementById('now-playing-main')];
    const t = name || 'ویس';
    bars.forEach(bar => { if (bar) { bar.classList.remove('hidden'); const sub=bar.querySelector('.np-sub'); if(sub) sub.textContent = t; const title=bar.querySelector('.np-title'); if(title) title.textContent='در حال پخش'; } });
    window._npAudio = aud;
    window._npName = t;
    window._npDur = duration || aud.duration || 0;
    window._npStart = Date.now();
    window._npUpdate = () => {
      const cur = (Date.now() - window._npStart) / 1000;
      const tt = window._npDur || aud.duration || 0;
      bars.forEach(bar => {
        if (!bar) return;
        const fill=bar.querySelector('#np-fill');
        const prog=bar.querySelector('.np-prog');
        if (fill) fill.style.width = (tt > 0 ? Math.round((aud.currentTime || cur) / tt * 100) : 0) + '%';
        const ttFmt = Math.floor(tt), curFmt = Math.floor(aud.currentTime || cur);
        const tf = (t, v) => { const mm = Math.floor(t); return String(Math.floor(mm/60)) + ':' + String(v%60 || 0).padStart(2,'0'); }
        const sub=bar.querySelector('.np-sub');
        if (sub) sub.textContent = t + ' • ' + tf(curFmt, curFmt) + ' / ' + tf(ttFmt, ttFmt);
      });
      if (!aud.paused) requestAnimationFrame(window._npUpdate);
    };
    window._npUpdate();
  }
  aud.onpause = () => { d.classList.remove('voice-playing'); setVoiceBtn('play', 'پخش'); luc(); paint(); hideNowPlaying(); };
  aud.onended = () => {
    d.classList.remove('voice-playing'); setVoiceBtn('play', 'پخش'); luc(); paint(); if (window._cva === aud) window._cva = null; hideNowPlaying();
    /* continuous play (2.3): if same-room voice message exists after this one, play it */
    const rid = m.roomId || state.room; const arr = (rid && state.rooms && state.rooms[rid] && state.rooms[rid].messages) ? state.rooms[rid].messages : [];
    const idx = arr.findIndex((x) => x && x.id === m.id);
    if (idx >= 0) {
      for (let i = idx + 1; i < arr.length; i++) {
        const n = arr[i];
        if (n && n.kind === 'voice' && (n.src || n.url)) {
          const nextEl = document.querySelector('#messages .msg[data-id="' + n.id + '"] .voice-play');
          if (nextEl) { setTimeout(() => nextEl.click(), 150); }
          break;
        }
      }
    }
  };
  function hideNowPlaying() {
    if (window._npAudio !== aud) return;
    const bars = [document.getElementById('now-playing'), document.getElementById('now-playing-main')];
    bars.forEach(bar => { if (bar) bar.classList.add('hidden'); });
    window._npAudio = null; window._npName = null; window._npDur = null; window._npStart = null; window._npUpdate = null;
  }
  aud.ontimeupdate = paint;
  return d;
}
if(!window._npBound){ window._npBound=true;
  document.addEventListener('click',(e)=>{
    const bar=e.target.closest('#np-toggle') || e.target.closest('#np-toggle-main');
    if(bar){
      const id=bar.id;
      if(window._npAudio){ if(window._npAudio.paused) window._npAudio.play(); else window._npAudio.pause(); }
      if(id==='np-toggle-main'){ const ic2=window._npAudio&&!window._npAudio.paused?'pause':'play'; bar.innerHTML=ic(ic2); luc(); }
      return;
    }
    const closeBtn=e.target.closest('#np-close') || e.target.closest('#np-close-main');
    if(closeBtn){ if(window._npAudio) window._npAudio.pause(); const bars=[document.getElementById('now-playing'), document.getElementById('now-playing-main')]; bars.forEach(b=>{ if(b) b.classList.add('hidden'); }); window._npAudio=null; }
  });
}
function pollEl(m) {
  const d = document.createElement('div'); d.className = 'poll'; const opts = m.poll.options;
  const votes = m.poll.votes || {};
  const total = Object.keys(votes).length;
  d.innerHTML = '<div class="poll-q">' + esc(m.poll.question) + '</div>';
  opts.forEach((o, idx) => {
    const myVote = votes[state.me.username];
    const voted = myVote === idx;
    const cnt = Object.values(votes).filter((v) => v === idx).length;
    const pct = total ? Math.round((cnt / total) * 100) : 0;
    const row = document.createElement('div'); row.className = 'poll-opt' + (voted ? ' voted' : '');
    row.innerHTML = '<div class="poll-fill" style="width:' + pct + '%"></div><span class="po-text">' + esc(o) + '</span><span class="po-pct">' + pct + '%</span>';
    row.onclick = () => votePoll(m.id, idx, m.roomId); d.appendChild(row);
  });
  d.innerHTML += '<div class="poll-foot">' + total + ' رأی</div>'; return d;
}
function checklistEl(m) {
  const d = document.createElement('div'); d.className = 'checklist'; const items = m.checklist.items;
  d.innerHTML = '<div class="cl-title">' + esc(m.checklist.title || 'چک‌لیست') + '</div>';
  items.forEach((it, idx) => { const row = document.createElement('div'); row.className = 'cl-item' + (it.done ? ' done' : ''); row.innerHTML = '<span class="cl-box">' + (it.done ? ic('check') : '') + '</span><span>' + esc(it.text) + '</span>'; row.onclick = () => toggleCheck(m.id, idx, !it.done, m.roomId); d.appendChild(row); });
  const done = items.filter((i) => i.done).length; d.innerHTML += '<div class="cl-foot">' + done + '/' + items.length + '</div>'; return d;
}
const _burstAt = new Map(); // msgId|emoji -> timestamp (جلوگیری از افکت تکراری)
function reactionBurst(msgId, emoji) {
  _burstAt.set(msgId + '|' + emoji, Date.now());
  const wrap = document.querySelector('.msg[data-id="' + msgId + '"]');
  if (!wrap) return;
  const b = document.createElement('span');
  b.className = 'reac-burst';
  b.textContent = emoji;
  b.style.setProperty('--dx', (Math.round(Math.random() * 44) - 22) + 'px');
  wrap.appendChild(b);
  setTimeout(() => b.remove(), 1100);
}
function reactionsEl(m) {
  const c = document.createElement('div'); c.className = 'reactions';
  if (!m) return c;
  const rs = (m.reactions && typeof m.reactions === 'object' && !Array.isArray(m.reactions)) ? m.reactions : {};
  Object.keys(rs).forEach((emoji) => {
    const users = Array.isArray(rs[emoji]) ? rs[emoji] : (rs[emoji] ? [rs[emoji]] : []);
    if (!users.length) return;
    const mine = users.includes((state.me || {}).username);
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'reac' + (mine ? ' me' : '');
    badge.dataset.em = emoji;
    badge.setAttribute('aria-label', (mine ? 'Remove your ' : 'Show who reacted with ') + (REACTION_LABELS[emoji] || emoji));
    badge.title = REACTION_LABELS[emoji] || emoji;
    badge.innerHTML = '<span class="reac-em">' + esc(emoji) + '</span><span class="reac-count">' + esc(String(users.length)) + '</span>';
    badge.onclick = (e) => { e.stopPropagation(); badge.classList.add('tap'); setTimeout(() => badge.classList.remove('tap'), 320); toggleReaction(m.id, emoji, m.roomId || state.room, m); };
    badge.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); showReactionsSheet(m, emoji); };
    let lp = null;
    badge.addEventListener('touchstart', () => { lp = setTimeout(() => { showReactionsSheet(m, emoji); }, 500); }, { passive: true });
    badge.addEventListener('touchend', () => clearTimeout(lp), { passive: true });
    badge.addEventListener('touchmove', () => clearTimeout(lp), { passive: true });
    c.appendChild(badge);
  });
  return c;
}

/* COMPOSER */
let _sending = false;
let _lastSendTime = 0;
let _lastSendContent = '';
let _globalSendLock = 0;
function sendMessage(opts) {
  const now = Date.now();
  if (now - _globalSendLock < 2000) return;
  _globalSendLock = now;
  const txt = $('composer-input').value.trim(); if (!txt) return;
  if (_sending || (now - _lastSendTime) < 1500 || _lastSendContent === txt) return;
  _sending = true;
  _lastSendTime = now;
  _lastSendContent = txt;
  setTimeout(() => { _lastSendContent = ''; }, 3000);
  const rt = state.replyTo; const m = { kind: 'text', content: txt };
  if (opts && opts.silent) m.silent = true;
  if (rt) m.replyTo = { id: rt.id, name: rt.from || '', snippet: previewText(rt) };
  doSend(m);
  flySentBubble(txt);
  const ta = $('composer-input');
  if (ta) {
    ta.classList.add('sent-out');
    setTimeout(() => { ta.value = ''; ta.classList.remove('sent-out'); syncComposerState(); }, 100);
  }
  setReply(null); syncComposerState();
  saveDraft(state.room, '');
  showUndoToast({ roomId: state.room, id: null, time: Date.now() });
  setTimeout(() => { _sending = false; }, 3000);
}
/* The sent text lifts from the composer toward the thread (220ms) while the
   composer text fades out (100ms), Telegram's send feedback. */
function flySentBubble(text) {
  const ta = $('composer-input'), box = $('messages');
  if (!ta || !box || !text) return;
  const r = ta.getBoundingClientRect(), t = box.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'sent-ghost';
  ghost.textContent = text;
  ghost.style.cssText = 'position:fixed;z-index:2500;pointer-events:none;box-sizing:border-box;'
    + 'left:' + (r.left + 8) + 'px;top:' + (r.top + 4) + 'px;width:' + Math.max(60, r.width - 16) + 'px;height:30px;'
    + 'border-radius:15px;background:#766AC8;color:#fff;font:13px/30px inherit;padding:0 10px;'
    + 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.9;'
    + 'transform:translateY(0) scale(1);transition:transform 220ms ease-out,opacity 220ms ease-out;';
  document.body.appendChild(ghost);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    ghost.style.transform = 'translateY(' + (t.bottom - r.top - 70) + 'px) scale(.92)';
    ghost.style.opacity = '.15';
  }));
  setTimeout(() => ghost.remove(), 240);
}
/* ---------- Silent / scheduled send (2.5) ---------- */
function schedKey() { return 'vx_sched_' + (state.me ? state.me.username : 'anon'); }
function schedList() { try { return JSON.parse(localStorage.getItem(schedKey()) || '[]') || []; } catch (e) { return []; } }
function schedSave(list) { try { localStorage.setItem(schedKey(), JSON.stringify(list)); } catch (e) {} }
function scheduleSendPrompt() {
  const txt = $('composer-input').value.trim();
  if (!txt) { toast('اول متن پیام را بنویس'); return; }
  const minsRaw = prompt('ارسال پس از چند دقیقه؟ (۱ تا ۱۰۰۸۰)', '۵');
  if (minsRaw === null) return;
  const mins = Math.max(1, Math.min(10080, parseInt(minsRaw, 10) || 5));
  const rt = state.replyTo;
  const item = { id: 's' + Date.now(), roomId: state.room, content: txt, silent: false, at: Date.now() + mins * 60000 };
  if (rt) item.replyTo = { id: rt.id, name: rt.from || '', snippet: previewText(rt) };
  const list = schedList(); list.push(item); schedSave(list);
  armScheduled(item);
  $('composer-input').value = ''; setReply(null); syncComposerState(); saveDraft(state.room, '');
  toast('ارسال برای ' + mins + ' دقیقه دیگر زمان‌بندی شد');
}
function armScheduled(item) {
  const delay = Math.max(0, item.at - Date.now());
  if (delay > 2147483647) return; // beyond setTimeout range; re-armed on next load
  setTimeout(() => {
    if (state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify(Object.assign({ type: 'message', roomId: item.roomId }, { kind: 'text', content: item.content, silent: !!item.silent, replyTo: item.replyTo })));
      toast('پیام زمان‌بندی‌شده ارسال شد');
    } else {
      toast('اتصال برقرار نبود؛ زمان‌بندی در صف ماند');
      return;
    }
    schedSave(schedList().filter((x) => x.id !== item.id));
  }, delay);
}
function restoreScheduled() {
  schedList().forEach((item) => { if (item.at > Date.now()) armScheduled(item); });
}
function openSendMenu() {
  const btn = $('composer-send');
  if (!btn) return;
  vxMenu(btn, [
    { id: 'silent', icon: 'volume-x', label: 'ارسال بی‌صدا', onSelect: () => sendMessage({ silent: true }) },
    { id: 'schedule', icon: 'clock', label: 'ارسال زمان‌بندی‌شده', onSelect: scheduleSendPrompt },
  ], 'گزینه‌های ارسال');
}

function showUndoToast(lastSent) {
  const toastEl = document.createElement('div');
  toastEl.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:rgba(30,30,30,.92);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:8px 14px;color:#fff;font-size:13px;z-index:var(--z-toast);display:flex;gap:10px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.3);';
  toastEl.innerHTML = '<span>پیام ارسال شد</span><button type="button" style="padding:3px 8px;border:none;border-radius:6px;background:var(--primary);color:#fff;font-size:11px;cursor:pointer;">لغو ارسال</button>';
  document.body.appendChild(toastEl);
  const btn = toastEl.querySelector('button');
  btn.onclick = async () => {
    try {
      const r = await fetch('/api/messages/undo', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (state.token || '') }, body: JSON.stringify({ roomId: lastSent.roomId }) });
      const d = await r.json().catch(() => ({}));
      toast(d.ok ? 'پیام لغو شد' : (d.error || 'لغو ممکن نشد'));
      if (d.ok && d.id) {
        state.deletedIds.add(d.id);
        const el = document.querySelector('#messages .msg[data-id="' + d.id + '"]'); if (el) el.remove();
        const rr = state.rooms[lastSent.roomId]; if (rr) rr.messages = rr.messages.filter((x) => x.id !== d.id);
        scheduleChatListRefresh(80);
      }
    } catch (e) { toast('لغو ممکن نشد'); }
    toastEl.remove();
  };
  setTimeout(() => { if (toastEl.parentNode) { toastEl.style.transition = 'opacity .3s'; toastEl.style.opacity = '0'; setTimeout(() => toastEl.remove(), 300); } }, 6000);
}
let _lastSendKey = '';
let _lastSendTime2 = 0;
async function doSend(m) {
  if (!m.clientId) m.clientId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // Duplicate/throttle guards apply to plain text only. Media/album/file sends are
  // distinct even with empty captions and when fired back-to-back (separate sends).
  const isText = (!m.kind || m.kind === 'text');
  if (isText) {
    const now = Date.now();
    if ((now - _lastSendTime2) < 800) return;
    _lastSendTime2 = now;
    const key = state.room + '|' + m.content;
    if (_lastSendKey === key) return;
    _lastSendKey = key;
    setTimeout(() => { if (_lastSendKey === key) _lastSendKey = ''; }, 3000);
  }
  const payload = Object.assign({ type: 'message', roomId: state.room }, m);
  if (!state.ws || state.ws.readyState !== 1) {
    enqueueOutbox(payload);
    toast('آفلاین — پیام در صف ارسال قرار گرفت');
    return;
  }
  try { 
    state.ws.send(JSON.stringify(payload)); 
  }
  catch (e) { 
    enqueueOutbox(payload); 
    toast('اتصال قطع شد — پیام در صف ماند'); 
  }
}
/* فاز ۵C — تغییرشکل ارسال↔میکروفون: دکمهٔ گرد بر اساس وجود متن حالت عوض می‌کند. */
function syncComposerState() {
  const box = $('composer'), inp = $('composer-input');
  if (!box || !inp) return;
  box.classList.toggle('has-text', !!inp.value.trim());
  if (!inp.value) inp.style.height = '';
}

/* ── channel bottom bar ────────────────────────────────────────────────────
   A channel the viewer cannot post in has no composer. Telegram replaces it
   with a glass bar: [search] [Mute/Unmute or Join] [menu], measured from
   docs/parity/ref/ref-bottom.png. Posting permission mirrors the server's
   canPost(): only the owner and admins may post in a channel. */
function roomGroupOf(rid) {
  if (!rid || rid.indexOf('group:') !== 0) return null;
  return (state.groups || []).find((g) => 'group:' + g.id === rid) || null;
}
function isChannelRoom(rid) {
  const g = roomGroupOf(rid);
  return !!g && (g.type || 'group') === 'channel';
}
function roomCanPost(rid) {
  const g = roomGroupOf(rid);
  if (!g || (g.type || 'group') !== 'channel') return true;
  if (g.myRole === 'owner' || g.myRole === 'admin') return true;
  return !!(g.owner && state.me && g.owner === state.me.username);
}
function roomMutedNow(rid) {
  if (window.VXInfoMute && window.VXInfoMute.mutedNow) return !!window.VXInfoMute.mutedNow(rid);
  const f = chatFlags(rid) || {};
  if (f.mutedUntil === 'forever') return true;
  if (typeof f.mutedUntil === 'number' && f.mutedUntil > Date.now()) return true;
  return !f.mutedUntil && f.muted === true;
}
function updateChannelBar() {
  const bar = $('channel-bar');
  const comp = $('composer');
  if (!bar || !comp) return;
  const rid = state.room;
  const show = !!rid && isChannelRoom(rid) && !roomCanPost(rid);
  bar.classList.toggle('hidden', !show);
  comp.classList.toggle('hidden', show);
  if (!show) return;
  const g = roomGroupOf(rid);
  const member = !!(g && (g.myRole || (g.owner && state.me && g.owner === state.me.username)));
  const main = $('chb-main'), label = $('chb-label');
  if (!main || !label) return;
  if (!member) {
    main.dataset.mode = 'join';
    label.textContent = 'عضویت';
    main.setAttribute('aria-label', 'عضویت در کانال');
  } else if (roomMutedNow(rid)) {
    main.dataset.mode = 'unmute';
    label.textContent = 'صدا دار';
    main.setAttribute('aria-label', 'روشن کردن اعلان‌ها');
  } else {
    main.dataset.mode = 'mute';
    label.textContent = 'بی‌صدا';
    main.setAttribute('aria-label', 'بی‌صدا کردن کانال');
  }
}
(function initChannelBar() {
  const bar = $('channel-bar');
  if (!bar) return;
  $('chb-search').addEventListener('click', () => {
    const convSearch = $('conv-search');
    if (convSearch) convSearch.click();
  });
  $('chb-more').addEventListener('click', () => { if (state.room) openRoomInfo(state.room); });
  $('chb-main').addEventListener('click', async () => {
    const rid = state.room;
    const main = $('chb-main');
    if (!rid || !main) return;
    const mode = main.dataset.mode;
    if (mode === 'join') {
      const g = roomGroupOf(rid);
      if (!g) return;
      try {
        const d = await api('/api/groups/' + encodeURIComponent(g.id) + '/join', { method: 'POST' }).then((r) => r.json());
        if (d && d.ok === false) toast(d.error || 'عضویت انجام نشد');
        else { toast('عضو شدید'); updateChannelBar(); }
      } catch (e) { toast('خطا در عضویت'); }
      return;
    }
    if (mode === 'unmute') {
      try {
        if (window.VXInfoMute) await window.VXInfoMute.apply(rid, null, null);
        else setFlag(rid, 'muted', false);
      } catch (e) { toast('خطا در ذخیره تنظیم اعلان'); }
      buildChatList();
      updateChannelBar();
      return;
    }
    if (window.VXInfoMute && window.VXInfoMute.open) {
      window.VXInfoMute.open(rid, { refresh: () => { buildChatList(); updateChannelBar(); } });
    } else {
      setFlag(rid, 'muted', true);
      updateChannelBar();
    }
  });
})();
/* long-press / right-click the send button for silent & scheduled send (2.5) */
(function bindSendMenu() {
  const btn = $('composer-send');
  if (!btn) return;
  let lp = null, moved = false, fired = false;
  let lastClick = 0;
  btn.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    moved = false; fired = false;
    lp = setTimeout(() => { fired = true; openSendMenu(); }, 550);
  });
  btn.addEventListener('pointermove', () => { moved = true; if (lp) { clearTimeout(lp); lp = null; } });
  const clear = () => { if (lp) { clearTimeout(lp); lp = null; } };
  btn.addEventListener('pointerup', clear);
  btn.addEventListener('pointercancel', clear);
  btn.addEventListener('click', (e) => { 
    const now = Date.now();
    if (now - lastClick < 1000) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; }
    lastClick = now;
    if (fired) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); fired = false; return; } 
    e.preventDefault(); e.stopPropagation();
    e.stopImmediatePropagation();
    sendMessage(); 
  }, { capture: true, passive: false });
  btn.addEventListener('mousedown', (e) => { if (e.button === 2) return; e.preventDefault(); }, { capture: true });
  btn.addEventListener('contextmenu', (e) => { e.preventDefault(); openSendMenu(); });
})();
$('composer-input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { setReply(null); return; }
  if (e.key !== 'Enter') return;
  /* Enter creates new line and grows textarea; Shift+Enter also creates new line */
  if (e.shiftKey) {
    return; // allow default newline
  }
  // For normal Enter, allow newline (don't send) - user wants Enter to go to new line
  return;
});
let lastTypingSentAt = 0;
function sendTyping(on) {
  /* Phase T-B: honour the stored preference — never broadcast my typing if off. */
  if (on && VXSettings.get('chat.showTyping') === false) return;
  if (state.ws && state.ws.readyState === 1 && state.room) state.ws.send(JSON.stringify({ type: 'typing', roomId: state.room, on }));
}
$('composer-input').addEventListener('input', () => {
  const now = Date.now();
  if (now - lastTypingSentAt > 2000) { lastTypingSentAt = now; sendTyping(true); }
  syncComposerState();
  scheduleDraftSave();
  handleMentionAutocomplete();
  // Auto-resize textarea
  const ta = $('composer-input');
  if (ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 132) + 'px';
  }
});
$('composer-input').addEventListener('blur', () => sendTyping(false));

/* Phase 3 — rich composer basics (2.6): keyboard shortcuts + toolbar */
$('composer-input').addEventListener('keydown', (e) => {
  const ta = $('composer-input');
  if (!ta) return;
  // Keyboard shortcuts (desktop only — metaKey = Cmd on Mac, Ctrl elsewhere)
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'b' || e.key === 'B') { e.preventDefault(); wrapSelection('**', '**'); return; }
    if (e.key === 'i' || e.key === 'I') { e.preventDefault(); wrapSelection('*', '*'); return; }
    if (e.key === 'k' || e.key === 'K') { e.preventDefault(); wrapSelection('`', '`'); return; }
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); wrapSelection('~~', '~~'); return; }
  }
});
function wrapSelection(pre, post) {
  const ta = $('composer-input'); if (!ta) return;
  const start = ta.selectionStart, end = ta.selectionEnd;
  const val = ta.value;
  const selected = val.slice(start, end);
  const before = val.slice(0, start);
  const after = val.slice(end);
  ta.value = before + pre + selected + post + after;
  const newCursor = selected ? start + pre.length + selected.length + post.length : start + pre.length;
  ta.setSelectionRange(start + pre.length, start + pre.length + selected.length);
  ta.focus();
}
/* Selection-based formatting toolbar for composer text */
(function initComposerSelToolbar() {
  const ta = document.querySelector('#composer-input');
  if (!ta) return;
  let floatBar = null;
  function createFloatBar() {
    const bar = document.createElement('div');
    bar.className = 'float-sel-bar';
    bar.innerHTML = '<button type="button" title="پررنگ" data-cmd="b">B</button><button type="button" title="کج" data-cmd="i">I</button><button type="button" title="خط‌خورده" data-cmd="s">S</button><button type="button" title="کد" data-cmd="k">`</button>';
    bar.style.cssText = 'position:absolute;z-index:var(--z-sticky);background:rgba(30,30,30,.92);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:4px 6px;display:none;gap:4px;box-shadow:0 8px 24px rgba(0,0,0,.35);';
    document.body.appendChild(bar);
    bar.querySelectorAll('button').forEach(btn => {
      btn.style.cssText = 'font-size:12px;padding:4px 8px;border:none;background:transparent;color:var(--on-surface);cursor:pointer;border-radius:6px;';
      btn.onmouseover = () => { btn.style.background = 'rgba(255,255,255,.08)'; };
      btn.onmouseout = () => { btn.style.background = 'transparent'; };
      btn.onclick = () => {
        const cmd = btn.dataset.cmd;
        const pre = cmd === 'b' ? '**' : cmd === 'i' ? '*' : cmd === 's' ? '~~' : '`';
        const post = pre;
        wrapSelection(pre, post);
        ta.focus();
        updateFloatBar();
      };
    });
    return bar;
  }
  function updateFloatBar() {
    const sel = ta.selectionStart !== ta.selectionEnd;
    if (!sel) {
      if (floatBar) floatBar.style.display = 'none';
      return;
    }
    if (!floatBar) floatBar = createFloatBar();
    floatBar.style.display = 'flex';
    try {
      const rect = ta.getBoundingClientRect();
      const mirror = document.createElement('div');
      mirror.style.cssText = 'position:absolute;top:-9999px;left:0;visibility:hidden;white-space:pre-wrap;word-break:break-word;font:' + getComputedStyle(ta).font + ';line-height:' + getComputedStyle(ta).lineHeight + ';padding:' + getComputedStyle(ta).padding + ';width:' + rect.width + 'px;';
      const start = ta.selectionStart;
      mirror.textContent = ta.value.substring(0, start);
      document.body.appendChild(mirror);
      const mrect = mirror.getBoundingClientRect();
      document.body.removeChild(mirror);
      floatBar.style.left = Math.max(10, rect.left + mrect.width - 30) + 'px';
      floatBar.style.top = Math.max(10, rect.top - 42) + 'px';
    } catch(e) {
      const rect = ta.getBoundingClientRect();
      floatBar.style.left = Math.max(10, rect.left) + 'px';
      floatBar.style.top = Math.max(10, rect.top - 42) + 'px';
    }
  }
  ta.addEventListener('select', updateFloatBar);
  ta.addEventListener('mouseup', updateFloatBar);
  ta.addEventListener('keyup', updateFloatBar);
  ta.addEventListener('blur', () => { setTimeout(() => { if (floatBar) floatBar.style.display = 'none'; }, 200); });
})();

/* ── AI writing helper (2.6) ─────────────────────────────────────────── */
function openAiWriteHelper() {
  const ta = $('composer-input');
  const draft = ta ? ta.value.trim() : '';
  if (!draft) { toast('اول متن پیام را بنویس'); return; }
  const ov = document.createElement('div');
  ov.className = 'modal-ov';
  ov.innerHTML = '<div class="modal"><h3 class="modal-title">' + ic('sparkles') + ' دستیار نوشتن</h3>'
    + '<p class="hint" style="margin:0 0 10px">متن فعلی با رضایت شما به سرویس هوش مصنوعی ارسال می‌شود.</p>'
    + '<div class="ai-write-actions" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">'
    + '<button class="btn sm" data-style="formal">رسمی</button>'
    + '<button class="btn sm" data-style="friendly">دوستانه</button>'
    + '<button class="btn sm" data-style="short">کوتاه‌تر</button>'
    + '<button class="btn sm" data-style="fix">اصلاح املا و نگارش</button>'
    + '</div>'
    + '<div class="ai-write-preview hidden" id="ai-write-preview"></div>'
    + '<div class="modal-actions"><button class="btn ghost" data-close>انصراف</button><button class="btn primary" id="ai-write-apply" disabled>جایگزینی متن</button></div></div>';
  document.body.appendChild(ov);
  applyIcons(ov);
  const preview = ov.querySelector('#ai-write-preview');
  const applyBtn = ov.querySelector('#ai-write-apply');
  let proposed = '';
  const close = () => ov.remove();
  ov.querySelector('[data-close]').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  const prompts = {
    formal: 'این متن را رسمی و محترمانه بازنویسی کن و فقط متن نهایی را بده:\n',
    friendly: 'این متن را دوستانه و صمیمی بازنویسی کن و فقط متن نهایی را بده:\n',
    short: 'این متن را کوتاه‌تر و موجزتر بازنویسی کن و فقط متن نهایی را بده:\n',
    fix: 'این متن را فقط از نظر املا و نگارش اصلاح کن و فقط متن نهایی را بده:\n',
  };
  ov.querySelectorAll('[data-style]').forEach((b) => {
    b.onclick = async () => {
      preview.classList.remove('hidden');
      preview.innerHTML = '<div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line short"></div>';
      applyBtn.disabled = true;
      const { ok, data } = await aiPost('/api/ai/action', { action: 'rewrite', content: prompts[b.dataset.style] + draft });
      if (data && data.cancelled) { preview.classList.add('hidden'); return; }
      const out = (data && (data.result || data.message)) || '';
      if (!ok || !data.ok) { preview.innerHTML = '<div class="ai-error">' + esc(out || 'دستیار در دسترس نیست') + '</div>'; return; }
      proposed = String(out).trim();
      preview.innerHTML = '<div class="ai-diff"><div class="ai-diff-row"><b>متن فعلی</b><p>' + esc(draft) + '</p></div>'
        + '<div class="ai-diff-row new"><b>پیشنهاد</b><p>' + esc(proposed) + '</p></div>'
        + '<small class="hint">تولیدشده با هوش مصنوعی — ممکن است نادرست باشد.</small></div>';
      applyBtn.disabled = !proposed;
    };
  });
  applyBtn.onclick = () => {
    if (!proposed || !ta) return close();
    ta.value = proposed;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    close(); toast('متن جایگزین شد');
  };
}

/* ── Translate before send (2.2) ─────────────────────────────────────── */
function openComposerTranslate() {
  const ta = $('composer-input');
  const draft = ta ? ta.value.trim() : '';
  if (!draft) { toast('اول متن پیام را بنویس'); return; }
  const ov = document.createElement('div');
  ov.className = 'modal-ov';
  ov.innerHTML = '<div class="modal"><h3 class="modal-title">' + ic('languages') + ' ترجمه قبل از ارسال</h3>'
    + '<p class="hint" style="margin:0 0 10px">متن با رضایت شما به سرویس هوش مصنوعی ارسال می‌شود.</p>'
    + '<label class="hint" for="ct-lang">زبان مقصد</label>'
    + '<select id="ct-lang" class="inp" style="margin-bottom:12px">'
    + '<option value="انگلیسی">انگلیسی</option><option value="عربی">عربی</option>'
    + '<option value="ترکی">ترکی</option><option value="فارسی">فارسی</option>'
    + '<option value="روسی">روسی</option><option value="آلمانی">آلمانی</option></select>'
    + '<div class="ai-write-preview hidden" id="ct-preview"></div>'
    + '<div class="modal-actions"><button class="btn ghost" data-close>انصراف</button><button class="btn" id="ct-send-both" disabled>ارسال هر دو</button><button class="btn primary" id="ct-apply" disabled>جایگزینی</button></div></div>';
  document.body.appendChild(ov);
  applyIcons(ov);
  const preview = ov.querySelector('#ct-preview');
  const applyBtn = ov.querySelector('#ct-apply');
  const bothBtn = ov.querySelector('#ct-send-both');
  const langSel = ov.querySelector('#ct-lang');
  let translated = '';
  const close = () => ov.remove();
  ov.querySelector('[data-close]').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  const run = async () => {
    preview.classList.remove('hidden');
    preview.innerHTML = '<div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line short"></div>';
    applyBtn.disabled = bothBtn.disabled = true;
    const lang = langSel.value;
    const { ok, data } = await aiPost('/api/ai/action', { action: 'translate', content: 'این متن را به ' + lang + ' ترجمه کن و فقط ترجمه را بده:\n' + draft });
    if (data && data.cancelled) { preview.classList.add('hidden'); return; }
    const out = (data && (data.result || data.message)) || '';
    if (!ok || !data.ok) { preview.innerHTML = '<div class="ai-error">' + esc(out || 'ترجمه در دسترس نیست') + '</div>'; return; }
    translated = String(out).trim();
    preview.innerHTML = '<div class="ai-diff"><div class="ai-diff-row"><b>متن اصلی</b><p>' + esc(draft) + '</p></div>'
      + '<div class="ai-diff-row new"><b>ترجمه (' + esc(lang) + ')</b><p>' + esc(translated) + '</p></div>'
      + '<small class="hint">تولیدشده با هوش مصنوعی — ممکن است نادرست باشد.</small></div>';
    applyBtn.disabled = bothBtn.disabled = !translated;
  };
  langSel.onchange = run;
  run();
  applyBtn.onclick = () => {
    if (!translated || !ta) return close();
    ta.value = translated;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    close(); toast('متن ترجمه شد');
  };
  bothBtn.onclick = () => {
    if (!translated || !ta) return close();
    ta.value = draft + '\n\n' + translated;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    close(); toast('متن و ترجمه آماده ارسال شد');
  };
}

/* Markdown preview removed - formatting shown via selection toolbar */

/* ── Edit history (2.5) — viewable by everyone in the chat ───────────── */
async function showEditHistory(m) {
  const roomId = m.roomId || state.room;
  const ov = document.createElement('div');
  ov.className = 'modal-ov';
  ov.innerHTML = '<div class="modal"><h3 class="modal-title">' + ic('history') + ' تاریخچه ویرایش</h3>'
    + '<div class="eh-list" id="eh-list"><div class="skeleton ai-sk-line"></div><div class="skeleton ai-sk-line short"></div></div>'
    + '<div class="modal-actions"><button class="btn ghost" data-close>بستن</button></div></div>';
  document.body.appendChild(ov);
  applyIcons(ov);
  const close = () => ov.remove();
  ov.querySelector('[data-close]').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  const list = ov.querySelector('#eh-list');
  let versions = Array.isArray(m.edits) ? m.edits.slice() : [];
  versions.push({ content: m.content || '', at: m.editedAt || m.time || 0, current: true });
  if (versions.length <= 1) {
    try {
      const r = await api('/api/messages/edits?roomId=' + encodeURIComponent(roomId) + '&id=' + encodeURIComponent(m.id));
      const d = await r.json().catch(() => ({}));
      if (Array.isArray(d.versions) && d.versions.length) versions = d.versions;
    } catch (e) {}
  }
  if (!versions.length) { list.innerHTML = '<div class="placeholder">نسخه‌ای ثبت نشده است.</div>'; return; }
  list.innerHTML = versions.map((v, i) => {
    const when = v.at ? new Date(v.at).toLocaleString('fa-IR') : '';
    return '<div class="eh-row' + (v.current ? ' current' : '') + '">'
      + '<div class="eh-meta">' + (v.current ? '<b>نسخه فعلی</b>' : 'نسخه ' + (i + 1)) + (when ? ' · ' + esc(when) : '') + '</div>'
      + '<div class="eh-text">' + esc(v.content || '') + '</div></div>';
  }).join('');
}

/* MENTION AUTOCOMPLETE */
let mentionState = { active: false, query: '', startPos: 0, selectedIdx: -1, users: [] };
async function handleMentionAutocomplete() {
  const inp = $('composer-input');
  const pop = $('mention-pop');
  const text = inp.value;
  const pos = inp.selectionStart;
  // find last @ before cursor
  const before = text.slice(0, pos);
  const atIdx = before.lastIndexOf('@');
  if (atIdx === -1 || atIdx < before.lastIndexOf('\n')) { hideMentionPop(); return; }
  const afterAt = before.slice(atIdx + 1);
  if (/\s/.test(afterAt)) { hideMentionPop(); return; }
  const query = afterAt.toLowerCase();
  mentionState.active = true;
  mentionState.query = query;
  mentionState.startPos = atIdx;
  mentionState.selectedIdx = -1;
  // fetch users if query changed significantly
  if (!mentionState.users.length || query.length === 1) {
    try {
      const r = await api('/api/users/search?q=' + encodeURIComponent(query));
      const d = await r.json();
      mentionState.users = d.users || [];
    } catch (e) { mentionState.users = []; }
  }
  // filter locally
  const filtered = mentionState.users.filter(u => u.username.toLowerCase().includes(query) || (u.displayName || '').toLowerCase().includes(query));
  if (!filtered.length) { hideMentionPop(); return; }
  renderMentionPop(filtered);
  // position pop near cursor
  const coords = getCursorCoordinates(inp, atIdx);
  pop.style.left = coords.left + 'px';
  pop.style.top = coords.top + 'px';
  pop.classList.remove('hidden');
}
function renderMentionPop(users) {
  const pop = $('mention-pop');
  pop.innerHTML = users.slice(0, 10).map((u, i) => `
    <div class="mention-item" data-idx="${i}" data-user="${esc(u.username)}">
      ${avatarEl(u, 'xs').outerHTML}
      <div class="mention-name">${esc(u.displayName || u.username)}</div>
      <div class="mention-sub">@${esc(u.username)}</div>
    </div>
  `).join('');
  pop.querySelectorAll('.mention-item').forEach(el => {
    el.onclick = () => insertMention(el.dataset.user);
    el.onmouseenter = () => { pop.querySelectorAll('.mention-item').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); mentionState.selectedIdx = parseInt(el.dataset.idx); };
  });
}
function hideMentionPop() {
  mentionState.active = false;
  mentionState.query = '';
  mentionState.startPos = 0;
  mentionState.selectedIdx = -1;
  $('mention-pop').classList.add('hidden');
}
function insertMention(username) {
  const inp = $('composer-input');
  const text = inp.value;
  const before = text.slice(0, mentionState.startPos);
  const after = text.slice(inp.selectionStart);
  inp.value = before + '@' + username + ' ' + after;
  inp.focus();
  inp.setSelectionRange(before.length + username.length + 2, before.length + username.length + 2);
  hideMentionPop();
  inp.dispatchEvent(new Event('input'));
}
function getCursorCoordinates(textarea, offset) {
  // create a mirror div to measure cursor position
  const mirror = document.createElement('div');
  const style = getComputedStyle(textarea);
  Object.assign(mirror.style, {
    position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap',
    font: style.font, fontSize: style.fontSize, lineHeight: style.lineHeight,
    padding: style.padding, border: style.border, boxSizing: style.boxSizing,
    width: textarea.clientWidth + 'px', letterSpacing: style.letterSpacing
  });
  mirror.textContent = textarea.value.slice(0, offset);
  document.body.appendChild(mirror);
  const rect = mirror.getBoundingClientRect();
  const taRect = textarea.getBoundingClientRect();
  mirror.remove();
  return { left: rect.left - taRect.left + textarea.scrollLeft, top: rect.top - taRect.top + textarea.scrollTop + parseInt(style.lineHeight) };
}
// keydown handler for mention pop
document.addEventListener('keydown', (e) => {
  const pop = $('mention-pop');
  if (pop.classList.contains('hidden')) return;
  const items = pop.querySelectorAll('.mention-item');
  if (!items.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); mentionState.selectedIdx = Math.min(mentionState.selectedIdx + 1, items.length - 1); updateMentionSelection(items); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); mentionState.selectedIdx = Math.max(mentionState.selectedIdx - 1, 0); updateMentionSelection(items); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (mentionState.selectedIdx >= 0) insertMention(items[mentionState.selectedIdx].dataset.user); }
  else if (e.key === 'Escape') { hideMentionPop(); }
});
function updateMentionSelection(items) {
  items.forEach((el, i) => el.classList.toggle('sel', i === mentionState.selectedIdx));
  if (items[mentionState.selectedIdx]) items[mentionState.selectedIdx].scrollIntoView({ block: 'nearest' });
}
function prepImage(f, done) {
  const t = String(f && f.type || '');
  if (!/^image\/(jpe?g|png|webp)$/i.test(t)) return done(f);
  /* Data-saver mode (P1): smaller dimensions + aggressive quality for weak links */
  let saver = false;
  try { saver = typeof VXSettings !== 'undefined' && VXSettings.get('data.saver') === true; } catch (e) {}
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const MAX = saver ? 1280 : 1920;
      const TARGET = saver ? 300 * 1024 : 900 * 1024;
      if (f.size <= TARGET && w <= MAX && h <= MAX) return done(f);
      const s = Math.min(1, MAX / Math.max(w, h));
      const cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      const wantPng = !saver && t === 'image/png' && f.size <= 2 * 1024 * 1024;
      const encode = (q, cb) => cv.toBlob((b) => cb(b || f), wantPng ? 'image/png' : 'image/jpeg', q);
      if (!saver) { encode(0.85, done); return; }
      encode(0.72, (b1) => {
        if (!b1 || b1.size <= TARGET) return done(b1 || f);
        encode(0.6, (b2) => done((b2 && b2.size < b1.size) ? b2 : b1));
      });
    };
    img.onerror = () => done(f);
    img.src = fr.result;
  };
  fr.onerror = () => done(f);
  fr.readAsDataURL(f);
}
function uploadFileFromBlob(blob, name) { sendFileMessage(blob, name || 'paste.png'); }
document.addEventListener('paste', (e) => {
  if (!state.room) return;
  const items = (e.clipboardData || e.originalEvent && e.originalEvent.clipboardData || {}).items;
  if (!items) return;
  for (const it of items) {
    if (it.kind === 'file') {
      e.preventDefault();
      const f = it.getAsFile();
      if (f) sendFileMessage(f, f.name || 'paste.png');
      return;
    }
  }
});
const convEl = $('conversation');
if (convEl) {
  convEl.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); convEl.classList.add('drag-over'); });
  convEl.addEventListener('dragleave', (e) => { e.preventDefault(); convEl.classList.remove('drag-over'); });
  convEl.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); convEl.classList.remove('drag-over'); if (!state.room) return; const files = e.dataTransfer.files; if (files.length) { for (const f of files) sendFileMessage(f, f.name || 'file'); } });
}

/* ====== MEDIA TRANSFER — حلقه‌ی پیشرفت آپلود/دانلود داخل خود چت (مثل تلگرام) ====== */
const __memCache = new Map();          // url -> blob URL (برای عدم دانلود دوباره در همان نشست)
function memCacheSet(k, v, blob) {
  if (__memCache.size >= (LOW_END ? 20 : 80)) { const first = __memCache.keys().next().value; try { URL.revokeObjectURL(first); } catch (e) {} __memCache.delete(first); }
  __memCache.set(k, v);
  try { vxIdbPut(k, blob || v); } catch (e) {}
}
// IndexedDB persistent cache for media blobs (survives browser restart)
const VX_IDB='vx-media', VX_STORE='blobs';
function vxIdb(){ return new Promise((res,rej)=>{ const r=indexedDB.open(VX_IDB,1); r.onupgradeneeded=()=>{ try{ r.result.createObjectStore(VX_STORE);}catch(e){} }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function vxIdbPut(url, blobOrUrl){
  try{
    const blob = (blobOrUrl && blobOrUrl instanceof Blob) ? blobOrUrl : await (await fetch(blobOrUrl)).blob();
    const db = await vxIdb(); const tx=db.transaction(VX_STORE,'readwrite'); tx.objectStore(VX_STORE).put(blob, url);
    await new Promise((res) => { tx.oncomplete = res; tx.onerror = res; tx.onabort = res; });
  }catch(e){}
}
async function vxIdbGet(url){
  try{ const db=await vxIdb(); return await new Promise((res,rej)=>{ const tx=db.transaction(VX_STORE,'readonly'); const rq=tx.objectStore(VX_STORE).get(url); rq.onsuccess=()=>res(rq.result||null); rq.onerror=()=>res(null); }); }catch(e){ return null; }
}
// دانلود و ذخیره‌ی مستقیم از آپلود (برای پیش‌بارگذاری عکس‌ها در پس‌زمینه)
async function vxIdbPutFromUrl(url){
  try{
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return;
    const blob = await res.blob();
    const db = await vxIdb(); const tx = db.transaction(VX_STORE, 'readwrite'); tx.objectStore(VX_STORE).put(blob, url);
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
  }catch(e){}
}

/* ====== My GIFs & Video Editor IndexedDB ====== */
const MY_GIFS_IDB = 'vx-my-gifs', MY_GIFS_STORE = 'gifs';
const VIDEO_EDITOR_IDB = 'vx-video-editor', VE_STORE = 'projects';

function myGifsIdb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(MY_GIFS_IDB, 1);
    r.onupgradeneeded = () => {
      try { r.result.createObjectStore(MY_GIFS_STORE, { keyPath: 'id' }); } catch (e) {}
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function myGifsPut(gif) {
  try {
    const db = await myGifsIdb();
    const tx = db.transaction(MY_GIFS_STORE, 'readwrite');
    tx.objectStore(MY_GIFS_STORE).put(gif);
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
    return true;
  } catch (e) { return false; }
}

async function myGifsGetAll() {
  try {
    const db = await myGifsIdb();
    return await new Promise((res, rej) => {
      const tx = db.transaction(MY_GIFS_STORE, 'readonly');
      const rq = tx.objectStore(MY_GIFS_STORE).getAll();
      rq.onsuccess = () => res(rq.result || []);
      rq.onerror = () => res([]);
    });
  } catch (e) { return []; }
}

async function myGifsDelete(id) {
  try {
    const db = await myGifsIdb();
    const tx = db.transaction(MY_GIFS_STORE, 'readwrite');
    tx.objectStore(MY_GIFS_STORE).delete(id);
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
    return true;
  } catch (e) { return false; }
}

function videoEditorIdb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(VIDEO_EDITOR_IDB, 1);
    r.onupgradeneeded = () => {
      try { r.result.createObjectStore(VE_STORE, { keyPath: 'id' }); } catch (e) {}
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function vePut(project) {
  try {
    const db = await videoEditorIdb();
    const tx = db.transaction(VE_STORE, 'readwrite');
    tx.objectStore(VE_STORE).put(project);
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
    return true;
  } catch (e) { return false; }
}

async function veGet(id) {
  try {
    const db = await videoEditorIdb();
    return await new Promise((res, rej) => {
      const tx = db.transaction(VE_STORE, 'readonly');
      const rq = tx.objectStore(VE_STORE).get(id);
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => res(null);
    });
  } catch (e) { return null; }
}

async function veGetAll() {
  try {
    const db = await videoEditorIdb();
    return await new Promise((res, rej) => {
      const tx = db.transaction(VE_STORE, 'readonly');
      const rq = tx.objectStore(VE_STORE).getAll();
      rq.onsuccess = () => res(rq.result || []);
      rq.onerror = () => res([]);
    });
  } catch (e) { return []; }
}

async function veDelete(id) {
  try {
    const db = await videoEditorIdb();
    const tx = db.transaction(VE_STORE, 'readwrite');
    tx.objectStore(VE_STORE).delete(id);
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
    return true;
  } catch (e) { return false; }
}

/* ====== کش دائمی پیام‌ها/روم‌ها (IndexedDB) — بدون مصرف مجدد اینترنت در نشست‌های بعدی ====== */
const HISTORY_CAP = 200;
const ROOMS_IDB = 'vx-rooms', ROOMS_STORE = 'rooms';
function roomsIdb(){ return new Promise((res,rej)=>{ const r=indexedDB.open(ROOMS_IDB,1); r.onupgradeneeded=()=>{ try{ r.result.createObjectStore(ROOMS_STORE);}catch(e){} }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
let _roomsPersistTimer = null, _roomsLastWrite = 0;
function scheduleRoomsPersist(delay){
  if (!state.me || !state.me.username) return;
  clearTimeout(_roomsPersistTimer);
  _roomsPersistTimer = setTimeout(persistRooms, delay || 400);
}
async function persistRooms(){
  clearTimeout(_roomsPersistTimer);
  if (!state.me || !state.me.username) return;
  const now = Date.now();
  if (now - _roomsLastWrite < 250) { scheduleRoomsPersist(500); return; }
  _roomsLastWrite = now;
  try{
    const db = await roomsIdb(); const tx = db.transaction(ROOMS_STORE, 'readwrite'); const st = tx.objectStore(ROOMS_STORE);
    const owner = state.me.username;
    let wrote = false;
    for (const rid of Object.keys(state.rooms)) {
      const r = state.rooms[rid]; if (!r || !r.messages || !r.messages.length) continue;
      st.put({ owner, rid, messages: r.messages.slice(-HISTORY_CAP), last: r.last, unread: r.unread, previewOnly: r.previewOnly, lastSync: r.lastSync }, owner + '\u0000' + rid);
      wrote = true;
    }
    if (wrote) await new Promise((res) => { tx.oncomplete = res; tx.onerror = res; tx.onabort = res; });
  }catch(e){}
}
async function hydrateRooms(){
  try{
    const db = await roomsIdb(); const out = {};
    if (!state.me) return;
    const all = await new Promise((res,rej)=>{ const tx=db.transaction(ROOMS_STORE,'readonly'); const rq=tx.objectStore(ROOMS_STORE).getAll(); rq.onsuccess=()=>res(rq.result||[]); rq.onerror=()=>res([]); });
    if (!state.me) return;
    const owner = state.me.username;
    for (const rec of all) {
      if (!rec || rec.owner !== owner || !rec.rid || !rec.messages) continue;
      /* Keep the persisted previewOnly flag: a room cached as a single WS
         preview must still request full history when opened, otherwise the
         incremental `after` request asks only for messages newer than the
         preview and the thread stays stuck at one message. */
      out[rec.rid] = { messages: rec.messages.slice(-HISTORY_CAP), last: rec.last || null, unread: rec.unread || 0, previewOnly: !!rec.previewOnly, lastSync: rec.lastSync || 0 };
    }
    // روم‌هایی که پیش از این داخل حافظه «کامل» هستند (غیر پیش‌نمایش) تازه‌ترین‌اند و اولویت دارند؛
    // پیش‌نمایش تکیِ WS هرگز جای کش کامل را نمی‌گیرد.
    /* The WS `ready` payload can land before this async read finishes. Wiping
       `state.rooms` then throws away every preview and the chat list loses its
       timestamps and last-message line until each room is opened. Merge
       instead: a full cached room wins, a preview survives when nothing is
       cached, and two previews keep the newer one. */
    const inMem = state.rooms || {};
    for (const rid in inMem) {
      const r = inMem[rid];
      if (!r || !r.messages || !r.messages.length) continue;
      const cur = out[rid];
      if (!cur || !r.previewOnly) { out[rid] = r; continue; }
      if ((r.lastSync || 0) > (cur.lastSync || 0)) out[rid] = r;
    }
    state.rooms = out;
  }catch(e){}
}
async function clearRoomsCache(){
  try{ const db = await roomsIdb(); const tx = db.transaction(ROOMS_STORE, 'readwrite'); tx.objectStore(ROOMS_STORE).clear(); }catch(e){}
}
function mergeHistory(r, inc){
  if (!r || !inc) return;
  if (!r.messages || !Array.isArray(r.messages)) r.messages = [];
  const byId = {};
  for (const m of r.messages) if (m && m.id) byId[m.id] = m;
  for (const m of inc) if (m && m.id) byId[m.id] = m;
  const merged = Object.values(byId).sort((a, b) => (a.time || 0) - (b.time || 0));
  r.messages = merged.slice(-HISTORY_CAP);
  r.last = r.messages[r.messages.length - 1] || null;
  r.previewOnly = false;
  r.lastSync = Date.now();
}
/* پیش‌بارگذاری عکس‌های چت در پس‌زمینه: بار اول دانلود → در IDB می‌ماند → دفعات بعد بدون اینترنت، آنی */
let _warmTail = Promise.resolve();
const _warmSeen = new Set();
function warmMedia(src){
  if (!src || typeof src !== 'string' || src.indexOf('/uploads/') !== 0) return;
  if (_warmSeen.has(src)) return; _warmSeen.add(src);
  _warmTail = _warmTail.then(async () => {
    try { if (await vxIdbGet(src)) return; await vxIdbPutFromUrl(src); } catch(e){}
  });
}
const DL_C = 100.53;                    // محیط حلقه (2πr برای r=16 در viewBox 36)

function dlRing(size) {
  const r = document.createElement('div');
  r.className = 'dl-ring' + ((size || 64) <= 40 ? ' sm' : '');
  r.style.setProperty('--r-sz', (size || 64) + 'px');
  r.setAttribute('role', 'progressbar');
  r.setAttribute('aria-valuemin', '0'); r.setAttribute('aria-valuemax', '100'); r.setAttribute('aria-valuenow', '0');
  const d = 'M18 2a16 16 0 1 1 0 32 16 16 0 0 1 0-32';
  r.innerHTML = '<svg viewBox="0 0 36 36" class="dl-svg"><path class="dl-bg" d="' + d + '" stroke-width="3.4"/><path class="dl-fg" d="' + d + '" stroke-width="3.4"/></svg>'
    + '<div class="dl-num">0%</div>'
    + '<button class="dl-x" aria-label="لغو">' + ic('x') + '</button>'
    + '<button class="dl-refill" aria-label="تلاش دوباره">' + ic('refresh-cw') + '</button>';
  r._fg = r.querySelector('.dl-fg'); r._num = r.querySelector('.dl-num');
  r._x = r.querySelector('.dl-x'); r._refill = r.querySelector('.dl-refill');
  return r;
}
function dlSet(r, pct) {
  if (!r) return; pct = Math.max(0, Math.min(100, pct));
  if (r._fg) r._fg.style.strokeDashoffset = (DL_C * (1 - pct / 100)).toFixed(2);
  if (r._num) r._num.textContent = (pct >= 100 ? '' : Math.round(pct) + '%');
  r.setAttribute('aria-valuenow', Math.round(pct));
}
function dlErr(r) { if (r) r.classList.add('err'); }
function dlOk(r) { if (r) r.classList.remove('err'); }
let _dlIO = null;
function dlIO() {
  if (_dlIO) return _dlIO;
  try {
    _dlIO = new IntersectionObserver((es) => {
      for (const en of es) {
        const el = en.target;
        if (en.isIntersecting && el._dlStart) { const fn = el._dlStart; el._dlStart = null; _dlIO.unobserve(el); fn(); }
      }
    }, { rootMargin: (LOW_END ? 200 : 500) + 'px' });
    return _dlIO;
  } catch (e) { return null; }
}
function dlLazy(el, fn) {
  if (el._dlStart) return;
  el._dlStart = fn;
  const io = dlIO();
  if (io) io.observe(el); else fn();
}
function fmtDur(s) { const m = Math.floor(s / 60); const sec = Math.floor(s % 60); return m + ':' + String(sec).padStart(2, '0'); }
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function faNum(v) { return String(v).replace(/[0-9]/g, (d) => FA_DIGITS[+d]); }
function fmtBytes(n) {
  if (!n) return '';
  const x = n / 1024;
  if (x < 1024) return faNum(Math.round(x)) + ' کیلوبایت';
  if (x < 1024 * 1024) return faNum((x / 1024).toFixed(1)) + ' مگابایت';
  return faNum((x / 1024 / 1024).toFixed(1)) + ' گیگابایت';
}
function fetchMediaStream(url, onPct, onDone, onErr) {
  const ctl = new AbortController();
  fetch(url, { signal: ctl.signal }).then(async (res) => {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const total = Number(res.headers.get('Content-Length')) || 0;
    const ctype = res.headers.get('Content-Type') || '';
    const reader = res.body.getReader();
    const chunks = []; let rcvd = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); rcvd += value.length;
      if (onPct && total) onPct(Math.round(rcvd / total * 100));
    }
    onDone && onDone(new Blob(chunks, { type: ctype }), rcvd, total);
  }).catch((e) => { if (e && e.name !== 'AbortError') onErr && onErr(e); });
  return ctl;
}

// دانلود دستی عکس: دکمه «دانلود» → حلقه → نمایش؛ لغو → دکمه دوباره (بدون دانلود خودکار)
function attachImageTransfer(holder, im, src) {
  const cached = __memCache.get(src);
  if (cached) { im.src = cached; im.onclick = () => openViewer(cached, 'image', src); return; }
  // try IDB persistent cache
  vxIdbGet(src).then(b=>{
    if(b){ const u=URL.createObjectURL(b); memCacheSet(src,u,b); im.src=u; holder.classList.remove('dl-loading'); const ov2=holder.querySelector('.dl-overlay'); if(ov2) ov2.remove(); im.style.visibility=''; im.onclick=()=>openViewer(u,'image',src); im.classList.add('loaded'); }
  });
  holder.classList.add('dl-loading');
  const ov = document.createElement('div'); ov.className = 'dl-overlay';
  const ring = dlRing(holder.closest('.album-item') ? 46 : 64);
  holder.appendChild(ov);
  let ctl = null, started = false;
  const showManual = () => {
    const sz = Number(holder.dataset.size || 0);
    const im0 = holder.querySelector('img'); if (im0) im0.style.visibility = 'hidden';
    ov.innerHTML = '<div class="dl-ph" aria-hidden="true">' + ic(holder.querySelector('video') ? 'video' : 'image') + '</div>'
      + (sz ? '<span class="dl-size">' + fmtBytes(sz) + '</span>' : '')
      + '<button class="dl-manual" aria-label="دانلود">' + ic('download') + '</button>';
    applyIcons(ov);
  };
  showManual();
  const begin = () => {
    if (started && ctl && !ctl.signal.aborted && !ring.classList.contains('err')) return;
    started = true;
    dlOk(ring);
    ov.innerHTML = '';
    ov.appendChild(ring);
    ctl = fetchMediaStream(src, (p) => dlSet(ring, p), (blb) => {
      const burl = URL.createObjectURL(blb);
      memCacheSet(src, burl, blb);
      im.src = burl;
      im.style.visibility = '';
      holder.classList.remove('dl-loading');
      ov.remove();
      im.onclick = () => openViewer(src, 'image');
      im.classList.add('loaded');
    }, () => {
      dlErr(ring);
      const host = ov || d;
      host.innerHTML = '<div class="dl-ph" aria-hidden="true">' + ic('image') + '</div><span class="dl-size">فایل دیگر در دسترس نیست</span>';
      im.style.visibility = 'hidden';
    });
    ring._x.onclick = (e) => {
      e.stopPropagation();
      try { if (ctl) ctl.abort(); } catch (e2) {}
      started = false;
      showManual();
    };
  };
  ov.onclick = (e) => { e.stopPropagation(); if (!started || ring.classList.contains('err')) begin(); };
  ring._refill.onclick = (e) => { e.stopPropagation(); begin(); };
}

// دانلود دستی فیلم: دکمه «دانلود» → حلقه → پخش؛ بدون دانلود خودکار
function attachVideoTransfer(holder, v, src) {
  const cached = __memCache.get(src);
  if (cached) { v.src = cached; v.onclick=()=>openViewer(cached,'video',src); return; }
  vxIdbGet(src).then(b=>{ if(b){ const u=URL.createObjectURL(b); memCacheSet(src,u,b); v.src=u; holder.classList.remove('dl-loading'); const ov2=holder.querySelector('.dl-overlay'); if(ov2) ov2.remove(); v.onclick=()=>openViewer(u,'video',src); } });
  holder.classList.add('dl-loading');
  const ov = document.createElement('div'); ov.className = 'dl-overlay';
  const ring = dlRing(holder.closest('.album-item') ? 46 : 64);
  const hint = document.createElement('div'); hint.className = 'dl-playhint';
  hint.innerHTML = ic('play') + '<span>پخش همزمان با دانلود</span>';
  holder.appendChild(ov);
  const st = { chunks: [], rcvd: 0, total: 0, done: false, playing: false, lastSwap: 0, ctl: null, wantPlay: false, started: false };
  const swap = () => {
    const old = v.src;
    const nu = URL.createObjectURL(new Blob(st.chunks));
    v.src = nu;
    if (old && old.startsWith('blob:')) { try { URL.revokeObjectURL(old); } catch (e) {} }
    if (st.wantPlay) { st.wantPlay = false; try { v.play().catch(() => {}); } catch (e) {} }
  };
  v.addEventListener('play', () => { st.playing = true; });
  const pauseH = () => { st.playing = false; if (!st.done && st.chunks.length) swap(); };
  v.addEventListener('pause', pauseH);
  v.addEventListener('seeked', () => { if (v.paused && !st.done && st.chunks.length) swap(); });
  v.addEventListener('error', () => { if (!st.done && st.chunks.length) swap(); });
  const showManual = () => {
    const sz = Number(holder.dataset.size || 0);
    const im0 = holder.querySelector('img'); if (im0) im0.style.visibility = 'hidden';
    ov.innerHTML = '<div class="dl-ph" aria-hidden="true">' + ic(holder.querySelector('video') ? 'video' : 'image') + '</div>'
      + (sz ? '<span class="dl-size">' + fmtBytes(sz) + '</span>' : '')
      + '<button class="dl-manual" aria-label="دانلود">' + ic('download') + '</button>';
    applyIcons(ov);
  };
  showManual();
  const begin = () => {
    if (st.started && st.ctl && !st.ctl.signal.aborted && !ring.classList.contains('err')) return;
    st.started = true;
    dlOk(ring);
    ov.innerHTML = '';
    ov.appendChild(ring);
    ov.appendChild(hint);
    st.ctl = new AbortController();
    fetch(src, { signal: st.ctl.signal }).then(async (res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      st.total = Number(res.headers.get('Content-Length')) || 0;
      const ct = res.headers.get('Content-Type') || '';
      const reader = res.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        st.chunks.push(value); st.rcvd += value.length;
        if (st.total) dlSet(ring, st.rcvd / st.total * 100);
        if (!LOW_END) {
          const now = Date.now();
          if (now - st.lastSwap > 600 && !st.playing) { swap(); st.lastSwap = now; }
        }
      }
      st.done = true;
      const finalBlob = new Blob(st.chunks, { type: ct });
      const nu = URL.createObjectURL(finalBlob);
      v.src = nu;
      memCacheSet(src, nu, finalBlob);
      holder.classList.remove('dl-loading');
      ov.remove();
      if (st.playing) { try { v.play().catch(() => {}); } catch (e) {} }
    }).catch((e) => { if (e && e.name !== 'AbortError') dlErr(ring); });
    ring._x.onclick = (e) => {
      e.stopPropagation();
      try { if (st.ctl) st.ctl.abort(); } catch (e2) {}
      st.wantPlay = false;
      st.chunks = []; st.rcvd = 0; st.total = 0; st.done = false; st.started = false;
      showManual();
    };
  };
  ov.onclick = (e) => {
    e.stopPropagation();
    if (ring.classList.contains('err')) { begin(); return; }
    if (st.done) return;
    if (!st.started) { st.wantPlay = true; begin(); return; }
    if (!st.playing) {
      if (!st.chunks.length) { st.wantPlay = true; begin(); }
      else { st.wantPlay = true; swap(); }
    } else { try { v.pause(); } catch (e2) {} }
  };
  ring._refill.onclick = (e) => { e.stopPropagation(); begin(); };
}

/* آپلود: بابل موقت با حلقه، سپس وقتی کامل شد message واقعی ارسال می‌شود */
function addUploadBubble(kind, blob, name) {
  const msgs = $('messages');
  const wrap = document.createElement('div');
  wrap.className = 'msg mine'; wrap.dataset.tempId = 'u' + Date.now() + '-' + Math.floor(Math.random() * 9999);
  const av = '';
  const prevUrl = URL.createObjectURL(blob);
  let inner;
  if (kind === 'image') inner = '<div class="media dl-loading"><img src="' + prevUrl + '" alt=""></div>';
  else if (kind === 'video') inner = '<div class="media dl-loading"><video muted playsinline></video></div>';
  else inner = '<div class="file-row"><span class="file-ic">' + ic('file') + '</span><div class="file-info"><div class="file-name">' + esc(name || 'فایل') + '</div><div class="file-size">در حال ارسال…</div></div></div>';
  wrap.innerHTML = av + '<div class="bubble">' + inner + '<div class="msg-meta"><span class="msg-time">در حال ارسال…</span></div></div>';
  msgs.appendChild(wrap);
  scrollBottom();
  const metaT = wrap.querySelector('.msg-meta .msg-time');
  const sizeEl = wrap.querySelector('.file-size');
  const ring = (kind === 'image' || kind === 'video') ? dlRing(64) : dlRing(30);
  const mediaBox = wrap.querySelector('.media');
  if (mediaBox) { const o = document.createElement('div'); o.className = 'dl-overlay'; o.appendChild(ring); mediaBox.appendChild(o); }
  else { const btn = document.createElement('span'); btn.className = 'file-dl'; btn.style.display = 'grid'; btn.appendChild(ring); wrap.querySelector('.file-row').appendChild(btn); }
  wrap._ring = ring; wrap._meta = metaT; wrap._sizeEl = sizeEl; wrap._prev = prevUrl;
  applyIcons(wrap);
  return wrap;
}
function uploadPct(wrap, pct) {
  dlSet(wrap._ring, Math.round(pct));
  if (wrap._meta) wrap._meta.innerHTML = '<span style="color:var(--primary)">' + ic('loader') + '</span> ' + Math.round(pct) + '%';
}
function uploadFail(wrap) {
  dlErr(wrap._ring);
  if (wrap._ring._refill) wrap._ring._refill.style.display = 'none';
  if (wrap._ring._x) { wrap._ring._x.style.display = 'grid'; wrap._ring._x.onclick = (e) => { e.stopPropagation(); dropUploadBubble(wrap, false); }; }
  if (wrap._meta) wrap._meta.innerHTML = '<span style="color:var(--danger)">' + ic('alert-triangle') + ' ناموفق — تلاش دوباره</span>';
  if (wrap._sizeEl) wrap._sizeEl.textContent = 'خطا در ارسال';
}
function dropUploadBubble(wrap, keepBlobUrl) {
  if (wrap._prev && !keepBlobUrl) { try { URL.revokeObjectURL(wrap._prev); } catch (e) {} }
  wrap.remove();
}
function sendFileMessage(blob, name, opts) {
  opts = opts || {};
  if (!blob || !blob.size) { toast('فایل خالی است'); return; }
  name = name || 'file';
  const forceFile = !!opts.asFile;
  const process = (input, cb) => { if (forceFile) return cb(input); return prepImage(input, cb); };
  process(blob, (up) => {
    const t = String(up.type || blob.type || '');
    const isImg = t.startsWith('image/');
    const isVid = t.startsWith('video/');
    const isAud = t.startsWith('audio/');
    let kind = isImg ? (t === 'image/gif' ? 'gif' : 'image') : isVid ? 'video' : isAud ? 'audio' : 'file';
    if (forceFile) kind = 'file';
    const upName = (!forceFile && up !== blob && isImg && t !== 'image/gif') ? name.replace(/\.[^.]+$/, '') + '.jpg' : (up === blob ? name : (name || up.name || 'file'));
    const bubbleKind = (!forceFile && kind === 'image') ? 'image' : (!forceFile && kind === 'video') ? 'video' : 'file';
    const wrap = addUploadBubble(bubbleKind, up, upName);
    const fd = new FormData(); fd.append('file', up, upName);
    const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload');
    if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
    xhr.upload.onprogress = (p) => { if (p.lengthComputable) uploadPct(wrap, p.loaded / p.total * 100); };
    xhr.onload = () => {
      try {
        const d = JSON.parse(xhr.responseText || '{}');
        if (!d.url) { uploadFail(wrap); toast(d.error || 'خطا در آپلود', 'error'); return; }
        memCacheSet(d.url, wrap._prev);
        dropUploadBubble(wrap, true);
        const msg = { kind, src: d.url, name: upName || name, size: up.size, content: '', mime: t || blob.type };
        if (kind === 'audio' && typeof getAudioDuration === 'function') {
          getAudioDuration(up).then((dur) => { if (dur) msg.duration = dur; doSend(msg); }).catch(() => doSend(msg));
        } else {
          doSend(msg);
        }
      } catch (e) { uploadFail(wrap); toast('خطا در آپلود', 'error'); }
    };
    xhr.onerror = () => { uploadFail(wrap); toast('خطای شبکه در آپلود', 'error'); };
    xhr.onabort = () => { toast('ارسال لغو شد'); };
    if (wrap && wrap._ring && wrap._ring._x) wrap._ring._x.onclick = (e) => { e.stopPropagation(); try { xhr.abort(); } catch (e2) {} dropUploadBubble(wrap, false); };
    xhr.send(fd);
  });
}
/* EMOJI PICKER — پیکر ایموجی شناور (PC قابل پین) و برگهٔ موبایل */
const STICKER_SET = [
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f600.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f601.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f602.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f603.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f604.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f605.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f606.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f609.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f60a.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f60b.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f60d.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f60e.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f612.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f614.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f616.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f618.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f61a.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f61c.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f61d.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f61e.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f620.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f621.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f622.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f623.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f625.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f628.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f629.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f62a.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f62b.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f62d.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f630.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f631.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f632.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f633.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f634.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f635.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f636.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f637.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f641.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f642.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f643.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f644.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f645.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f646.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f647.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f648.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f649.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64a.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64b.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64c.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64d.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64e.png',
  'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/1f64f.png',
];
/* GIFهای «پرطرفدار» عمداً محلی‌اند (public/img/gifs/) و نه لینک Giphy:
   لینک‌های خارجی در خیلی از شبکه‌ها و فیلترها در دسترس نیستند و آن‌وقت
   پنل خالی می‌ماند و ارسال همیشه شکست می‌خورد. با سرو از همان مبدأ، بدون
   CORS، بدون SSRF و بدون وابستگی به اینترنت. */
const GIF_SET = [
  '/img/gifs/heart-beat.gif',
  '/img/gifs/spin-ring.gif',
  '/img/gifs/bounce-ball.gif',
  '/img/gifs/confetti.gif',
  '/img/gifs/ripple.gif',
  '/img/gifs/sparkle.gif',
  '/img/gifs/typing.gif',
  '/img/gifs/firework.gif',
  '/img/gifs/smiley.gif',
  '/img/gifs/wave-line.gif',
];
const EMOJI_PANEL_TABS = [
  { id: 'emoji', label: 'Emoji' },
  { id: 'sticker', label: 'Stickers' },
  { id: 'gif', label: 'GIFs' },
];
/* آخرین تبی که کاربر در آن بود نگه داشته می‌شود؛ دفعه‌ی بعد پنل روی همان تب
   باز می‌شود (مثلاً اگر روی GIFs بود، دوباره همان‌جا باز شود). */
const EMOJI_TAB_KEY = 'vx_emoji_tab';
function emojiTabLoad() {
  try {
    const v = localStorage.getItem(EMOJI_TAB_KEY);
    return EMOJI_PANEL_TABS.some((t) => t.id === v) ? v : 'emoji';
  } catch (e) { return 'emoji'; }
}
function emojiTabSave(id) { try { localStorage.setItem(EMOJI_TAB_KEY, id); } catch (e) {} }
let emojiPanelTab = emojiTabLoad();
function setEmojiPanelTab(id) {
  if (!EMOJI_PANEL_TABS.some((t) => t.id === id)) return;
  emojiPanelTab = id;
  emojiTabSave(id);
}
const EMOJI_PIN_KEY = 'vx_emoji_pinned';
function emojiPinned() { return localStorage.getItem(EMOJI_PIN_KEY) === '1'; }
function emojiPopEl() { return $('emoji-pop'); }
function closeEmojiPop() {
  const pop = emojiPopEl(); if (!pop) return;
  pop.classList.add('hidden'); pop.classList.remove('mobile', 'docked');
  if (isMobile()) {
    var ta = $('composer-input');
    if (ta) ta.removeAttribute('readonly');
  }
}
function emojiPopOpen() { const pop = emojiPopEl(); return pop && !pop.classList.contains('hidden'); }
function insertEmoji(e) {
  const inp = $('composer-input'); if (!inp) return;
  inp.value += e;
  if (inp.setSelectionRange) inp.setSelectionRange(inp.value.length, inp.value.length);
  inp.dispatchEvent(new Event('input'));
  if (!isMobile()) inp.focus();
}
function updateEmojiPinBtn() {
  const b = emojiPopEl() && emojiPopEl().querySelector('.emoji-pin');
  if (!b) return;
  const pinned = emojiPinned();
  b.classList.toggle('active', pinned);
  b.title = pinned ? 'برداشتن از حالت پین' : 'پین کردن (همیشه باز بماند)';
  b.innerHTML = ic(pinned ? 'pin' : 'pin-off');
  applyIcons(b);
}
function buildEmojiPopContent(pop) {
  if (pop.dataset.filled) { updateEmojiPinBtn(); return; }
  pop.innerHTML = '<div class="emoji-dock-head">'
    + '<button type="button" class="icon-btn emoji-pin" title="پین کردن" aria-label="پین کردن پنل ایموجی"></button>'
    + '<input id="emoji-search" class="input emoji-search-inp" placeholder="جستجوی ایموجی..." />'
    + '<button type="button" class="icon-btn emoji-close" title="بستن" aria-label="بستن پنل ایموجی">' + ic('x') + '</button>'
    + '</div>'
    + '<div class="emoji-dock-body">'
    + '<div class="emoji-tabs" id="emoji-tabs"></div>'
    + '<div class="emoji-cats" id="emoji-cats"></div>'
    + '<div class="emoji-grid" id="emoji-grid"></div>'
    + '</div>';
  const tabs = pop.querySelector('#emoji-tabs');
  const cats = pop.querySelector('#emoji-cats');
  const grid = pop.querySelector('#emoji-grid');
  const search = pop.querySelector('#emoji-search');
  pop.querySelector('.emoji-close').onclick = (e) => { e.stopPropagation(); closeEmojiPop(); };
  pop.querySelector('.emoji-pin').onclick = (e) => {
    e.stopPropagation();
    const pinned = !emojiPinned();
    localStorage.setItem(EMOJI_PIN_KEY, pinned ? '1' : '0');
    updateEmojiPinBtn();
    if (pinned) toast('ایموجی‌ها پین شدند — همیشه باز');
    else toast('پین برداشته شد');
  };
  EMOJI_PANEL_TABS.forEach((t) => {
    const btn = document.createElement('button');
    btn.className = 'emoji-cat-btn' + (t.id === emojiPanelTab ? ' active' : '');
    btn.textContent = t.label;
    btn.onclick = () => { setEmojiPanelTab(t.id); renderEmojiPanelTab(pop); };
    tabs.appendChild(btn);
  });
  Object.keys(EMOJI_CATEGORIES).forEach((cat, i) => {
    const btn = document.createElement('button');
    btn.className = 'emoji-cat-btn' + (i === 0 ? ' active' : '');
    btn.textContent = cat.split(' ')[0];
    btn.title = cat;
    btn.onclick = () => { cats.querySelectorAll('.emoji-cat-btn').forEach((b) => b.classList.remove('active')); btn.classList.add('active'); renderEmojiGrid(grid, EMOJI_CATEGORIES[cat]); search.value = ''; };
    cats.appendChild(btn);
  });
  search.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (!q) {
      const activeCat = cats.querySelector('.emoji-cat-btn.active');
      const catName = (() => { for (const c of Object.keys(EMOJI_CATEGORIES)) { if (c.split(' ')[0] === activeCat.textContent) return c; } return Object.keys(EMOJI_CATEGORIES)[0]; })();
      renderEmojiGrid(grid, EMOJI_CATEGORIES[catName]);
      return;
    }
    renderEmojiGrid(grid, ALL_EMOJIS.filter((em) => em.toLowerCase().includes(q)));
  });
  pop.dataset.filled = '1';
  updateEmojiPinBtn();
  attachEmojiGridInput(grid);
  renderEmojiPanelTab(pop);
}
function renderEmojiPanelTab(pop) {
  const tabs = pop.querySelector('#emoji-tabs');
  if (tabs) tabs.querySelectorAll('.emoji-cat-btn').forEach((b, i) => b.classList.toggle('active', EMOJI_PANEL_TABS[i].id === emojiPanelTab));
  const cats = pop.querySelector('#emoji-cats');
  const grid = pop.querySelector('#emoji-grid');
  const search = pop.querySelector('#emoji-search');
  if (emojiPanelTab === 'emoji') {
    if (cats) cats.style.display = '';
    if (search) search.style.display = '';
    renderEmojiGrid(grid, EMOJI_CATEGORIES[Object.keys(EMOJI_CATEGORIES)[0]]);
  } else if (emojiPanelTab === 'sticker') {
    if (cats) cats.style.display = 'none';
    if (search) search.style.display = 'none';
    renderStickerGrid(grid);
  } else {
    if (cats) cats.style.display = 'none';
    if (search) search.style.display = 'none';
    renderGifGrid(grid);
  }
}
function renderStickerGrid(grid) {
  grid.innerHTML = '';
  STICKER_SET.forEach((url) => {
    const s = document.createElement('span');
    s.className = 'emoji-item';
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    s.appendChild(img);
    grid.appendChild(s);
  });
}
async function renderGifGrid(grid) {
  grid.innerHTML = '';
  // ابتدا بخش «پرطرفدار» را بلافاصله نمایش می‌دهیم تا به انتظار IndexedDB وابسته نباشد؛ اگر
  // IndexedDB کند یا مسدود باشد، پنل نباید خالی بماند.
  const t2 = document.createElement('div');
  t2.className = 'gif-grid-title';
  t2.textContent = 'پرطرفدار';
  grid.appendChild(t2);
  GIF_SET.forEach((url) => {
    const s = document.createElement('span');
    s.className = 'emoji-item';
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.addEventListener('load', () => applyGifPlayback(img, url, null));
    img.addEventListener('error', () => s.remove());
    s.appendChild(img);
    grid.appendChild(s);
  });
  let mine = [];
  try { mine = (await myGifsGetAll()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); } catch (e) {}
  if (!mine.length) return;
  const title = document.createElement('div');
  title.className = 'gif-grid-title';
  title.textContent = 'GIFهای من (' + mine.length + ')';
  grid.insertBefore(title, grid.firstChild);
  const nodes = [];
  for (const g of mine) {
    const s = document.createElement('span');
    s.className = 'emoji-item my-gif';
    const img = document.createElement('img');
    img.src = URL.createObjectURL(g.blob);
    img.alt = g.name || '';
    img.dataset.gid = g.id;
    img.addEventListener('load', () => applyGifPlayback(img, '', g.blob));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'my-gif-del';
    del.title = 'حذف';
    del.innerHTML = ic('trash-2');
    del.setAttribute('aria-label', 'حذف GIF');
    del.onclick = async (e) => {
      e.stopPropagation();
      if (!(await uConfirm('این GIF حذف شود؟'))) return;
      await myGifsDelete(g.id);
      renderGifGrid(grid);
    };
    s.appendChild(img);
    s.appendChild(del);
    nodes.push(s);
  }
  for (const n of nodes) grid.insertBefore(n, grid.firstChild);
}
let _emojiPtr = null;
function attachEmojiGridInput(grid) {
  const itFrom = (t) => t && t.closest ? t.closest('.emoji-item') : null;
  const activate = (it) => {
    const img = it.querySelector('img');
    if (img) {
      if (emojiPanelTab === 'sticker') doSend({ kind: 'sticker', sticker: img.src });
      else if (emojiPanelTab === 'gif' && img.dataset.gid) { sendMyGif(img.dataset.gid).then(() => closeEmojiPop()); return; }
      else if (emojiPanelTab === 'gif') { sendRemoteGif(img.src); closeEmojiPop(); return; }
      else doSend({ kind: 'gif', src: img.src });
      closeEmojiPop();
    } else {
      insertEmoji(it.textContent);
    }
  };
  grid.addEventListener('pointerdown', (e) => {
    const it = itFrom(e.target);
    _emojiPtr = it ? { it, x: e.clientX, y: e.clientY } : null;
  }, { passive: true });
  grid.addEventListener('pointerup', (e) => {
    const it = itFrom(e.target);
    const p = _emojiPtr; _emojiPtr = null;
    if (!it || !p || p.it !== it) return;
    if (Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 10) return;
    e.preventDefault();
    activate(it);
  }, { passive: false });
  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const it = itFrom(e.target);
    if (!it) return;
    e.preventDefault();
    activate(it);
  });
}
/* ATTACHMENT PICKER — Telegram-like menu + real flows */
const ATTACH_MAX_FILES = 10;
const ATTACH_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const ATTACH_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
const ATTACH_AUDIO_TYPES = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/webm', 'audio/x-m4a', 'audio/flac', 'audio/aacp', 'audio/mp3'];
const ATTACH_DOC_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'text/plain', 'application/zip', 'application/x-zip-compressed', 'application/json', 'text/csv', 'application/rtf'];
const ATTACH_DOC_EXTS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.zip', '.rar', '.7z', '.csv', '.json', '.md', '.rtf'];
let attachSelection = [];
let _attachLastFocus = null;
let _attachKeyHandler = null;
let _attachResizeHandler = null;

function attachPopEl() { return document.querySelector('.vx-menu[data-vx-menu="attach"]'); }
function attachPopOpen() { return !!(window.VXMenu && VXMenu.isOpen && VXMenu.isOpen('attach')); }
function isAttachMobile() { return window.innerWidth < 700 || isMobile(); }
function attachUploadLimitBytes() {
  const mb = Number(state.me && state.me.entitlements && state.me.entitlements.uploadMB);
  return (Number.isFinite(mb) && mb > 0 ? mb : 30) * 1024 * 1024;
}

function closeAttachPop(opts) {
  opts = opts || {};
  if (attachPopOpen()) VXMenu.close('attach');
  if (!opts.keepSelection) attachSelection = [];
  if (isMobile()) { const ta = $('composer-input'); if (ta) ta.removeAttribute('readonly'); }
}

function attachComposerLock(on) {
  if (!isMobile()) return;
  const ta = $('composer-input');
  if (ta) { if (on) ta.setAttribute('readonly', 'readonly'); else ta.removeAttribute('readonly'); }
}

function openAttachPop() {
  _attachLastFocus = document.activeElement;
  const mobileSheet = isAttachMobile();
  if (mobileSheet) {
    const body = buildAttachSheetBody();
    VXMenu.open({
      id: 'attach',
      className: 'vx-menu-attach',
      ariaLabel: 'پیوست فایل',
      bodyNode: body,
      /* The gallery and the media tabs are a picker, not a menu of actions:
         they need the full width of the phone. */
      sheet: true,
      onClose: function () { attachComposerLock(false); }
    });
    attachComposerLock(true);
  } else {
    const items = [
      { id: 'gallery', icon: 'image', label: 'گالری', onSelect: () => handleAttachOption('gallery') },
      { id: 'file', icon: 'file', label: 'فایل', onSelect: () => handleAttachOption('file') },
      { id: 'location', icon: 'map-pin', label: 'موقعیت', onSelect: () => handleAttachOption('location') },
      { id: 'contact', icon: 'user', label: 'مخاطب', onSelect: () => handleAttachOption('contact') },
      { id: 'music', icon: 'music', label: 'موسیقی', onSelect: () => handleAttachOption('music') }
    ];
    VXMenu.open({ id: 'attach', anchor: $('composer-attach'), ariaLabel: 'پیوست فایل', items: items });
  }
}

function toggleAttachPop() {
  if (attachPopOpen()) { closeAttachPop(); return; }
  openAttachPop();
}

/* Mobile sheet body: recents/camera grid on top, one icon bar below. */
function buildAttachSheetBody() {
  const barItems = [
    { label: 'گالری', type: 'gallery', icon: 'image' },
    { label: 'فایل', type: 'file', icon: 'file' },
    { label: 'موقعیت', type: 'location', icon: 'map-pin' },
    { label: 'مخاطب', type: 'contact', icon: 'user' },
    { label: 'نظرسنجی', type: 'poll', icon: 'bar-chart-2' }
  ];
  const thumbs = [];
  try {
    const room = state.rooms && state.rooms[state.room];
    ((room && room.messages) || []).slice().reverse().some((m) => {
      if ((m.kind === 'image' || m.kind === 'gif' || m.kind === 'video') && m.src) thumbs.push(m);
      return thumbs.length >= 8;
    });
  } catch (e) {}

  const wrap = document.createElement('div');
  wrap.className = 'vx-menu-body vx-attach-body';
  const grid = document.createElement('div');
  grid.className = 'attach-gallery';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'دوربین و رسانه‌های اخیر');
  grid.innerHTML = '<button type="button" class="attach-gitem attach-gcam" data-type="camera" aria-label="دوربین">' + ic('camera') + '<span>دوربین</span></button>'
    + thumbs.map((m) => '<button type="button" class="attach-gitem attach-gthumb" data-type="gallery" aria-label="ارسال رسانه">'
      + '<img src="' + esc(m.src) + '" alt="" loading="lazy" decoding="async">'
      + '</button>').join('');
  const iconbar = document.createElement('div');
  iconbar.className = 'attach-tabs attach-iconbar';
  iconbar.setAttribute('role', 'group');
  iconbar.setAttribute('aria-label', 'نوع پیوست');
  iconbar.innerHTML = barItems.map((t) => '<button type="button" class="attach-tab" data-type="' + t.type + '">'
    + '<span class="attach-tab-ic" aria-hidden="true">' + ic(t.icon) + '</span>'
    + '<span class="attach-tab-lb">' + esc(t.label) + '</span></button>').join('');
  wrap.appendChild(grid);
  wrap.appendChild(iconbar);
  wrap.querySelectorAll('[data-type]').forEach((btn) => {
    btn.onclick = () => handleAttachOption(btn.dataset.type);
  });
  applyIcons(wrap);
  return wrap;
}

function handleAttachOption(type) {
  if (type === 'camera') { closeAttachPop({ keepSelection: false, noFocusReturn: true }); const ci = $('camera-input'); if (ci) { ci.value = ''; ci.click(); } return; }
  if (type === 'article') {
    closeAttachPop({ keepSelection: false, noFocusReturn: false });
    uPrompt('آدرس مقاله یا لینک را وارد کنید:', 'https://', 'https://').then((url) => {
      const u = String(url || '').trim();
      if (!u) return;
      if (!/^https?:\/\//i.test(u)) { toast('لینک باید با http یا https شروع شود'); return; }
      doSend({ kind: 'text', content: u });
      toast('لینک ارسال شد');
    });
    return;
  }
  if (type === 'poll') { closeAttachPop({ keepSelection: false, noFocusReturn: false }); createPollComposer(); return; }
  if (type === 'location') { closeAttachPop({ keepSelection: false, noFocusReturn: false }); handleLocationShare(); return; }
  if (type === 'contact') { closeAttachPop({ keepSelection: false, noFocusReturn: false }); handleContactShare(); return; }
  if (type === 'gallery') { closeAttachPop({ keepSelection: false, noFocusReturn: true }); const inp = $('gallery-input'); if (inp) { inp.value = ''; inp.click(); } return; }
  if (type === 'music') { closeAttachPop({ keepSelection: false, noFocusReturn: true }); const inp = $('music-input'); if (inp) { inp.value = ''; inp.click(); } return; }
  if (type === 'file') { closeAttachPop({ keepSelection: false, noFocusReturn: true }); const inp = $('file-input'); if (inp) { inp.value = ''; inp.click(); } return; }
}

async function createPollComposer() {
  if (!state.room) { toast('ابتدا یک گفتگو را باز کنید'); return; }
  const q = await uPrompt('پرسش نظرسنجی:', '', 'مثلاً بهترین گزینه چیست؟');
  if (q === null) return;
  const question = String(q).trim();
  if (!question) return;
  const raw = await uPrompt('گزینه‌ها را با کاما جدا کنید:', '', 'گزینه ۱، گزینه ۲');
  if (raw === null) return;
  const options = String(raw).split(/[،,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (options.length < 2) { toast('حداقل دو گزینه لازم است'); return; }
  doSend({ kind: 'poll', poll: { question: question.slice(0, 200), options: options.map((o) => o.slice(0, 80)) } });
  toast('نظرسنجی ارسال شد');
}

function validateAttachFile(f, type) {
  const mime = (f.type || '').toLowerCase();
  const ext = ((f.name || '').toLowerCase().match(/\.[^.]+$/) || [''])[0];
  const limit = attachUploadLimitBytes();
  if (f.size > limit) return 'فایل «' + (f.name || 'بدون نام') + '» بیش از حد مجاز است (حداکثر ' + Math.round(limit / (1024 * 1024)) + ' مگابایت).';
  if (type === 'gallery') {
    if (!ATTACH_IMAGE_TYPES.includes(mime) && !ATTACH_VIDEO_TYPES.includes(mime)) return 'نوع فایل برای گالری مجاز نیست: ' + (f.name || '');
  } else if (type === 'music') {
    if (!ATTACH_AUDIO_TYPES.includes(mime) && !mime.startsWith('audio/')) return 'نوع فایل صوتی مجاز نیست: ' + (f.name || '');
  } else if (type === 'file') {
    // allow broad set; server will enforce final validation
  }
  return null;
}

function handleAttachFiles(files, type) {
  if (!files || !files.length) return;
  const valid = [];
  for (const f of files) {
    const err = validateAttachFile(f, type);
    if (err) { toast(err, 'error'); continue; }
    valid.push(f);
  }
  if (!valid.length) return;
  if (type === 'gallery') {
    openAttachPreviewModal(valid, 'gallery');
    return;
  }
  if (type === 'music') {
    valid.forEach((f) => sendMusicFile(f));
    return;
  }
  // generic file(s)
  if (valid.length === 1) sendFileMessage(valid[0], valid[0].name || 'file', { asFile: true });
  else valid.forEach((f) => sendFileMessage(f, f.name || 'file', { asFile: true }));
}

/* -------- gallery preview modal (caption, remove, compress, progress, cancel) -------- */
function openAttachPreviewModal(files, mode) {
  files = (files || []).filter(Boolean);
  if (!files.length) return;
  const ATTACH_PREF_KEY = 'vx_attach_prefs';
  const prefs = (() => {
    const def = { compress: true, album: true, captionAbove: false, silent: false, spoiler: false };
    try { const raw = localStorage.getItem(ATTACH_PREF_KEY); if (raw) return Object.assign(def, JSON.parse(raw) || {}); } catch (e) {}
    return def;
  })();
  const savePrefs = () => { try { localStorage.setItem(ATTACH_PREF_KEY, JSON.stringify(prefs)); } catch (e) {} };
  const items = files.map((f, i) => ({ id: 'sel-' + Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 6), file: f, url: URL.createObjectURL(f), spoiler: !!prefs.spoiler, edited: false }));
  const ov = document.createElement('div');
  ov.className = 'modal-ov open attach-preview-ov';
  ov.style.zIndex = 'var(--z-modal)';
  ov.innerHTML = '<div class="modal attach-preview-modal" role="dialog" aria-modal="true" aria-label="پیش‌نمایش و ارسال">'
    + '<div class="attach-pv-head">'
    +   '<button type="button" class="icon-btn" data-act="close" aria-label="بستن">' + ic('x') + '</button>'
    +   '<div class="attach-pv-title" id="attach-pv-title">پیش‌نمایش و ارسال</div>'
    +   '<button type="button" id="attach-pv-more" class="icon-btn attach-pv-more" data-act="menu" aria-label="گزینه‌ها" aria-haspopup="menu" aria-expanded="false">' + ic('more-vertical') + '</button>'
    + '</div>'
    + '<div class="attach-pv-menu hidden" id="attach-pv-menu" role="menu" aria-label="Send options">'
    +   '<button type="button" role="menuitemcheckbox" data-opt="compress" data-icon="minimize-2" aria-checked="true"><i data-lucide="minimize-2" class="icon"></i><span>فشرده‌سازی تصویر</span><span class="pv-switch" aria-hidden="true"></span></button>'
    +   '<button type="button" role="menuitemcheckbox" data-opt="album" data-icon="table" aria-checked="true"><i data-lucide="table" class="icon"></i><span>گروه‌بندی به‌صورت آلبوم</span><span class="pv-switch" aria-hidden="true"></span></button>'
    +   '<button type="button" role="menuitemcheckbox" data-opt="captionAbove" data-icon="chevrons-up" aria-checked="false"><i data-lucide="chevrons-up" class="icon"></i><span>کپشن بالای رسانه</span><span class="pv-switch" aria-hidden="true"></span></button>'
    +   '<button type="button" role="menuitemcheckbox" data-opt="silent" data-icon="volume-x" aria-checked="false"><i data-lucide="volume-x" class="icon"></i><span>ارسال بی‌صدا</span><span class="pv-switch" aria-hidden="true"></span></button>'
    +   '<button type="button" role="menuitemcheckbox" data-opt="spoiler" data-icon="eye-off" aria-checked="false"><i data-lucide="eye-off" class="icon"></i><span>اسپویلر برای همه</span><span class="pv-switch" aria-hidden="true"></span></button>'
    + '</div>'
    + '<div class="attach-pv-body">'
    +   '<div class="attach-pv-stage" id="attach-pv-stage"></div>'
    +   '<div class="attach-pv-thumbs" id="attach-pv-thumbs"></div>'
    +   '<div class="attach-pv-caption">'
    +     '<button type="button" class="icon-btn" id="attach-pv-emoji" aria-label="ایموجی">' + ic('smile') + '</button>'
    +     '<textarea id="attach-caption" class="input attach-pv-caption-input" rows="1" maxlength="1024" placeholder="افزودن توضیح…"></textarea>'
    +     '<span class="attach-pv-count" id="attach-pv-count">۰</span>'
    +   '</div>'
    +   '<div class="attach-send-progress hidden" id="attach-send-progress"><div class="attach-send-bar"><div class="attach-send-fill" id="attach-send-fill"></div></div><div class="attach-send-status" id="attach-send-status"></div></div>'
    + '</div>'
    + '<div class="attach-pv-foot">'
    +   '<button type="button" class="btn ghost" data-act="cancel">انصراف</button>'
    +   '<button type="button" class="btn primary attach-pv-send" data-act="send">' + ic('send') + ' ارسال</button>'
    + '</div>'
    + '<input type="file" id="attach-pv-add-input" class="hidden" multiple accept="image/*,video/*,audio/*,application/*">'
    + '</div>';
  document.body.appendChild(ov);
  applyIcons(ov);
  const stage = ov.querySelector('#attach-pv-stage');
  const thumbs = ov.querySelector('#attach-pv-thumbs');
  const titleEl = ov.querySelector('#attach-pv-title');
  const menu = ov.querySelector('#attach-pv-menu');
  const captionEl = ov.querySelector('#attach-caption');
  const countEl = ov.querySelector('#attach-pv-count');
  const progWrap = ov.querySelector('#attach-send-progress');
  const progFill = ov.querySelector('#attach-send-fill');
  const progStatus = ov.querySelector('#attach-send-status');
  const sendBtn = ov.querySelector('[data-act="send"]');
  const cancelBtn = ov.querySelector('[data-act="cancel"]');
  const closeBtn = ov.querySelector('[data-act="close"]');
  const addInput = ov.querySelector('#attach-pv-add-input');
  let uploading = false, currentXhr = null, closed = false;
  const isMediaFile = (f) => /^(image|video)\//.test(String((f && f.type) || '').toLowerCase());

  function faCount(n) { return String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]); }
  function updateTitle() {
    const n = items.length;
    const imgs = items.filter((it) => /^image\//.test(String(it.file.type || '').toLowerCase())).length;
    const label = imgs === n ? 'عکس' : 'فایل';
    titleEl.textContent = 'ارسال ' + faCount(n) + ' ' + label;
  }
  function syncMenu() {
    menu.querySelectorAll('[data-opt]').forEach((b) => {
      const on = !!prefs[b.dataset.opt];
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.classList.toggle('on', on);
      /* switch knob reflects state through .on */
    });
  }
  function renderMenu() {
    menu.querySelectorAll('[data-opt]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.opt; prefs[k] = !prefs[k]; savePrefs(); syncMenu();
        if (k === 'spoiler') { items.forEach((it) => { it.spoiler = prefs.spoiler; }); renderStage(); renderThumbs(); }
        if (k === 'album' || k === 'compress') renderStage();
        if (k === 'silent' || k === 'captionAbove') {}
      };
    });
  }
  function previewFor(it) {
    const mime = String(it.file.type || '').toLowerCase();
    if (mime.startsWith('video/')) {
      const box = document.createElement('div'); box.className = 'pv-video';
      const v = document.createElement('video'); v.src = it.url; v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
      box.appendChild(v);
      const play = document.createElement('span'); play.className = 'pv-video-play'; play.innerHTML = ic('play'); box.appendChild(play);
      const dur = document.createElement('span'); dur.className = 'pv-video-dur'; dur.textContent = '۰:۰۰'; box.appendChild(dur);
      const setPoster = () => { try { if (v.videoWidth && !box.dataset.poster) { const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); v.poster = cv.toDataURL('image/jpeg', .75); box.dataset.poster = '1'; } } catch (e) {} };
      v.addEventListener('loadeddata', setPoster, { once: true });
      const setDur = () => { try { if (isFinite(v.duration) && v.duration > 0) dur.textContent = faNum(Math.floor(v.duration / 60)) + ':' + faNum(String(Math.floor(v.duration % 60)).padStart(2, '0')); } catch (e) {} };
      v.addEventListener('loadedmetadata', setDur, { once: true });
      v.addEventListener('loadeddata', setDur, { once: true });
      setTimeout(() => { try { v.currentTime = 0.1; } catch (e) {} }, 120);
      return box;
    }
    if (mime.startsWith('image/')) { const im = document.createElement('img'); im.src = it.url; im.alt = it.file.name || ''; return im; }
    const f = document.createElement('div'); f.className = 'attach-pv-file';
    f.innerHTML = '<i data-lucide="file" class="icon"></i><div class="nm">' + esc(it.file.name || 'فایل') + '</div><div class="sz">' + fmtBytes(it.file.size) + '</div>';
    return f;
  }
  function itemActions(it, idx) {
    const wrap = document.createElement('div'); wrap.className = 'attach-pv-acts';
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'attach-pv-act'; edit.title = 'ویرایش (برش/چرخش)'; edit.setAttribute('aria-label', 'ویرایش'); edit.dataset.editId = it.id; edit.innerHTML = ic('crop');
    edit.onclick = (e) => { e.stopPropagation(); editItem(it, it.id); };
    const spoil = document.createElement('button'); spoil.type = 'button'; spoil.className = 'attach-pv-act' + (it.spoiler ? ' on' : ''); spoil.title = 'اسپویلر'; spoil.setAttribute('aria-label', 'اسپویلر'); spoil.innerHTML = ic('eye-off');
    spoil.onclick = (e) => { e.stopPropagation(); it.spoiler = !it.spoiler; renderStage(); renderThumbs(); };
    const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'attach-pv-act danger'; rm.title = 'حذف'; rm.setAttribute('aria-label', 'حذف'); rm.innerHTML = ic('trash-2');
    rm.onclick = (e) => { e.stopPropagation(); if (uploading) return; const j = items.findIndex((x) => x.id === it.id); if (j >= 0) { try { URL.revokeObjectURL(items[j].url); } catch (e2) {} items.splice(j, 1); } if (!items.length) { cleanup(); return; } renderStage(); renderThumbs(); updateTitle(); };
    wrap.appendChild(edit); wrap.appendChild(spoil); wrap.appendChild(rm);
    return wrap;
  }
  function withSpoiler(it, el) {
    if (!it.spoiler) return el;
    const box = document.createElement('div'); box.className = 'attach-pv-spoiler';
    el.classList.add('is-spoiler');
    box.appendChild(el);
    const veil = document.createElement('button'); veil.type = 'button'; veil.className = 'attach-pv-spoilerveil'; veil.innerHTML = ic('eye-off') + '<span>اسپویلر</span>';
    veil.onclick = (e) => { e.stopPropagation(); el.classList.remove('is-spoiler'); veil.remove(); };
    box.appendChild(veil);
    return box;
  }
  function renderStage() {
    stage.innerHTML = '';
    const media = items.filter((it) => isMediaFile(it.file));
    const albumMode = prefs.album && media.length > 1 && media.length === items.length;
    stage.classList.toggle('album', albumMode);
    stage.classList.toggle('single', !albumMode);
    if (albumMode) {
      const gridEl = document.createElement('div'); gridEl.className = 'attach-pv-album'; gridEl.dataset.n = String(items.length);
      items.forEach((it, idx) => {
        const cell = document.createElement('div'); cell.className = 'attach-pv-cell';
        cell.appendChild(withSpoiler(it, previewFor(it)));
        cell.appendChild(itemActions(it, idx));
        gridEl.appendChild(cell);
      });
      stage.appendChild(gridEl);
    } else if (items.length === 1) {
      const cell = document.createElement('div'); cell.className = 'attach-pv-cell big';
      cell.appendChild(withSpoiler(items[0], previewFor(items[0])));
      cell.appendChild(itemActions(items[0], 0));
      stage.appendChild(cell);
    } else {
      const gridEl = document.createElement('div'); gridEl.className = 'attach-pv-album'; gridEl.dataset.n = String(items.length);
      items.forEach((it, idx) => {
        const cell = document.createElement('div'); cell.className = 'attach-pv-cell';
        cell.appendChild(withSpoiler(it, previewFor(it)));
        cell.appendChild(itemActions(it, idx));
        gridEl.appendChild(cell);
      });
      stage.appendChild(gridEl);
    }
    applyIcons(stage);
  }
  function renderThumbs() {
    thumbs.classList.toggle('single-mode', items.length === 1);
    thumbs.innerHTML = '';
    items.forEach((it, idx) => {
      const t = document.createElement('button'); t.type = 'button'; t.className = 'attach-pv-thumb' + (it.spoiler ? ' spoiler' : '');
      const mime = String(it.file.type || '').toLowerCase();
      if (mime.startsWith('image/')) { const im = document.createElement('img'); im.src = it.url; im.alt = ''; t.appendChild(im); }
      else if (mime.startsWith('video/')) { t.innerHTML = ic('video'); t.classList.add('vid'); }
      else { t.innerHTML = ic('file'); t.classList.add('doc'); }
      thumbs.appendChild(t);
    });
    const add = document.createElement('button'); add.type = 'button'; add.className = 'attach-pv-add'; add.setAttribute('aria-label', 'افزودن فایل'); add.innerHTML = ic('plus') + '<span>افزودن</span>';
    add.onclick = () => addInput.click();
    thumbs.appendChild(add);
    applyIcons(thumbs);
  }
  function editItem(it, editId) {
    if (!isMediaFile(it.file)) { toast('ویرایش فقط برای عکس/ویدیو'); return; }
    const mime = String(it.file.type || '').toLowerCase();
    if (!mime.startsWith('image/')) { toast('ویرایش تصویری فقط برای عکس‌ها'); return; }
    const refocus = () => { const b = document.querySelector('[data-edit-id="' + editId + '"]'); if (b) b.focus(); };
    openPhotoEditor(it.file, (blob, nm) => {
      try { URL.revokeObjectURL(it.url); } catch (e) {}
      it.file = new File([blob], nm || it.file.name || 'image.jpg', { type: blob.type || 'image/jpeg' });
      it.url = URL.createObjectURL(it.file); it.edited = true;
      renderStage(); renderThumbs(); toast('عکس ویرایش شد'); refocus();
    }, { startInCrop: true, onCancel: refocus });
  }
  function cleanup() {
    if (closed) return; closed = true;
    items.forEach((it) => { try { URL.revokeObjectURL(it.url); } catch (e) {} });
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('paste', onPaste);
    try { document.removeEventListener('click', closeMenuOutside); } catch (e) {}
    ov.remove();
  }
  function addFiles(list) {
    Array.from(list || []).forEach((f) => {
      if (!f) return;
      items.push({ id: 'sel-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), file: f, url: URL.createObjectURL(f), spoiler: !!prefs.spoiler, edited: false });
    });
    renderStage(); renderThumbs(); updateTitle();
  }
  addInput.onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  // drag & drop + paste onto the dialog
  ov.addEventListener('dragover', (e) => { e.preventDefault(); ov.classList.add('drag-over'); });
  ov.addEventListener('dragleave', () => ov.classList.remove('drag-over'));
  ov.addEventListener('drop', (e) => { e.preventDefault(); ov.classList.remove('drag-over'); if (uploading) return; addFiles(e.dataTransfer && e.dataTransfer.files); });
  const onPaste = (e) => {
    if (uploading) return;
    const dt = e.clipboardData; if (!dt) return;
    const fs = dt.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); return; }
    for (const item of (dt.items || [])) { if (item.type && item.type.indexOf('image/') === 0) { const f = item.getAsFile(); if (f) { e.preventDefault(); addFiles([f]); return; } } }
  };
  document.addEventListener('paste', onPaste);

  const onKey = (e) => {
    if (closed) return;
    if (document.querySelector('.pe-ov')) return; // nested editor owns Escape
    if (e.key === 'Escape') { e.preventDefault(); if (!menu.classList.contains('hidden')) { menu.classList.add('hidden'); return; } cleanup(); }
    else if (e.key === 'Enter' && !e.shiftKey && (e.target === captionEl)) { e.preventDefault(); sendBtn.click(); }
  };
  document.addEventListener('keydown', onKey, true);

  closeBtn.onclick = () => { if (uploading && currentXhr) { try { currentXhr.abort(); } catch (e) {} } cleanup(); };
  cancelBtn.onclick = () => { if (uploading && currentXhr) { try { currentXhr.abort(); } catch (e) {} toast('ارسال لغو شد'); } cleanup(); };
  ov.addEventListener('mousedown', (e) => { if (e.target === ov && !uploading) cleanup(); });
  const moreBtn = ov.querySelector('[data-act="menu"]');
  const positionMenu = () => {
    if (menu.classList.contains('hidden')) return;
    const r = moreBtn.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let x = r.left + r.width / 2 - mw / 2;
    x = Math.max(8, Math.min(x, window.innerWidth - mw - 8));
    let y = r.bottom + 6;
    if (y + mh > window.innerHeight - 8) y = Math.max(8, r.top - mh - 6);
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
  };
  moreBtn.onclick = (e) => { e.stopPropagation(); const opening = menu.classList.contains('hidden'); menu.classList.toggle('hidden'); moreBtn.setAttribute('aria-expanded', opening ? 'true' : 'false'); if (opening) positionMenu(); };
  window.addEventListener('resize', positionMenu);
  const closeMenuOutside = (e) => { if (!closed && !menu.contains(e.target) && !(e.target.closest && e.target.closest('[data-act="menu"]'))) { menu.classList.add('hidden'); moreBtn.setAttribute('aria-expanded', 'false'); } };
  document.addEventListener('click', closeMenuOutside);
  captionEl.addEventListener('input', () => { const len = (captionEl.value || '').length; countEl.textContent = faNum(len); countEl.classList.toggle('show', len > 820); });
  ov.querySelector('#attach-pv-emoji').onclick = () => { captionEl.value += '😊'; captionEl.dispatchEvent(new Event('input')); captionEl.focus(); };

  async function compressImage(file) {
    if (!prefs.compress) return file;
    if (typeof prepImage !== 'function') return file;
    return await new Promise((resolve) => { try { prepImage(file, (out) => resolve(out || file)); } catch (e) { resolve(file); } });
  }
  async function uploadOneWithProgress(file, name, onProgress) {
    return await new Promise((resolve, reject) => {
      const fd = new FormData(); fd.append('file', file, name || file.name || 'file');
      const xhr = new XMLHttpRequest(); currentXhr = xhr; xhr.open('POST', '/api/upload');
      if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
      xhr.upload.onprogress = (p) => { if (p.lengthComputable && onProgress) onProgress(p.loaded / p.total); };
      xhr.onload = () => { currentXhr = null; try { const d = JSON.parse(xhr.responseText || '{}'); if (!xhr.status || xhr.status >= 400 || !d.url) return reject(new Error(d.error || 'خطا در آپلود')); let u = String(d.url); const selfAbs = location.origin + '/uploads/'; if (u.startsWith(selfAbs)) u = u.slice(location.origin.length); resolve({ url: u, size: d.size || file.size, mime: d.mime, kind: d.kind, name: d.name || name }); } catch (e) { reject(new Error('پاسخ نامعتبر از سرور')); } };
      xhr.onerror = () => { currentXhr = null; reject(new Error('خطای شبکه در آپلود')); };
      xhr.onabort = () => { currentXhr = null; reject(new Error('لغو شد')); };
      xhr.send(fd);
    });
  }

  sendBtn.onclick = async () => {
    if (uploading || !items.length) return;
    if (!state.room) { toast('ابتدا یک گفتگو را باز کنید', 'error'); return; }
    uploading = true; sendBtn.disabled = true; menu.classList.add('hidden');
    progWrap.classList.remove('hidden');
    const caption = String(captionEl.value || '').trim();
    const total = items.length;
    const silent = !!prefs.silent, captionAbove = !!prefs.captionAbove;
    try {
      const mediaAll = items.every((it) => isMediaFile(it.file));
      const albumMode = prefs.album && total > 1 && mediaAll;
      const urls = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        progStatus.textContent = 'در حال آپلود ' + faCount(i + 1) + ' از ' + faCount(total) + '…';
        let file = it.file;
        const mime = String(file.type || '').toLowerCase();
        // "as file" (compress off) keeps original bytes; otherwise compress images.
        if (!prefs.compress) { /* original */ }
        else if (mime.startsWith('image/') && mime !== 'image/gif') file = await compressImage(file);
        const r = await uploadOneWithProgress(file, file.name || it.file.name, (p) => {
          progFill.style.width = Math.min(100, (((i + p) / total) * 100)) + '%';
        });
        urls.push(r.url);
        progFill.style.width = (((i + 1) / total) * 100) + '%';
        // remember kind per item for separate sends
        it._up = { url: r.url, mime: mime, name: it.file.name || file.name || 'file', size: file.size, kind: mime.startsWith('image/') ? (mime === 'image/gif' ? 'gif' : 'image') : mime.startsWith('video/') ? 'video' : 'file' };
      }
      progStatus.textContent = 'در حال ارسال…';
      if (albumMode && urls.length > 1) {
        doSend({ kind: 'album', album: urls.slice(0, 10), content: caption, spoiler: items.some((it) => it.spoiler), captionAbove, silent });
      } else {
        for (let i = 0; i < items.length; i++) {
          const it = items[i]; const up = it._up;
          // "send as file" => document (original quality) when compress is off
          const kind = (!prefs.compress && (up.kind === 'image' || up.kind === 'video' || up.kind === 'gif')) ? 'file' : up.kind;
          doSend({ kind, src: up.url, name: up.name, size: up.size, mime: up.mime, content: i === 0 ? caption : '', spoiler: !!it.spoiler, captionAbove, silent, asFile: !prefs.compress && kind === 'file' });
        }
      }
      progStatus.textContent = 'ارسال شد';
      cleanup();
    } catch (e) {
      uploading = false; sendBtn.disabled = false;
      progStatus.textContent = (e && e.message) || 'خطا در ارسال';
      toast((e && e.message) || 'خطا در ارسال', 'error');
    }
  };

  renderMenu(); syncMenu(); renderStage(); renderThumbs(); updateTitle();
  countEl.textContent = ''; countEl.classList.remove('show');
  setTimeout(() => { try { captionEl.focus(); } catch (e) {} }, 40);
}

/* -------- music / audio as player message -------- */
async function getAudioDuration(file) {
  return await new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const a = new Audio();
      a.preload = 'metadata';
      a.src = url;
      const done = (v) => { try { URL.revokeObjectURL(url); } catch (e) {} resolve(v); };
      a.onloadedmetadata = () => { done(isFinite(a.duration) ? a.duration : 0); };
      a.onerror = () => done(0);
      setTimeout(() => done(isFinite(a.duration) ? a.duration : 0), 3000);
    } catch (e) { resolve(0); }
  });
}
async function sendMusicFile(file) {
  if (!file) return;
  const dur = await getAudioDuration(file);
  const name = file.name || 'music';
  const wrap = addUploadBubble('file', file, name);
  const fd = new FormData(); fd.append('file', file, name);
  const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload');
  if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
  xhr.upload.onprogress = (p) => { if (p.lengthComputable) uploadPct(wrap, p.loaded / p.total * 100); };
  xhr.onload = () => {
    try {
      const d = JSON.parse(xhr.responseText || '{}');
      if (!d.url) { uploadFail(wrap); toast(d.error || 'خطا در آپلود', 'error'); return; }
      dropUploadBubble(wrap, false);
      const url = String(d.url);
      doSend({ kind: 'audio', src: url, name, size: file.size, duration: dur || undefined, mime: file.type || 'audio/mpeg', content: '' });
    } catch (e) { uploadFail(wrap); toast('خطا در آپلود', 'error'); }
  };
  xhr.onerror = () => { uploadFail(wrap); toast('خطای شبکه در آپلود', 'error'); };
  xhr.onabort = () => { dropUploadBubble(wrap, false); toast('ارسال لغو شد'); };
  if (wrap && wrap._ring) wrap._ring._x && (wrap._ring._x.onclick = (e) => { e.stopPropagation(); try { xhr.abort(); } catch (e2) {} });
  xhr.send(fd);
}

/* -------- location -------- */
function handleLocationShare() {
  if (window.VXMapOpenPicker) {
    window.VXMapOpenPicker({
      onPick: function (p) {
        doSend({ kind: 'location', lat: p.lat, lng: p.lon, label: p.label || '' });
      },
    });
    return;
  }
  if (!navigator.geolocation) { toast('موقعیت‌یابی در این مرورگر پشتیبانی نمی‌شود.', 'error'); return; }
  toast('در حال دریافت موقعیت...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      doSend({ kind: 'location', lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), label: 'موقعیت من' });
    },
    (err) => {
      if (err && err.code === 1) toast('دسترسی به موقعیت رد شد. برای ارسال موقعیت، اجازهٔ دسترسی به موقعیت مکانی را در تنظیمات مرورگر فعال کنید.', 'error');
      else if (err && err.code === 2) toast('موقعیت در دسترس نیست. لطفاً GPS یا خدمات مکانی را بررسی کنید.', 'error');
      else if (err && err.code === 3) toast('دریافت موقعیت زمان‌بر شد. دوباره تلاش کنید.', 'error');
      else toast('خطا در دریافت موقعیت.', 'error');
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
  );
}

/* -------- contact -------- */
function handleContactShare() {
  const contacts = getContacts();
  const keys = Object.keys(contacts || {});
  if (!keys.length) { toast('مخاطبی برای ارسال یافت نشد.', 'error'); return; }
  const ov = document.createElement('div');
  ov.className = 'modal-ov open';
  ov.style.zIndex = 'var(--z-modal)';
  const rows = keys.slice(0, 100).map((k) => {
    const c = contacts[k];
    const name = (typeof c === 'string') ? c : (c && (c.displayName || c.name)) || k;
    const sub = (typeof c === 'object' && c && c.username) ? ('@' + c.username) : ('@' + k);
    return '<button type="button" class="contact-pick-item" data-u="' + esc(k) + '"><span class="av xs">' + esc(initial(name)) + '</span><span class="contact-pick-body"><span class="contact-pick-name">' + esc(name) + '</span><span class="contact-pick-sub">' + esc(sub) + '</span></span></button>';
  }).join('');
  ov.innerHTML = '<div class="modal contact-pick-modal" role="dialog" aria-modal="true" aria-label="ارسال مخاطب">'
    + '<div class="modal-head"><b>انتخاب مخاطب</b><button type="button" class="icon-btn" data-act="close" aria-label="بستن">' + ic('x') + '</button></div>'
    + '<div class="modal-body"><div class="contact-pick-list">' + rows + '</div></div>'
    + '</div>';
  document.body.appendChild(ov);
  applyIcons(ov);
  const close = () => ov.remove();
  ov.querySelector('[data-act="close"]').onclick = close;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  ov.querySelectorAll('.contact-pick-item').forEach((btn) => {
    btn.onclick = () => {
      const u = btn.dataset.u;
      const c = contacts[u];
      const name = (typeof c === 'string') ? c : (c && (c.displayName || c.name)) || u;
      const contact = { username: u, name: String(name) };
      doSend({ kind: 'contact', contact, content: String(name) });
      close();
    };
  });
  const first = ov.querySelector('.contact-pick-item');
  if (first) { try { first.focus(); } catch (e) {} }
}

/* -------- legacy helpers kept for compatibility -------- */
function renderAttachPreview() { /* replaced by preview modal flow */ }
function sendAttachSelection() { /* replaced by preview modal flow */ }
function uploadOne(file, name) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file, name || file.name || 'file');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
    xhr.onload = () => {
      try {
        const d = JSON.parse(xhr.responseText || '{}');
        if (!d.url) return reject(new Error(d.error || 'خطا در آپلود'));
        let u = String(d.url);
        const selfAbs = location.origin + '/uploads/';
        if (u.startsWith(selfAbs)) u = u.slice(location.origin.length);
        resolve({ url: u, size: d.size || file.size, raw: d.url });
      } catch (e) { reject(new Error('پاسخ نامعتبر از سرور')); }
    };
    xhr.onerror = () => reject(new Error('خطای شبکه'));
    xhr.onabort = () => reject(new Error('لغو شد'));
    xhr.send(fd);
  });
}
async function sendAttachCollage() { /* replaced */ }

function openEmojiPop() {
  const pop = emojiPopEl(); if (!pop) return;
  buildEmojiPopContent(pop);
  pop.classList.remove('hidden');
  pop.classList.toggle('mobile', isMobile());
  if (isMobile()) {
    var ta = $('composer-input');
    if (ta) ta.setAttribute('readonly', 'readonly');
  }
  renderEmojiPanelTab(pop);
}
function toggleEmojiPop() {
  const pop = emojiPopEl(); if (!pop) return;
  if (emojiPopOpen()) { closeEmojiPop(); return; }
  openEmojiPop();
}
$('composer-emoji').onclick = (e) => { e.stopPropagation(); e.preventDefault(); toggleEmojiPop(); };

/* Formatting toolbar for a text selection in the composer. */
(function initFmtToolbar() {
  const ta = $('composer-input');
  if (!ta) return;
  const bar = document.createElement('div');
  bar.id = 'fmt-toolbar';
  bar.className = 'fmt-toolbar hidden';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'قالب‌بندی متن');
  const items = [['bold', 'B'], ['italic', 'I'], ['underline', 'U'], ['strike', 'S'], ['mono', '{}'], ['link', '🔗']];
  bar.innerHTML = items.map(([k, l]) => '<button type="button" data-fmt="' + k + '" aria-label="' + k + '">' + l + '</button>').join('');
  document.body.appendChild(bar);
  let saved = { start: 0, end: 0 };
  const hide = () => bar.classList.add('hidden');
  const show = () => {
    if (document.activeElement !== ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd;
    if (s === e) { hide(); return; }
    saved = { start: s, end: e };
    const r = ta.getBoundingClientRect();
    bar.style.left = Math.max(8, r.left + 8) + 'px';
    bar.style.top = Math.max(8, r.top - 48) + 'px';
    bar.classList.remove('hidden');
  };
  bar.querySelectorAll('button').forEach((b) => {
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    b.onclick = () => {
      const marks = { bold: ['**', '**'], italic: ['_', '_'], underline: ['__', '__'], strike: ['~~', '~~'], mono: ['`', '`'], link: ['[', '](https://)'] };
      const [a, z] = marks[b.dataset.fmt] || ['', ''];
      const v = ta.value, { start, end } = saved;
      ta.value = v.slice(0, start) + a + v.slice(start, end) + z + v.slice(end);
      ta.focus();
      ta.setSelectionRange(start + a.length, end + a.length);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      hide();
    };
  });
  ta.addEventListener('select', show);
  ta.addEventListener('keyup', () => { if (ta.selectionStart !== ta.selectionEnd) show(); else hide(); });
  ta.addEventListener('blur', () => setTimeout(hide, 150));
  window.addEventListener('resize', () => { if (!bar.classList.contains('hidden')) show(); });
})();
document.addEventListener('click', (e) => {
  const pop = emojiPopEl();
  if (!pop || pop.classList.contains('hidden') || emojiPinned()) return;
  if (!pop.contains(e.target) && !($('composer-emoji') && $('composer-emoji').contains(e.target))) closeEmojiPop();
});
// attach menu: outside click, backdrop, inputs, triggers
(function initAttachWiring(){
  const bd = $('attach-backdrop');
  const closeOnBackdrop = (e) => { if (e) e.stopPropagation(); if (attachPopOpen()) closeAttachPop(); };
  if (bd) {
    bd.addEventListener('click', closeOnBackdrop);
    bd.addEventListener('pointerdown', closeOnBackdrop);
  }
  document.addEventListener('click', (e) => {
    const pop = attachPopEl();
    if (!pop || pop.classList.contains('hidden') || !pop.classList.contains('open')) return;
    if (document.querySelector('.ve-pop, .modal-ov.open')) return;
    if (pop.contains(e.target) || (bd && bd.contains(e.target))) return;
    const btn = $('composer-attach');
    if (btn && btn.contains(e.target)) return;
    closeAttachPop();
  });
  if (!$('gallery-input')) {
    const gi = document.createElement('input'); gi.type='file'; gi.id='gallery-input'; gi.className='hidden'; gi.accept='image/*,video/*'; gi.multiple=true;
    gi.onchange = (e) => { handleAttachFiles(e.target.files, 'gallery'); };
    document.body.appendChild(gi);
  }
  if (!$('music-input')) {
    const mi = document.createElement('input'); mi.type='file'; mi.id='music-input'; mi.className='hidden'; mi.accept='audio/*';
    mi.onchange = (e) => { handleAttachFiles(e.target.files, 'music'); };
    document.body.appendChild(mi);
  }
  if (!$('camera-input')) {
    const ci = document.createElement('input'); ci.type='file'; ci.id='camera-input'; ci.className='hidden'; ci.accept='image/*'; ci.setAttribute('capture', 'environment');
    ci.onchange = (e) => { handleAttachFiles(e.target.files, 'gallery'); };
    document.body.appendChild(ci);
  }
})();

function renderEmojiGrid(grid, emojis) {
  grid.innerHTML = '';
  emojis.forEach((e) => {
    const s = document.createElement('span');
    s.className = 'emoji-item';
    s.textContent = e;
    s.setAttribute('role', 'button');
    s.setAttribute('tabindex', '0');
    grid.appendChild(s);
  });
}
$('composer-attach').onclick = (e) => { e.stopPropagation(); e.preventDefault(); toggleAttachPop(); };
$('file-input').onchange = (e) => { handleAttachFiles(e.target.files, 'file'); };
/* ====== VOICE RECORDING — inline composer system ====== */
const VO = { state: 'idle', recorder: null, stream: null, analyser: null, ac: null, timer: null, waveTimer: null, chunks: [], wave: [], waveEl: null, start: 0, startXY: [0, 0], cancel: false, locked: false, paused: false, pauseTime: 0, blob: null, dur: 0, finWave: null, abort: false, maxDur: 300, warnAt: 270 };
function getMime() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4', 'audio/mpeg'];
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  for (const t of types) { try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) {} }
  return 'audio/webm';
}
function haptic(ms) { try { navigator.vibrate(ms || 30); } catch (e) {} }
function recFmt(s) { const m = Math.floor(s / 60); const sec = Math.floor(s % 60); return m + ':' + String(sec).padStart(2, '0'); }
function downsampleWave(arr, n) {
  n = n || 46; if (!arr || !arr.length) return null;
  const out = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * arr.length / n);
    const to = Math.max(from + 1, Math.floor((i + 1) * arr.length / n));
    let peak = 0;
    for (let j = from; j < to; j++) { const v = arr[j]; if (v > peak) peak = v; }
    out.push(Math.max(0.1, Math.min(1, peak)));
  }
  return out;
}

function composerEl() { return $('composer'); }
function setComposerMode(mode) {
  const c = composerEl();
  if (!c) return;
  c.classList.remove('rec-mode', 'locked-mode', 'rec-canceling');
  const ri = $('rec-inline');
  if (mode === 'recording' || mode === 'locked') {
    c.classList.add(mode === 'locked' ? 'locked-mode' : 'rec-mode');
    if (ri) { ri.classList.remove('hidden'); ri.style.display = ''; }
  } else {
    if (ri) { ri.classList.add('hidden'); ri.style.display = ''; }
  }
}

function drawRecWave(amp) {
  VO.wave.push(Math.max(0, Math.min(1, amp || 0)));
  if (VO.wave.length > 40) VO.wave.shift();
  VO.waveEl = $('rec-inline-wave');
  if (!VO.waveEl) return;
  VO.waveEl.innerHTML = VO.wave.map((h) => '<i style="height:' + Math.max(4, Math.round(h * 100)) + '%"></i>').join('');
}

function startRecTimer() {
  function tick() {
    if (VO.state === 'idle') return;
    if (!VO.paused) {
      const elapsed = (Date.now() - VO.start) / 1000;
      const t = $('rec-inline-time');
      if (t) t.textContent = recFmt(elapsed);
      if (elapsed >= VO.maxDur) { haptic(200); recStop(); return; }
      if (elapsed >= VO.warnAt && Math.floor(elapsed) % 10 === 0) haptic(50);
    }
    VO.timer = setTimeout(tick, 200);
  }
  tick();
}
function stopRecTimer() { if (VO.timer) { clearTimeout(VO.timer); VO.timer = null; } }

function cleanupRec() {
  stopRecTimer();
  if (VO.waveTimer) { cancelAnimationFrame(VO.waveTimer); VO.waveTimer = null; }
  if (VO.analyser) { try { VO.analyser.disconnect(); } catch (e) {} VO.analyser = null; }
  if (VO.ac) { try { VO.ac.close(); } catch (e) {} VO.ac = null; }
  if (VO.stream) { VO.stream.getTracks().forEach((t) => t.stop()); VO.stream = null; }
  if (VO.recorder) { try { VO.recorder.ondataavailable = null; VO.recorder.onstop = null; } catch (e) {} VO.recorder = null; }
  VO.chunks = []; VO.wave = []; VO.waveEl = null; VO.cancel = false; VO.locked = false; VO.paused = false; VO.pauseTime = 0; VO.abort = false;
  VO.state = 'idle';
  $('composer-mic').classList.remove('recording');
  setComposerMode('idle');
  const wv = $('rec-inline-wave'); if (wv) wv.innerHTML = '';
  const tm = $('rec-inline-time'); if (tm) tm.textContent = '0:00';
  const ps = $('rec-inline-pause'); if (ps) { ps.classList.add('hidden'); ps.classList.remove('paused'); }
}
function showRecRecording() {
  setComposerMode('recording');
  luc();
}
function showRecLocked() {
  VO.state = 'locked';
  setComposerMode('locked');
  const ps = $('rec-inline-pause'); if (ps) { ps.classList.remove('hidden'); ps.classList.remove('paused'); }
  luc();
}
function recPause() {
  if (VO.state !== 'locked') return;
  if (!VO.paused) {
    VO.recorder.pause();
    VO.paused = true;
    VO.pauseTime = Date.now();
    haptic(30);
    const ps = $('rec-inline-pause'); if (ps) ps.classList.add('paused');
  } else {
    VO.recorder.resume();
    VO.paused = false;
    VO.start += (Date.now() - VO.pauseTime);
    haptic(30);
    const ps = $('rec-inline-pause'); if (ps) ps.classList.remove('paused');
  }
}
function recStop() {
  if (VO.recorder && VO.recorder.state !== 'inactive') { try { VO.recorder.stop(); } catch (e) {} }
  else cleanupRec();
}
function onRecStop() {
  const canceled = VO.cancel;
  const wave = VO.wave.slice();
  const recType = VO.recorder ? String(VO.recorder.mimeType || getMime()).split(';')[0].trim() : getMime().split(';')[0].trim();
  const blob = new Blob(VO.chunks, { type: recType });
  const dur = (Date.now() - VO.start) / 1000;
  cleanupRec();
  if (!blob.size || canceled) { if (canceled) toast('ضبط لغو شد'); return; }
  if (dur < 0.5) { toast('ضبط خیلی کوتاه بود'); return; }
  sendVoice(blob, dur, downsampleWave(wave, 46));
}

async function sendVoice(blob, dur, w) {
  if (!blob || !blob.size) { toast('ضبط خالی بود'); return; }
  const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
  const placeholder = addVoicePlaceholder();
  const fd = new FormData(); fd.append('file', blob, 'voice.' + ext);
  const bar = $('upload-bar'); bar.classList.remove('hidden'); $('upload-fill').style.width = '0%';
  const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/upload');
  if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
  xhr.upload.onprogress = (p) => { if (p.lengthComputable) { const pct = Math.round((p.loaded / p.total) * 100); $('upload-fill').style.width = pct + '%'; updateVoiceProgress(placeholder, pct); } };
  xhr.onload = () => {
    bar.classList.add('hidden'); $('upload-fill').style.width = '0%';
    try {
      const d = JSON.parse(xhr.responseText);
      if (!d.url) { showVoiceFailed(placeholder, blob, dur, w); toast(d.error || 'ارسال ویس نشد'); return; }
      removeVoicePlaceholder(placeholder);
      doSend({ kind: 'voice', src: d.url, duration: dur, wave: (Array.isArray(w) && w.length) ? w : undefined, content: '' });
    } catch (e) { showVoiceFailed(placeholder, blob, dur, w); toast('خطا در ارسال پیام صوتی'); }
  };
  xhr.onerror = () => { bar.classList.add('hidden'); $('upload-fill').style.width = '0%'; showVoiceFailed(placeholder, blob, dur, w); };
  xhr.send(fd);
}
function addVoicePlaceholder() {
  const msgs = $('messages');
  const wrap = document.createElement('div');
  wrap.className = 'msg mine voice-sending';
  wrap.dataset.tempId = 'v' + Date.now();
  wrap.innerHTML = ''
    + '<div class="bubble"><div class="msg-body"><div class="voice-cap voice-loading">'
    + '<div class="voice-play" style="pointer-events:none">' + ic('loader') + '</div>'
    + '<div class="voice-wave sending-wave">' + Array.from({length:30}, (_,i) => '<i style="animation-delay:' + (i * 50) + 'ms;height:20%"></i>').join('') + '</div>'
    + '<span class="voice-time">...</span>'
    + '</div></div>'
    + '<div class="msg-meta"><span class="msg-time">' + ic('loader') + ' در حال ارسال...</span></div></div>';
  msgs.appendChild(wrap);
  scrollBottom();
  return wrap;
}
function removeVoicePlaceholder(el) { if (el && el.parentNode) el.remove(); }
function updateVoiceProgress(el, pct) {
  if (!el) return;
  const meta = el.querySelector('.msg-meta .msg-time');
  if (meta) meta.innerHTML = ic('loader') + ' ' + pct + '%...';
}
function showVoiceFailed(el, blob, dur, w) {
  removeVoicePlaceholder(el);
  const msgs = $('messages');
  const wrap = document.createElement('div');
  wrap.className = 'msg mine voice-failed';
  wrap.innerHTML = ''
    + '<div class="bubble"><div class="msg-body"><div class="voice-cap voice-error">'
    + '<button class="voice-play" title="ارسال مجدد" aria-label="ارسال مجدد پیام صوتی">' + ic('refresh-cw') + '</button>'
    + '<span class="voice-time">خطا</span></div></div>'
    + '<div class="msg-meta"><span class="msg-time" style="color:var(--danger)">ارسال ناموفق</span></div></div>';
  msgs.appendChild(wrap);
  scrollBottom();
  wrap.querySelector('.voice-play').onclick = () => { wrap.remove(); sendVoice(blob, dur, w); };
  luc();
}

async function startRecording() {
  if (VO.state !== 'idle') return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('مرورگر شما ضبط صدا را پشتیبانی نمی‌کند'); return; }
  try {
    VO.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) { toast('دسترسی به میکروفون داده نشد'); return; }
  if (VO.abort) { VO.stream.getTracks().forEach((t) => t.stop()); VO.stream = null; VO.abort = false; return; }
  VO.state = 'recording';
  VO.chunks = []; VO.wave = []; VO.waveEl = null; VO.finWave = null; VO.cancel = false; VO.locked = false; VO.paused = false;
  VO.recorder = new MediaRecorder(VO.stream, { mimeType: getMime() });
  VO.recorder.ondataavailable = (e) => { if (e.data.size) VO.chunks.push(e.data); };
  VO.recorder.onstop = onRecStop;
  VO.recorder.start();
  VO.start = Date.now();
  $('composer-mic').classList.add('recording');
  showRecRecording();
  startRecTimer();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    VO.ac = new AC();
    const srcNode = VO.ac.createMediaStreamSource(VO.stream);
    VO.analyser = VO.ac.createAnalyser();
    VO.analyser.fftSize = 256;
    srcNode.connect(VO.analyser);
    const data = new Uint8Array(VO.analyser.frequencyBinCount);
    const waveTick = () => {
      if (!VO.analyser) return;
      VO.analyser.getByteTimeDomainData(data);
      let mn = 1, mx = -1;
      for (const v of data) { const x = v / 128 - 1; if (x < mn) mn = x; if (x > mx) mx = x; }
      const amp = Math.min(1, (mx - mn) / 2 * 3.2);
      drawRecWave(amp);
      VO.waveTimer = requestAnimationFrame(waveTick);
    };
    waveTick();
  }
}
function recInit() {
  let pressed = false;
  $('composer-mic').addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pressed = true;
    VO.startXY = [e.clientX, e.clientY];
    VO.cancel = false;
    VO.abort = false;
    startRecording();
  });
  $('rec-inline-del').addEventListener('click', () => { VO.cancel = true; recStop(); });
  $('rec-inline-send').addEventListener('click', () => { if (VO.state !== 'idle') recStop(); });
  $('rec-inline-pause').addEventListener('click', () => recPause());
  window.addEventListener('pointermove', (e) => {
    if (VO.state !== 'recording' || !pressed) return;
    const dx = e.clientX - VO.startXY[0], dy = e.clientY - VO.startXY[1];
    const canceling = dx < -60;
    const locking = dy < -60 && !canceling;
    if (canceling !== VO.cancel) {
      VO.cancel = canceling;
      const c = composerEl();
      if (c) c.classList.toggle('rec-canceling', canceling);
    }
    if (locking && !VO.locked) {
      VO.locked = true;
      pressed = false;
      haptic(60);
      showRecLocked();
    }
  });
  window.addEventListener('pointerup', () => {
    if (VO.state === 'recording' && pressed && !VO.locked) {
      recStop();
    } else if (VO.state === 'idle' && pressed) {
      VO.abort = true;
    }
    pressed = false;
    const c = composerEl(); if (c) c.classList.remove('rec-canceling');
  });
  window.addEventListener('pointercancel', () => {
    if (VO.state === 'recording') { VO.cancel = true; recStop(); }
    pressed = false;
    const c = composerEl(); if (c) c.classList.remove('rec-canceling');
  });
}
recInit();

  $('composer-sticker').onclick = () => { setEmojiPanelTab('sticker'); toggleEmojiPop(); };
function cancelReply() {
  const bar = $('reply-bar');
  if (!bar) return;
  if (bar.classList.contains('hidden')) { state.replyTo = null; return; }
  bar.classList.add('closing');
  setTimeout(() => { bar.classList.remove('closing'); setReply(null); }, 170);
}
function setReply(m) {
  state.replyTo = m;
  const bar = $('reply-bar'); if (!bar) return;
  bar.classList.remove('closing');
  bar.innerHTML = '';
  if (!m) { bar.classList.add('hidden'); return; }
  const sender = msgSenderName(m);
  const label = previewText(m) || 'پیام';
  const s = document.createElement('div'); s.className = 'rp-ico'; s.innerHTML = ic('reply');
  const b = document.createElement('div'); b.className = 'rp-body';
  const nm = document.createElement('div'); nm.className = 'rp-name'; nm.textContent = sender;
  const tx = document.createElement('div'); tx.className = 'rp-txt'; tx.textContent = label;
  b.appendChild(nm); b.appendChild(tx);
  const x = document.createElement('button'); x.type = 'button'; x.className = 'rp-x icon-btn';
  x.title = 'لغو پاسخ'; x.setAttribute('aria-label', 'لغو پاسخ'); x.innerHTML = ic('x');
  x.onclick = (ev) => { ev.stopPropagation(); cancelReply(); };
  bar.appendChild(s); bar.appendChild(b); bar.appendChild(x);
  bar.classList.remove('hidden');
  applyIcons(bar);
  const inp = $('composer-input'); if (inp) inp.focus();
}
$('messages').addEventListener('click', (e) => { const a = e.target.closest('.msg-action'); if (a) { /* handled inline */ } });
/* Mobile: تپ روی پیام → باز کردن منوی پیام (بخش‌های تعاملی/چندرسانه‌ای رفتار خودشان را دارند) */
let _tapPtr = null;
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#messages .msg')) _tapPtr = { x: e.clientX, y: e.clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('pointercancel', () => { _tapPtr = null; }, { passive: true });
/* نگه‌داشتن انگشت روی عکس در چت ⇒ منوی پیام (پاسخ/فوروارد/ویرایش/دانلود) */
let _imgLp = null;
$('messages').addEventListener('pointerdown', (e) => {
  const tg = e.target.closest('img');
  if (!tg || tg.classList.contains('sticker')) return;
  const msgEl = e.target.closest('.msg');
  if (!msgEl || !msgEl.dataset.id) return;
  const m = (state.rooms[state.room] || {}).messages.find((x) => x.id === msgEl.dataset.id);
  if (!m) return;
  const startX = e.clientX, startY = e.clientY;
  _imgLp = { m: m, msgEl: msgEl, done: false };
  const timer = setTimeout(() => {
    if (!_imgLp) return;
    _imgLp.done = true;
    _imgLp = null;
    window.__vxImgLp = true;
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) {} }
    openMsgCtx(m, msgEl.querySelector('.bubble') || msgEl, { x: startX, y: startY });
  }, 420);
  const cancel = () => { clearTimeout(timer); if (_imgLp && _imgLp.m === m) _imgLp = null; };
  const mv = (ev) => {
    if (!_imgLp) return;
    if (Math.abs(ev.clientX - startX) > 10 || Math.abs(ev.clientY - startY) > 10) { cancel(); document.removeEventListener('pointermove', mv); }
  };
  document.addEventListener('pointermove', mv, { passive: true });
  document.addEventListener('pointerup', function up() { cancel(); document.removeEventListener('pointerup', up); }, { once: true });
  document.addEventListener('pointercancel', function pc() { cancel(); document.removeEventListener('pointercancel', pc); }, { once: true });
}, { passive: true });
/* اگر نگه‌داشتن انگشت منو را باز کرد، کلیک بعدی روی عکس نباید نمایش‌گر را باز کند */
document.addEventListener('click', (e) => {
  if (window.__vxImgLp) { window.__vxImgLp = false; e.preventDefault(); e.stopPropagation(); }
}, true);
$('messages').addEventListener('click', (e) => {
  if (!isMobile() || _selectMode) return;
  if (e.target.closest('a, button, input, textarea, select, .reac, .reply-ref, .msg-actions, .emoji-pop, .react-pop, .vx-menu, .vx-menu-scrim, video, audio')) return;
  const tg = e.target.closest('img');
  if (tg && !tg.classList.contains('sticker')) return;
  const msgEl = e.target.closest('.msg');
  if (!msgEl || !msgEl.dataset.id) return;
  const m = (state.rooms[state.room] || {}).messages.find((x) => x.id === msgEl.dataset.id);
  if (!m) return;
  const fxUntil = Number(window.__emojiFxSuppressCtxUntil || 0);
  if (fxUntil && Date.now() < fxUntil && window.VXEmojiFx && window.VXEmojiFx.isSingleEmojiMessage(m)) return;
  const tp = _tapPtr; _tapPtr = null;
  if (tp && (Date.now() - tp.t) < 850 && (Math.abs(e.clientX - tp.x) > 10 || Math.abs(e.clientY - tp.y) > 10)) return;
  e.preventDefault(); e.stopPropagation();
  openMsgCtx(m, msgEl.querySelector('.bubble') || msgEl, { x: e.clientX, y: e.clientY });
});
document.addEventListener('touchstart', lpStart, { passive: true });
document.addEventListener('touchmove', lpMove, { passive: false });
document.addEventListener('touchend', lpEnd, { passive: true });
document.addEventListener('touchcancel', lpEnd, { passive: true });
const _reactSeq = new Map();
function closeReactionPicker() { const p = document.querySelector('.react-pop'); if (p) { if (p._esc) document.removeEventListener('keydown', p._esc); p.remove(); } }
function openReactionPicker(m, anchor) {
  closeReactionPicker();
  const pop = document.createElement('div');
  pop.className = 'react-pop';
  pop.setAttribute('role', 'toolbar');
  pop.setAttribute('aria-label', 'Reactions');
  const rs = (m.reactions && typeof m.reactions === 'object' && !Array.isArray(m.reactions)) ? m.reactions : {};
  let mine = '';
  for (const ek in rs) { if ((Array.isArray(rs[ek]) ? rs[ek] : []).includes((state.me || {}).username)) { mine = ek; break; } }
  REACTIONS.forEach((em) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rp-btn' + (em === mine ? ' me' : '');
    b.textContent = em;
    const label = REACTION_LABELS[em] || em;
    b.setAttribute('aria-label', 'React with ' + label);
    b.setAttribute('title', label);
    b.onclick = (e) => { e.stopPropagation(); toggleReaction(m.id, em, m.roomId || state.room, m); closeReactionPicker(); };
    pop.appendChild(b);
  });
  pop._esc = (e) => { if (e.key === 'Escape') closeReactionPicker(); };
  document.addEventListener('keydown', pop._esc);
  document.body.appendChild(pop);
  if (isMobile()) {
    pop.classList.add('mobile');
  } else if (anchor) {
    const r = anchor.getBoundingClientRect();
    const mw = pop.offsetWidth || 260, mh = pop.offsetHeight || 46;
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8)) + 'px';
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 6;
    pop.style.top = Math.max(8, top) + 'px';
  }
  setTimeout(() => { const f = pop.querySelector('.rp-btn'); if (f) f.focus(); }, 30);
  setTimeout(() => document.addEventListener('click', function h(e) { if (!pop.contains(e.target)) { document.removeEventListener('click', h); closeReactionPicker(); } }), 50);
}
function applyReactionLocalMap(oldMap, emoji, me, cap) {
  cap = Math.max(1, Number(cap) || 1);
  const map = {};
  const mine = [];
  for (const [ek, arr] of Object.entries(oldMap || {})) {
    const list = Array.isArray(arr) ? arr : [];
    const cleaned = list.filter((x) => x !== me);
    if (cleaned.length) map[ek] = cleaned;
    if (list.includes(me)) mine.push(ek);
  }
  if (mine.includes(emoji)) {
    /* فقط همین واکنش برداشته می‌شود؛ واکنش‌های دیگرِ همین کاربر می‌مانند. */
    for (const k of mine) if (k !== emoji) map[k] = [...(map[k] || []), me];
    return map;
  }
  const keep = cap > 1 ? mine.slice(-(cap - 1)) : [];
  for (const k of keep) map[k] = [...(map[k] || []), me];
  map[emoji] = [...(map[emoji] || []), me];
  return map;
}
/* سقف‌های عددی فقط از me.entitlements خوانده می‌شوند؛ عدد پیش‌فرض تنها برای
   حالت آفلاین/کش کهنه است و همان سقف سطح رایگان است. */
function entMax(key, dflt) {
  const e = (state.me && state.me.entitlements) || {};
  return Math.max(1, Number(e[key]) || dflt);
}
function myReactionMax() { return entMax('reactionsPerMsg', 1); }
// آیا واکنش «افزوده» می‌شود یا «برداشته»؟
function reactionWillAdd(id, roomId, emoji, me) {
  const arrRoom = state.rooms[roomId];
  const t = (arrRoom ? arrRoom.messages.find((x) => x.id === id) : null) || { reactions: {} };
  const oldMap = (t.reactions && typeof t.reactions === 'object' && !Array.isArray(t.reactions)) ? t.reactions : {};
  const users = (Array.isArray(oldMap[emoji]) ? oldMap[emoji] : oldMap[emoji] ? [oldMap[emoji]] : []);
  return !users.includes(me);
}
async function toggleReaction(id, em, rid, m) {
  const roomId = rid || (m && m.roomId) || state.room;
  const target = m || ((state.rooms[roomId] || {}).messages || []).find((x) => x.id === id) || { id, roomId };
  const me = (state.me || {}).username;
  const oldMap = (target.reactions && typeof target.reactions === 'object' && !Array.isArray(target.reactions)) ? target.reactions : {};
  const seq = (_reactSeq.get(id) || 0) + 1;
  _reactSeq.set(id, seq);
  const optimistic = applyReactionLocalMap(oldMap, em, me, myReactionMax());
  target.reactions = optimistic;
  syncMessageReactions(id, roomId, optimistic);
  // افکت فقط هنگام افزودن واکنش نمایش داده می‌شود؛ هنگام برداشتن نه
  if (reactionWillAdd(id, roomId, em, me)) reactionBurst(id, em);
  try {
    const resp = await api('/api/reactions', { method: 'POST', body: JSON.stringify({ msgId: id, emoji: em, roomId }) });
    const d = await resp.json().catch(() => ({}));
    if (seq !== _reactSeq.get(id)) return;
    if (d.reactions) {
      const stored = ((state.rooms[roomId] || {}).messages || []).find((x) => x.id === id);
      if (stored) stored.reactions = d.reactions;
      updateMessage({ id, roomId, message: { reactions: d.reactions } });
    } else if (resp.status >= 400) {
      throw new Error(d.error || 'react failed');
    }
  } catch (e) {
    if (seq !== _reactSeq.get(id)) return;
    target.reactions = oldMap;
    const stored = ((state.rooms[roomId] || {}).messages || []).find((x) => x.id === id);
    if (stored) stored.reactions = oldMap;
    updateMessage({ id, roomId, message: { reactions: oldMap } });
    toast('واکنش ثبت نشد');
  }
}
function syncMessageReactions(id, roomId, map) {
  const arr = state.rooms[roomId];
  if (arr) { const m2 = arr.messages.find((x) => x.id === id); if (m2) m2.reactions = map; }
  updateMessage({ id, roomId, message: { reactions: map } });
}
let _reactsSheetEl = null;
function closeReactionsSheet() {
  if (_reactsSheetEl) {
    if (_reactsSheetEl.esc) document.removeEventListener('keydown', _reactsSheetEl.esc);
    _reactsSheetEl.ov.remove(); _reactsSheetEl.sheet.remove();
    _reactsSheetEl = null;
  }
}
function showReactionsSheet(m, emoji) {
  if (!m || !emoji) return;
  closeReactionsSheet();
  const ov = document.createElement('div'); ov.className = 'reacts-overlay';
  const sheet = document.createElement('div'); sheet.className = 'reacts-sheet';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Reactions');
  sheet.innerHTML = '<div class="rs-head"><span class="rs-emoji">' + esc(emoji) + '</span><span class="rs-title">واکنش‌ها</span><button type="button" class="icon-btn" data-rs-close aria-label="بستن لیست واکنش‌ها">' + ic('x') + '</button></div><div class="rs-list"><div class="rs-empty">در حال بارگذاری…</div></div>';
  applyIcons(sheet);
  sheet.querySelector('[data-rs-close]').onclick = closeReactionsSheet;
  ov.onclick = closeReactionsSheet;
  const escFn = (e) => { if (e.key === 'Escape') closeReactionsSheet(); };
  document.addEventListener('keydown', escFn);
  document.body.appendChild(ov); document.body.appendChild(sheet);
  _reactsSheetEl = { ov, sheet, esc: escFn };
  const listEl = sheet.querySelector('.rs-list');
  const roomId = m.roomId || state.room;
  api('/api/reactions/' + encodeURIComponent(m.id) + '?roomId=' + encodeURIComponent(roomId))
    .then((r) => r.json())
    .then((d) => {
      const users = (d.reactions && d.reactions[emoji]) ? d.reactions[emoji] : [];
      if (!users.length) { listEl.innerHTML = '<div class="rs-empty">هنوز واکنشی نیست</div>'; return; }
      listEl.innerHTML = '';
      users.forEach((u) => {
        const row = document.createElement('div'); row.className = 'rs-user';
        const av = avatarEl({ displayName: u.displayName || u.username, avatar: u.avatar || null }, 'xs');
        row.innerHTML = '<div class="rs-av">' + av.outerHTML + '</div><div class="rs-name">' + esc(u.displayName || u.username) + '</div><div class="rs-un">@' + esc(u.username) + '</div>';
        listEl.appendChild(row);
      });
    })
    .catch(() => { listEl.innerHTML = '<div class="rs-empty">خطا در دریافت لیست</div>'; });
}
async function votePoll(id, opt, rid) { await api('/api/poll/vote', { method: 'POST', body: JSON.stringify({ msgId: id, option: opt, roomId: rid }) }); }
async function toggleCheck(id, idx, done, rid) { await api('/api/checklist/toggle', { method: 'POST', body: JSON.stringify({ msgId: id, index: idx, roomId: rid }) }); }
function updateMessage(d) {
  const prevFocusEl = document.activeElement;
  if (d.message && d.message.reactions && d.roomId) {
    const arr = state.rooms[d.roomId];
    if (arr) { const m2 = arr.messages.find((x) => x.id === d.id); if (m2) m2.reactions = d.message.reactions; }
  }
  const el = document.querySelector('[data-id="' + d.id + '"]');
  if (el && d.message && d.message.reactions && typeof d.message.reactions === 'object') {
    const old = el.querySelector(':scope > .reactions');
    const oldBadges = old ? Array.from(old.querySelectorAll('.reac')) : [];
    const oldKeys = oldBadges.map((x) => x.dataset.em);
    const r = reactionsEl({ id: d.id, roomId: d.roomId, reactions: d.message.reactions });
    const newKeys = Array.from(r.querySelectorAll('.reac')).map((x) => x.dataset.em);
    const now = Date.now();
    r.querySelectorAll('.reac').forEach((b) => {
      if (!oldKeys.includes(b.dataset.em)) {
        b.classList.add('new');
        if (now - (_burstAt.get(d.id + '|' + b.dataset.em) || 0) > 1500) reactionBurst(d.id, b.dataset.em);
      }
      const ob = oldBadges.find((x) => x.dataset.em === b.dataset.em);
      if (ob) {
        const oc = ob.querySelector('.reac-count'), nc = b.querySelector('.reac-count');
        if (oc && nc && oc.textContent !== nc.textContent) { b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 400); }
      }
    });
    if (newKeys.length === 0) {
      if (old) { oldBadges.forEach((b) => b.classList.add('leaving')); setTimeout(() => old.remove(), 160); }
    } else if (old) {
      oldBadges.forEach((b) => { if (!newKeys.includes(b.dataset.em)) { b.classList.add('leaving'); setTimeout(() => b.remove(), 160); } });
      old.replaceWith(r);
    } else {
      const bubble = el.querySelector('.bubble');
      if (bubble) bubble.after(r);
    }
  }
  if ((d.message && d.message.poll) || d.poll) {
    const p = (d.message && d.message.poll) || d.poll;
    const arr = d.roomId && state.rooms[d.roomId];
    if (arr) { const m2 = arr.messages.find((x) => x.id === d.id); if (m2) m2.poll = p; }
    const b = el && el.querySelector('.msg-body'); if (b) b.replaceChildren(pollEl({ id: d.id, roomId: d.roomId, poll: p }));
  }
  if ((d.message && d.message.checklist) || d.checklist) {
    const c = (d.message && d.message.checklist) || d.checklist;
    const arr = d.roomId && state.rooms[d.roomId];
    if (arr) { const m2 = arr.messages.find((x) => x.id === d.id); if (m2) m2.checklist = c; }
    const b = el && el.querySelector('.msg-body'); if (b) b.replaceChildren(checklistEl({ id: d.id, roomId: d.roomId, checklist: c }));
  }
  luc();
  if (prevFocusEl && document.body.contains(prevFocusEl)) prevFocusEl.focus();
}
let typingClearTimer = null;
function showTyping(d) {
  /* Track typing per room so the chat-list preview can show it too. */
  state.typingRooms = state.typingRooms || {};
  state._typingTimers = state._typingTimers || {};
  clearTimeout(state._typingTimers[d.roomId]);
  state.typingRooms[d.roomId] = !!d.on;
  if (d.on) state._typingTimers[d.roomId] = setTimeout(() => { state.typingRooms[d.roomId] = false; scheduleChatListRefresh(80); }, 4000);
  scheduleChatListRefresh(80);
  const sub = $('conv-sub');
  if (!sub || d.roomId !== state.room) return;
  clearTimeout(typingClearTimer);
  if (d.on) {
    sub.textContent = (d.username === BOT_USERNAME) ? 'در حال نوشتن…' : 'کاربر در حال نوشتن…';
    typingClearTimer = setTimeout(() => { const s2 = $('conv-sub'); if (s2 && s2.textContent && state.room === d.roomId) s2.textContent = roomOnline(state.room); }, 4000);
  } else {
    sub.textContent = roomOnline(state.room);
  }
}
/* ---------- «سین» فقط وقتی چت واقعاً دیده می‌شود ----------
   آنلاین بودن به‌تنهایی کافی نیست: اگر برنامه در پس‌زمینه باشد، یا صفحه
   پنهان باشد، یا گفت‌وگو روی موبایل باز نشده باشد، نباید سین بخورد.
   فقط وقتی پیام واقعاً روی صفحه است وضعیت خوانده‌شده اعلام می‌شود. */
function chatActuallyVisible(rid) {
  if (!rid || rid !== state.room) return false;
  if (document.visibilityState && document.visibilityState !== 'visible') return false;
  /* روی موبایل باید پنل گفت‌وگو واقعاً باز باشد */
  const conv = $('conversation');
  if (isMobile() && conv && !conv.classList.contains('chat-open')) return false;
  if ($('auth-screen') && !$('auth-screen').classList.contains('hidden')) return false;
  if (_pinScreenOpen && _pinScreenOpen()) return false;
  /* اگر یک لایهٔ تمام‌صفحه (نقشه/ادیتور/نمایش‌گر) روی گفت‌وگو باز است، کاربر
     در حال دیدن پیام‌ها نیست ⇒ سین نباید بخورد */
  if (vxFullOverlay && vxFullOverlay()) return false;
  return true;
}
function markRead(rid) {
  if (!chatActuallyVisible(rid)) return;
  if (!state.readState[rid]) state.readState[rid] = {};
  const now = Date.now();
  const prev = state.readState[rid][state.me.username] || 0;
  if (now - prev < 1500) return;                 /* جلوگیری از اسپم شدن پیام‌های read */
  state.readState[rid][state.me.username] = now;
  if (state.rooms[rid]) state.rooms[rid].unread = 0;
  scheduleChatListRefresh(120);
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: 'read', roomId: rid }));
}
/* وقتی کاربر به برنامه/تب برگشت و همان چت باز است، تازه سین می‌خورد */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.room) setTimeout(() => markRead(state.room), 350);
});


let _roomInfoRid = null;
function roomInfoCtx(rid) {
  const isG = !!rid && rid.startsWith('group:');
  const g = isG ? state.groups.find((x) => 'group:' + x.id === rid) : null;
  const isCh = isG && !!g && (g.type || 'group') === 'channel';
  const kindLbl = isCh ? 'کانال' : 'گروه';
  const other = isG ? null : rid.slice(3).split('|').find((p) => p !== state.me.username);
  const u = (!isG && other) ? state.users.find((x) => x.username === other) : null;
  return { isG, g, isCh, kindLbl, other, u };
}
function togRow(key, label, icon, flags) {
  return '<div class="dp-row">' + ic(icon) + '<span>' + label + '</span><label class="switch"><input type="checkbox" data-flag="' + key + '" ' + (flags[key] ? 'checked' : '') + '><span class="slider"></span></label></div>';
}
function roomInfoBodyHTML(rid) {
  const c = roomInfoCtx(rid);
  const flags = chatFlags(rid) || {};
  let h = '<div class="dp-head">';
  if (c.isG) h += avatarEl(c.g && c.g.avatar ? { avatar: c.g.avatar, displayName: roomTitle(rid) } : { displayName: roomTitle(rid) }, 'lg').outerHTML;
  else h += avatarEl(c.u || { displayName: roomTitle(rid) }, 'lg').outerHTML;
  h += '<div class="dp-name">' + esc(roomTitle(rid)) + '</div>';
  h += '<div class="dp-sub">' + esc(roomOnline(rid)) + '</div></div>';

  h += '<div class="dp-sec"><div class="dp-sec-title">' + ic('info') + ' اطلاعات</div>';
  if (c.isG) {
    const chLbl = c.isCh ? 'کانال' : 'گروه';
    let adm = '';
    if (c.g && c.g.owner === state.me.username) adm = ' · ادمین';
    else if (c.g && Array.isArray(c.g.members) && c.g.members.some((x) => x && (x.username === state.me.username || x === state.me.username))) adm = ' · عضو';
    h += '<div class="dp-row">' + ic(c.isCh ? 'megaphone' : 'users') + '<span>نوع</span><b style="margin-inline-start:auto">' + chLbl + adm + '</b></div>';
    h += '<div class="dp-row">' + ic('users') + '<span>' + (c.isCh ? 'دنبالکنندهها' : 'اعضا') + '</span><b style="margin-inline-start:auto">' + (c.g ? c.g.members.length + ' نفر' : '—') + '</b></div>';
    if (c.g && c.g.username) h += '<div class="dp-row">' + ic('hash') + '<span>شناسه</span><b style="margin-inline-start:auto">@' + esc(c.g.username) + '</b></div>';
    if (c.g && c.g.description) h += '<div class="dp-row" style="align-items:flex-start">' + ic('info') + '<span style="white-space:normal">' + esc(c.g.description) + '</span></div>';
  } else if (c.other) {
    h += '<div class="dp-sec"><div class="dp-sec-title">' + ic('info') + ' اطلاعات کاربر</div>';
    h += '<div class="dp-row">' + ic('hash') + '<span>نام کاربری</span><b style="margin-inline-start:auto">@' + esc(c.other) + '</b></div>';
    if (c.u) {
      const onl = !!c.u.online;
      const badge = (c.u.isAdmin ? ' <span class="badge adm">ادمین</span>' : '') + (c.u.banned ? ' <span class="badge ban">مسدود</span>' : '');
      h += '<div class="dp-row">' + ic('wifi') + '<span>وضعیت</span><b style="margin-inline-start:auto">' + (onl ? 'آنلاین' : 'آفلاین') + '</b></div>';
      if (c.u.bio) h += '<div class="dp-row" style="align-items:flex-start">' + ic('file-text') + '<span style="white-space:normal;flex:1">' + esc(c.u.bio) + '</span></div>';
      if (c.u.phone && (state.me.isAdmin || c.u.username === state.me.username)) h += '<div class="dp-row">' + ic('phone') + '<span>شماره تماس</span><b style="margin-inline-start:auto" dir="ltr">' + esc(c.u.phone) + '</b></div>';
      if (badge) h += '<div class="dp-row">' + ic('star') + '<span>نشان‌ها</span><span style="margin-inline-start:auto">' + badge + '</span></div>';
    } else {
      h += '<div class="dp-row">' + ic('user') + '<span>' + (c.other === BOT_USERNAME ? BOT_NAME : 'کاربر') + '</span></div>';
    }
    h += '</div>';
  } else {
    h += '<div class="dp-row">' + ic('message-square') + '<span>گفتگو</span></div>';
  }
  h += '</div>';

  h += '<div class="dp-sec"><div class="dp-sec-title">' + ic('settings') + ' تنظیمات چت</div>';
  h += togRow('pinned', 'پین کردن چت', 'pin', flags);
  h += togRow('muted', 'بیصدا', 'volume-x', flags);
  h += togRow('hidden', 'مخفی کردن', 'eye-off', flags);
  h += togRow('locked', 'قفل چت', 'lock', flags);
  h += '</div>';

  const pins = (state.pinned[rid] || []);
  if (pins.length) {
    h += '<div class="dp-sec"><div class="dp-sec-title">' + ic('pin') + ' پیامهای پینشده</div>';
    pins.forEach((id) => {
      const msg = (state.rooms[rid] || {}).messages.find((x) => x.id === id);
      if (!msg) return;
      h += '<div class="dp-pin" data-pin="' + esc(id) + '">' + esc(previewText(msg)) + '</div>';
    });
    h += '</div>';
  }

  h += '<div class="dp-sec"><div class="dp-sec-title">' + ic('zap') + ' عملیات</div>';
  if (!c.isG) {
    if (c.other && c.other !== BOT_USERNAME) {
      h += '<div class="dp-act" data-act="profile">' + ic('user') + '<span>مشاهده پروفایل کامل</span></div>';
      const isBlocked = state.me.blocked && state.me.blocked.includes(c.other);
      h += '<div class="dp-act" data-act="block">' + ic(isBlocked ? 'user-check' : 'user-x') + '<span>' + (isBlocked ? 'آنبلاک کردن' : 'مسدود کردن') + '</span></div>';
    }
    h += '<div class="dp-act" data-act="start-chat">' + ic('message-square') + '<span>شروع چت جدید</span></div>';
    h += '<div class="dp-act danger" data-act="delete">' + ic('trash-2') + '<span>پاک کردن چت</span></div>';
  } else if (c.g) {
    if (c.g.owner === state.me.username) h += '<div class="dp-act" data-act="manage">' + ic('settings') + '<span>مدیریت ' + c.kindLbl + '</span></div>';
    h += '<div class="dp-act" data-act="invite">' + ic('link') + '<span>لینک دعوت</span></div>';
    h += '<div class="dp-act danger" data-act="clear">' + ic('trash-2') + '<span>پاک کردن تاریخچه</span></div>';
  }
  h += '</div>';
  return h;
}
function roomInfoWire(rid, root) {
  root.querySelectorAll('input[data-flag]').forEach((inp) => {
    inp.onchange = () => { setFlag(rid, inp.dataset.flag, inp.checked); toast('اعمال شد'); };
  });
  root.querySelectorAll('.dp-pin[data-pin]').forEach((el) => {
    el.onclick = () => {
      closeRoomInfo();
      const msgEl = document.querySelector('[data-id="' + el.dataset.pin + '"]');
      if (msgEl) { msgEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    };
  });
  const openProfileF = root.querySelector('[data-act="profile"]');
  if (openProfileF) openProfileF.onclick = () => { closeRoomInfo(); const other = rid.startsWith('dm:') ? rid.slice(3).split('|').find((p) => p !== state.me.username) : null; if (other) openProfile(other, rid); };
  const startChat = root.querySelector('[data-act="start-chat"]');
  if (startChat) startChat.onclick = () => { closeRoomInfo(); openDM(rid.startsWith('dm:') ? rid.slice(3).split('|').find((p) => p !== state.me.username) : null); };
  const block = root.querySelector('[data-act="block"]');
  if (block) block.onclick = () => { const other = rid.startsWith('dm:') ? rid.slice(3).split('|').find((p) => p !== state.me.username) : null; toggleBlock(other).then(() => { if (_roomInfoOpen()) refreshRoomInfo(); }); };
  const del = root.querySelector('[data-act="delete"]');
  if (del) del.onclick = () => { closeRoomInfo(false); deleteChat(rid); };
  const mg = root.querySelector('[data-act="manage"]');
  if (mg) mg.onclick = () => { const ctx = roomInfoCtx(rid); if (ctx.g) { closeRoomInfo(); manageGroup(ctx.g); } };
  const inv = root.querySelector('[data-act="invite"]');
  if (inv) inv.onclick = () => {
    const ctx = roomInfoCtx(rid);
    if (!ctx.g) return;
    api('/api/groups/' + ctx.g.id + '/invite').then((r) => r.json()).then((d) => {
      if (!d.ok) { toast(d.error || 'خطا در دریافت لینک'); return; }
      const link = location.origin + d.link;
      navigator.clipboard.writeText(link).then(() => toast('لینک دعوت کپی شد')).catch(() => {});
      uConfirm('لینک دعوت:\n' + link + '\n\nکپی شود؟').then((ok) => { if (ok) navigator.clipboard.writeText(link).catch(() => {}); });
    }).catch(() => toast('خطا در دریافت لینک'));
  };
  const clr = root.querySelector('[data-act="clear"]');
  if (clr) clr.onclick = async () => { if (await uConfirm('تاریخچه پاک شود؟')) { $('messages').innerHTML = ''; state.lastDay = null; toast('تاریخچه پاک شد'); } };
  luc();
}
function closeRoomInfo(returnBack) {
  const bd = document.querySelector('.ri-backdrop'); if (bd) bd.remove();
  if (viewHost && !viewHost.classList.contains('hidden') && viewHost.querySelector('.roominfo-view')) {
    if (returnBack === false) {
      state.profileReturnRoom = null; state.profileReturnNav = null;
      viewHost.innerHTML = '';
      setMode('chats');
    } else {
      profileGoBack();
    }
  }
}
function _roomInfoOpen() { return !!document.querySelector('.ri-backdrop') || (viewHost && !viewHost.classList.contains('hidden') && viewHost.querySelector('.roominfo-view')); }
function refreshRoomInfo() { if (_roomInfoOpen() && _roomInfoRid) { if (document.querySelector('.ri-backdrop')) renderRoomInfoModal(_roomInfoRid, true); else renderRoomInfoPage(_roomInfoRid, true); } }
function openRoomInfo(rid) {
  if (!rid) return;
  if (rid.startsWith('group:') && window.VXGroupSettings && window.VXGroupSettings.openInfo) {
    vxPush({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: null, overlay: 1 });
    window.VXGroupSettings.openInfo(rid);
    return;
  }
  if (rid.startsWith('dm:') && window.VXUserInfo && window.VXUserInfo.open) {
    const parts = rid.slice(3).split('|');
    const other = parts.find((p) => p !== (state.me && state.me.username));
    if (other) {
      vxPush({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: null, overlay: 1 });
      window.VXUserInfo.open(other);
      return;
    }
  }
  _roomInfoRid = rid;
  if (isMobile()) renderRoomInfoPage(rid); else renderRoomInfoModal(rid);
  vxPush({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: null, overlay: 1 });
}
function renderRoomInfoModal(rid, silent) {
  _roomInfoRid = rid;
  const old = document.querySelector('.ri-backdrop'); if (old) old.remove();
  const bd = document.createElement('div'); bd.className = 'ri-backdrop';
  const card = document.createElement('div'); card.className = 'ri-card';
  const x = document.createElement('button'); x.className = 'ri-close'; x.setAttribute('aria-label', 'بستن'); x.innerHTML = ic('x');
  x.onclick = () => bd.remove();
  card.appendChild(x);
  const body = document.createElement('div'); body.className = 'ri-body'; body.innerHTML = roomInfoBodyHTML(rid);
  card.appendChild(body);
  bd.appendChild(card);
  bd.onclick = (e) => { if (e.target === bd) bd.remove(); };
  document.body.appendChild(bd);
  roomInfoWire(rid, body);
  return bd;
}
function renderRoomInfoPage(rid, silent) {
  _roomInfoRid = rid;
  state.profileReturnRoom = rid;
  state.profileReturnNav = 'chats';
  setMode('view');
  viewHost.classList.remove('hidden');
  viewHost.innerHTML = '<div class="roominfo-view"><div class="roominfo-head"><button class="btn sm ghost" data-act="back">' + ic('chevron-right') + ' بازگشت</button></div><div class="roominfo-body"></div></div>';
  const body = viewHost.querySelector('.roominfo-body');
  body.innerHTML = roomInfoBodyHTML(rid);
  viewHost.querySelector('[data-act="back"]').onclick = () => profileGoBack();
  roomInfoWire(rid, body);
}
async function toggleBlock(other) {
  if (!other) return;
  const isBlocked = state.me.blocked && state.me.blocked.includes(other);
  if (isBlocked) {
    const res = await api('/api/unblock', { method: 'POST', body: JSON.stringify({ username: other }) });
    const d = await res.json();
    if (d.ok) { state.me.blocked = d.blocked; toast('کاربر آنبلاک شد'); buildChatList(); }
    else toast(d.error || 'خطا در آنبلاک');
  } else {
    if (!(await uConfirm('آیا می‌خواهید این کاربر را مسدود کنید؟'))) return;
    const res = await api('/api/block', { method: 'POST', body: JSON.stringify({ username: other }) });
    const d = await res.json();
    if (d.ok) { state.me.blocked = d.blocked; toast('کاربر مسدود شد'); buildChatList(); }
    else toast(d.error || 'خطا در مسدودسازی');
  }
}
async function deleteChat(rid) {
  if (!rid) return;
  const isDm = rid.startsWith('dm:');
  const other = isDm ? rid.slice(3).split('|').find((p) => p !== state.me.username) : null;
  const isGroup = rid.startsWith('group:');
  const opts = [
    { key: 'del', label: 'حذف کامل چت (تاریخچه پاک شود)', checked: true },
  ];
  if (isDm && other && other !== BOT_USERNAME) {
    const isBlocked = state.me.blocked && state.me.blocked.includes(other);
    opts.push({ key: 'block', label: isBlocked ? 'همچنین آنبلاک کن' : 'همچنین مسدود کن', checked: false });
  }
  if (isGroup) {
    opts.push({ key: 'leave', label: 'همچنین از گروه خارج شوم', checked: false });
  }
  const choices = await uConfirmCb(isGroup ? 'حذف گروه؟' : 'حذف چت؟', opts);
  if (!choices) return;
  if (choices.del) {
    if (isDm) {
      try {
        const res = await api('/api/chats/delete', { method: 'POST', body: JSON.stringify({ roomId: rid }) });
        const d = await res.json();
        if (d.ok) { toast('چت پاک شد'); if (state.room === rid) { state.room = null; buildChatList(); setMode('chats'); } else buildChatList(); }
        else toast(d.error || 'خطا در پاک‌کردن چت');
      } catch (e) { toast('خطا در پاک‌کردن چت'); }
    } else if (isGroup) {
      const gid = rid.slice(6);
      try {
        const res = await api('/api/groups/' + gid + '/leave', { method: 'POST' });
        const d = await res.json();
        if (d.ok) { toast('از گروه خارج شدید'); state.room = null; buildChatList(); setMode('chats'); }
        else toast(d.error || 'خطا در خروج از گروه');
      } catch (e) { toast('خطا در خروج از گروه'); }
    }
  }
  if (choices.block && isDm && other) {
    const res = await api('/api/block', { method: 'POST', body: JSON.stringify({ username: other }) });
    const d = await res.json();
    if (d.ok) { state.me.blocked = d.blocked; toast('کاربر مسدود شد'); buildChatList(); }
  }
  if (choices.leave && isGroup && !choices.del) {
    const gid = rid.slice(6);
    try {
      const res = await api('/api/groups/' + gid + '/leave', { method: 'POST' });
      const d = await res.json();
      if (d.ok) { toast('از گروه خارج شدید'); state.room = null; buildChatList(); setMode('chats'); }
      else toast(d.error || 'خطا در خروج از گروه');
    } catch (e) { toast('خطا در خروج از گروه'); }
  }
}
function pinnedChatCount() { return Object.keys(state.chatState || {}).filter((k) => (state.chatState[k] || {}).pinned === true).length; }
function pinnedChatMax() {
  /* سقف سنجاق در «پرمیوم برای همه» اعمال می‌شود؛ حالت قدیمی مثل قبل بی‌سقف است. */
  if (state.me && state.me.premiumForAll === false) return Infinity;
  return entMax('pinnedChatsMax', 10);
}
function foldersMax() {
  if (state.me && state.me.premiumForAll === false) return Infinity;
  return entMax('foldersMax', 10);
}
function setFlag(rid, key, val) {
  const cur = state.chatState[rid] || null;
  const before = cur ? cur[key] : undefined;
  if (key === 'pinned' && val && !before && pinnedChatCount() >= pinnedChatMax()) {
    toast('حداکثر ' + pinnedChatMax() + ' چت را می‌توانی سنجاق کنی');
    return;
  }
  if (!state.chatState[rid]) state.chatState[rid] = {};
  state.chatState[rid][key] = val;
  buildChatList();
  api('/api/chats/state', { method: 'POST', body: JSON.stringify({ roomId: rid, key: key, value: val }) })
    .then(async (r) => {
      if (r.ok) return;
      const d = await r.json().catch(() => ({}));
      if (before === undefined) delete state.chatState[rid][key]; else state.chatState[rid][key] = before;
      buildChatList();
      toast(d.error || 'ثبت نشد');
    })
    .catch(() => { if (before === undefined) delete state.chatState[rid][key]; else state.chatState[rid][key] = before; buildChatList(); toast('ثبت نشد'); });
}

/* CHAT CONTEXT MENU */
function closeCtxMenus() {
  try { if (window.VXMenu) VXMenu.close(); } catch (e) {}
}
function openChatMenu(e, rid) {
  closeCtxMenus();
  const flags = chatFlags(rid);
  const items = [
    { id: 'open', icon: 'message-square', label: 'باز کردن', onSelect: () => openRoom(rid) },
    { id: 'pin', icon: 'pin', label: 'پین', separatorBefore: true, onSelect: () => setFlag(rid, 'pinned', !flags.pinned) },
    { id: 'mute', icon: 'volume-x', label: 'بی‌صدا', onSelect: () => setFlag(rid, 'muted', true) },
    { id: 'hide', icon: 'eye-off', label: 'مخفی', onSelect: () => setFlag(rid, 'hidden', true) },
    { id: 'archive', icon: 'archive', label: 'آرشیو', onSelect: () => setFlag(rid, 'archived', !flags.archived) },
    { id: 'translate', icon: 'languages', label: 'ترجمه خودکار', separatorBefore: true, onSelect: () => openAutoTranslatePicker(rid) },
  ];
  if (rid.startsWith('dm:')) {
    const other = rid.slice(3).split('|').find((p) => p !== state.me.username);
    if (other && other !== BOT_USERNAME) {
      const isBlocked = state.me.blocked && state.me.blocked.includes(other);
      items.push({
        id: 'block', icon: isBlocked ? 'user-check' : 'user-x',
        label: isBlocked ? 'آنبلاک کردن' : 'مسدود کردن', separatorBefore: true,
        onSelect: () => toggleBlock(other),
      });
    }
  }
  items.push({ id: 'delete', icon: 'trash-2', label: 'پاک کردن چت', danger: true, onSelect: () => deleteChat(rid) });
  VXMenu.open({ point: { x: e.clientX, y: e.clientY }, ariaLabel: 'گزینه‌های گفتگو', items: items });
}
/* ===================== MESSAGE CONTEXT MENU ===================== */
let _ctxMsg = null, _ctxMsgEl = null;
function closeMsgCtx() {
  try { if (window.VXMenu && VXMenu.current && VXMenu.current() === 'msg-ctx') VXMenu.close('msg'); } catch (e) {}
  if (_ctxMsgEl && _ctxMsgEl.classList) _ctxMsgEl.classList.remove('menu-open-target');
  _ctxMsgEl = null;
  _ctxMsg = null;
}
/* Robust clipboard: async Clipboard API where allowed, execCommand fallback
   everywhere else (non-secure contexts, permission denials, embedded webviews).
   Resolves true only when the text actually reached the clipboard. */
function vxCopyText(t) {
  var text = String(t == null ? '' : t);
  return new Promise(function (resolve) {
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none;';
        document.body.appendChild(ta);
        var sel = document.getSelection();
        var prev = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) {}
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        if (prev && sel) { try { sel.removeAllRanges(); sel.addRange(prev); } catch (e) {} }
        resolve(!!ok);
      } catch (e) { resolve(false); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, legacy);
      } else legacy();
    } catch (e) { legacy(); }
  });
}
window.vxCopyText = vxCopyText;
function copyText(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(() => toast('کپی شد')).catch(() => fallbackCopy(t));
  } else fallbackCopy(t);
}
function fallbackCopy(t) {
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
    document.body.appendChild(ta); ta.focus(); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) toast('کپی شد'); else toast('کپی ممکن نشد');
  } catch (e) { toast('کپی ممکن نشد'); }
}
async function reportMsg(m) {
  try {
    const r = await api('/api/report', { method: 'POST', body: JSON.stringify({ roomId: state.room, msgId: m.id }) });
    const d = await r.json().catch(() => ({}));
    if (d.ok) toast('گزارش ارسال شد');
    else toast(d.error || 'گزارش ثبت نشد');
  } catch (e) { toast('ارسال گزارش ممکن نشد'); }
}
function openMsgCtx(m, anchor, pos) {
  closeMsgCtx();
  closeCtxMenus();
  _ctxMsg = m;
  _ctxMsgEl = (anchor && anchor.nodeType) ? anchor.closest('.msg') || anchor : null;
  if (_ctxMsgEl && _ctxMsgEl.classList) _ctxMsgEl.classList.add('menu-open-target');

  var ctxBubble = _ctxMsgEl ? (_ctxMsgEl.querySelector('.bubble') || _ctxMsgEl) : null;
  var items = [];
  /* The menu is cut in two: the actions you reach for on the message itself,
     and the rest one tap away behind «بیشتر». Twelve rows of 44px is 60% of a
     phone screen — the menu stopped being a menu and covered the thread. */
  var tail = [];
  /* Group breaks belong to the row that *starts* the next group: `sep()` used
     to flag the row it was called after, so every hairline in this menu landed
     one row too high (pin split from its own sibling). */
  var sepPending = false;
  var mk = function (label, icon, fn, show, secondary) {
    if (show === false) return;
    if (secondary) { tail.push({ icon: icon, label: label, onSelect: fn }); return; }
    items.push({ icon: icon, label: label, onSelect: fn, separatorBefore: sepPending });
    sepPending = false;
  };
  var sep = function () { if (items.length) sepPending = true; };

  mk('پاسخ', 'reply', function () { setReply(m); });
  mk('رونوشت', 'clipboard', function () { copyText(m.content || ''); });
  sep();
  mk('فوروارد', 'forward', function () { openForward(m.id); });
  /* ── فاز ۳: ذخیره (نشانک) — همیشه در دسترس و خصوصیِ کاربر ── */
  var bmKey = (m.roomId || state.room) + '|' + m.id;
  mk(BOOKMARK_IDLE.has(bmKey) ? 'حذف از ذخیره‌شده‌ها' : 'ذخیرهٔ پیام', 'bookmark', function () { aiBookmarkToggle(m); });
  if (m.kind === 'text' && AI_CAP.enabled && VXSettings.get('language.translateEnabled')) {
    mk('ترجمهٔ ماشینی', 'languages', function () { aiTranslateMessage(m, ctxBubble); }, true, true);
  }
  if (m.kind === 'voice' && AI_CAP.whisper) {
    mk('تبدیل به متن', 'mic', function () { aiTranscribeMessage(m, ctxBubble); });
  }
  /* Remind me (2.5) */
  mk('یادآوری', 'bell', async () => {
    const time = prompt('یادآوری با چه زمانی؟\n\n۱ - بعد از یک ساعت\n۲ - اکنون\n۳ - فردا\n۴ - سفارشی (ساعت:دقیقه)\n\nلطفاً شماره را وارد کنید:', '۱');
    if (!time) return;
    const when = (() => {
      const now = Date.now();
      if (time === '۱') return now + 60 * 60 * 1000;
      if (time === '۲') return now;
      if (time === '۳') return now + 24 * 60 * 60 * 1000;
      if (time === '۴') {
        const custom = prompt('ساعت (۰-۲۳):', '۰');
        const min = prompt('دقیقه (۰-۵۹):', '۰۰');
        return now + (parseInt(custom) || 0) * 60 * 60 * 1000 + (parseInt(min) || 0) * 60 * 1000;
      }
      return now + 60 * 60 * 1000;
    })();
    const item = { msgId: m.id, roomId: m.roomId, text: m.content || '', textPreview: String(m.content || '').slice(0, 50), when, note: '', at: Date.now() };
    const res = await api('/api/reminders', { method: 'POST', body: JSON.stringify(item) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) return toast(d.error || 'یادآوری ذخیره نشد');
    toast('یادآوری ثبت شد');
  }, true, true);
  /* عکس‌ها: دانلود و نقاشی/ویرایش با همان ادیتور */
  if (m.kind === 'image' && (m.src || m.url)) {
    mk('دانلود عکس', 'download', function () { downloadMedia(m.src || m.url, (m.name || 'image.jpg')); });
    mk('ویرایش و نقاشی', 'paintbrush', function () { editReceivedImage(m.src || m.url, m.name || 'image.jpg'); });
  }
  if (m.kind === 'video') {
    mk('تبدیل به GIF', 'image', function () { openGifConverter(m.src || m.url || ''); }, !!m.src || !!m.url);
    mk('ویرایش ویدیو', 'edit-3', function () { openVideoEditor(m.src || m.url || ''); }, !!m.src || !!m.url);
  }
  if (m.kind === 'gif' && (m.src || m.url)) {
    mk('ذخیره در GIFهای من', 'bookmark', function () { saveReceivedGif(m.src || m.url); }, true);
  }
  if (m.kind === 'location' && m.geo && window.VXMapOpenApps) {
    const g = m.geo;
    mk('باز کردن در نقشه', 'map-pin', function () { window.VXMapOpenApps(g.lat, g.lon, g.label || ''); }, true);
    mk('شروع مسیریابی', 'navigation', function () { window.VXMapOpenApps(g.lat, g.lon, g.label || ''); }, true);
    mk('رونوشت مختصات', 'clipboard', function () { copyText(g.lat + ', ' + g.lon); }, true);
  }
  sep();
  if (canPinMessages(state.room)) {
    var isPinned = ((state.pinned[state.room] || []).indexOf(m.id) >= 0);
    mk(isPinned ? 'برداشتن سنجاق' : 'پین', 'pin', function () { pinToggle(m.id, 'global'); });
    mk(isPinned ? 'برداشتن سنجاق از من' : 'پین فقط برای من', 'pin-off', function () { pinToggle(m.id, 'personal'); }, true, true);
  }
  if (m.from === state.me.username) mk('ویرایش', 'edit-3', function () { uPrompt('ویرایش پیام', m.content, 'متن جدید پیام').then(function (t) { if (t && state.ws) state.ws.send(JSON.stringify({ type: 'edit-message', roomId: state.room, id: m.id, content: t })); }); });
  if (m.edited || (Array.isArray(m.edits) && m.edits.length)) mk('تاریخچه ویرایش', 'history', function () { showEditHistory(m); }, true, true);
  if (m.from === state.me.username || (state.me && state.me.isAdmin)) mk('حذف', 'trash-2', function () { askDeleteScope().then(function (d) { if (d) sendDeleteMsg(m.id, d.forEveryone); }); }, true);
  if (!(state.me && state.me.isAdmin)) mk('گزارش', 'shield', function () { reportMsg(m); }, true, true);
  mk('انتخاب', 'check-square', function () { toggleSelectMsg(m.id); }, true, true);
  if (tail.length) {
    items.push({
      id: 'more',
      icon: 'more-horizontal',
      label: 'بیشتر',
      caret: true,
      onSelect: function () { openMsgCtxMore(m, anchor, pos, tail); },
    });
  }

  /* Reaction bar as the menu's prefix: first focus target, same glass surface.
     No heading above it — eight emoji are self-evident, and the label was a
     22px title row on a menu that had to get shorter. `aria-label` names the
     toolbar for screen readers. */
  var rs = (m.reactions && typeof m.reactions === 'object' && !Array.isArray(m.reactions)) ? m.reactions : {};
  var myReac = '';
  for (var ek in rs) { var us = Array.isArray(rs[ek]) ? rs[ek] : []; if (us.indexOf(state.me.username) >= 0) { myReac = ek; break; } }
  var prefix = document.createElement('div');
  prefix.className = 'vx-menu-prefix';
  var reacBar = document.createElement('div');
  reacBar.className = 'vx-menu-reacbar';
  reacBar.setAttribute('role', 'toolbar');
  reacBar.setAttribute('aria-label', 'واکنش‌های سریع');
  REACTIONS.forEach(function (em) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'vx-menu-reac';
    b.textContent = em;
    b.setAttribute('aria-pressed', em === myReac ? 'true' : 'false');
    b.setAttribute('aria-label', 'واکنش با ' + (REACTION_LABELS[em] || em));
    b.setAttribute('title', (em === myReac ? 'حذف واکنش ' : 'واکنش ') + (REACTION_LABELS[em] || em));
    b.addEventListener('click', function (ev) { ev.stopPropagation(); toggleReaction(m.id, em, state.room, m); closeMsgCtx(); });
    reacBar.appendChild(b);
  });
  prefix.appendChild(reacBar);

  /* No cancel row: the menu is a popover anchored to the message at every
     width, and a pointer outside it dismisses it. */

  VXMenu.open({
    id: 'msg-ctx',
    anchor: (anchor && anchor.nodeType) ? anchor : null,
    point: (pos && typeof pos.x === 'number') ? pos : null,
    ariaLabel: 'عملیات پیام',
    prefixNode: prefix,
    items: items,
    onClose: function () {
      _ctxMsg = null;
      if (_ctxMsgEl && _ctxMsgEl.classList) _ctxMsgEl.classList.remove('menu-open-target');
      _ctxMsgEl = null;
    }
  });
}
/* The second page of the message menu: the actions that are not about the
   message itself (pin for me only, remind, translate, edit history, report,
   select) live one tap away instead of doubling the height of the menu. Same
   surface, same anchor, a «بازگشت» row on top — the iOS/Telegram overflow
   pattern, and it keeps every action reachable without scrolling.
   It deliberately carries no `anchor`: passing the same anchor element as the
   menu we came from would trip VXMenu's press-the-trigger-again toggle. */
function openMsgCtxMore(m, anchor, pos, tail) {
  _ctxMsg = m;
  _ctxMsgEl = (anchor && anchor.nodeType) ? (anchor.closest('.msg') || anchor) : null;
  if (_ctxMsgEl && _ctxMsgEl.classList) _ctxMsgEl.classList.add('menu-open-target');
  var rect = (anchor && anchor.nodeType && anchor.getBoundingClientRect) ? anchor.getBoundingClientRect() : null;
  var list = [{
    id: 'back',
    icon: 'arrow-right',
    label: 'بازگشت',
    onSelect: function () { openMsgCtx(m, anchor, pos); },
  }];
  tail.forEach(function (it, i) {
    list.push({
      icon: it.icon,
      label: it.label,
      danger: it.danger,
      separatorBefore: i === 0,
      onSelect: it.onSelect,
    });
  });
  VXMenu.open({
    id: 'msg-ctx-more',
    rect: rect,
    point: rect ? null : ((pos && typeof pos.x === 'number') ? pos : null),
    /* Open where the menu we replaced was, not where its anchor was. */
    keepPos: true,
    ariaLabel: 'عملیات بیشتر پیام',
    items: list,
    onClose: function () {
      _ctxMsg = null;
      if (_ctxMsgEl && _ctxMsgEl.classList) _ctxMsgEl.classList.remove('menu-open-target');
      _ctxMsgEl = null;
    }
  });
}
function swallowNextClick(ms) {
  const until = Date.now() + (ms || 300);
  const h = (e) => {
    window.removeEventListener('click', h, true);
    if (Date.now() < until) { e.stopPropagation(); e.preventDefault(); }
  };
  window.addEventListener('click', h, true);
}
/* ===================== MULTI-SELECT ===================== */
var _selectMode = false, _selectedMsgs = new Set(), _dragSel = null, _touchDrag = null, _dragSelFrame = null;
var _selAutoY = null, _selAutoRAF = null, _selBandTop = 0, _selBandBottom = 0;

function selectedMsgsSorted() {
  const room = state.rooms[state.room] || { messages: [] };
  return room.messages.filter((m) => _selectedMsgs.has(m.id)).slice().sort((a, b) => (a.time || 0) - (b.time || 0));
}
function allSelectedDeletable() {
  if (!_selectedMsgs.size) return false;
  const msgs = (state.rooms[state.room] || { messages: [] }).messages.filter((m) => _selectedMsgs.has(m.id));
  return msgs.length > 0 && msgs.every((m) => m.from === state.me.username || (state.me && state.me.isAdmin));
}
function enterSelectMode(ids) {
  _selectMode = true;
  (ids || []).forEach((id) => _selectedMsgs.add(id));
  renderSelectState();
  renderSelectBar();
  const sb = $('conv-searchbox'); if (sb && !sb.classList.contains('hidden')) sb.classList.add('hidden');
}
function toggleSelectMsg(id) {
  if (!_selectMode) { enterSelectMode([id]); return; }
  if (_selectedMsgs.has(id)) _selectedMsgs.delete(id); else _selectedMsgs.add(id);
  renderSelectState();
  if (_selectedMsgs.size === 0) exitSelectMode();
  else renderSelectBar();
}
function renderSelectState() {
  document.querySelectorAll('#messages .msg[data-id]').forEach((el) => {
    el.classList.toggle('msg-selected', _selectedMsgs.has(el.dataset.id));
  });
}
function renderSelectBar() {
  const bar = $('sel-toolbar'); if (!bar) return;
  bar.classList.remove('hidden');
  const count = $('sel-count'); if (count) count.textContent = _selectedMsgs.size + ' پیام انتخاب شده';
  const del = $('sel-delete'); if (del) del.hidden = !allSelectedDeletable();
  const head = document.querySelector('.conv-head'); if (head) head.classList.add('sel-active');
}
function exitSelectMode() {
  _selectMode = false;
  _selectedMsgs.clear();
  _dragSel = null; _touchDrag = null; _dragSelFrame = null;
  stopSelAutoScroll();
  document.body.classList.remove('drag-sel');
  renderSelectState();
  const bar = $('sel-toolbar'); if (bar) bar.classList.add('hidden');
  const head = document.querySelector('.conv-head'); if (head) head.classList.remove('sel-active');
}
$('sel-close').onclick = (e) => { e.stopPropagation(); exitSelectMode(); };
$('sel-forward').onclick = (e) => {
  e.stopPropagation();
  if (!_selectedMsgs.size || !state.room) return;
  openForward(selectedMsgsSorted().map((m) => m.id));
};
$('sel-delete').onclick = async (e) => {
  e.stopPropagation();
  const ids = selectedMsgsSorted().map((m) => m.id);
  if (!ids.length) return;
  if (!(state.ws && state.ws.readyState === 1)) { toast('اتصال برقرار نیست'); return; }
  const scope = await askDeleteScope(ids.length + ' پیام حذف شود؟');
  if (!scope) return;
  ids.forEach((id) => sendDeleteMsg(id, scope.forEveryone));
  exitSelectMode();
};

/* tap-to-toggle in selection mode (capture: صدای کلیک داخل پیام قبل از handler بچه‌ها) */
$('messages').addEventListener('click', (e) => {
  if (!_selectMode) return;
  if (e.target.closest('#sel-toolbar, .msg-actions, .reac, .reply-ref, a, button, input, textarea, select, .vx-menu, .vx-menu-scrim, .emoji-pop')) return;
  const msgEl = e.target.closest('.msg'); if (!msgEl || !msgEl.dataset.id) return;
  e.preventDefault(); e.stopPropagation();
  toggleSelectMsg(msgEl.dataset.id);
}, true);

/* drag-to-select (desktop: pointer events با آستانهٔ حرکت) */
function dragSelDown(e) {
  if (!_selectMode) return;
  if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
  if (e.button !== 0) return;
  if (e.target.closest('button, a, input, textarea, select, .reac, .reply-ref, .msg-actions')) return;
  const msgEl = e.target.closest('.msg'); if (!msgEl || !msgEl.dataset.id) return;
  _dragSel = { startY: e.clientY, startX: e.clientX, moved: false, cached: null };
  window.addEventListener('pointermove', dragSelMove, { passive: false });
  window.addEventListener('pointerup', dragSelUp, { once: true });
  window.addEventListener('pointercancel', dragSelUp, { once: true });
}
function dragSelMove(e) {
  if (!_dragSel) return;
  const dy = e.clientY - _dragSel.startY;
  if (!_dragSel.moved && Math.abs(dy) > 6) {
    _dragSel.moved = true;
    document.body.classList.add('drag-sel');
    _dragSel.cached = Array.from($('messages').querySelectorAll('.msg'));
  }
  if (!_dragSel.moved) return;
  e.preventDefault();
  _selBandTop = Math.min(_dragSel.startY, e.clientY);
  _selBandBottom = Math.max(_dragSel.startY, e.clientY);
  dragAutoScroll(e.clientY);
  if (_dragSelFrame) return;
  _dragSelFrame = requestAnimationFrame(() => { _dragSelFrame = null; bandSelect(_selBandTop, _selBandBottom, _dragSel && _dragSel.cached); });
}
function dragSelUp(e) {
  const drag = _dragSel; _dragSel = null; _dragSelFrame = null;
  stopSelAutoScroll();
  window.removeEventListener('pointermove', dragSelMove);
  window.removeEventListener('pointerup', dragSelUp);
  window.removeEventListener('pointercancel', dragSelUp);
  document.body.classList.remove('drag-sel');
  if (drag && drag.moved) swallowNextClick(350);
}
function dragAutoScroll(clientY) {
  _selAutoY = clientY;
  const c = $('messages'); if (!c) return;
  const r = c.getBoundingClientRect();
  const edge = 56;
  let dy = 0;
  if (clientY < r.top + edge) dy = -Math.ceil((r.top + edge - clientY) / 3);
  else if (clientY > r.bottom - edge) dy = Math.ceil((clientY - (r.bottom - edge)) / 3);
  if (dy) c.scrollTop += Math.max(-18, Math.min(18, dy));
  if (_selAutoRAF == null) _selAutoRAF = requestAnimationFrame(selAutoTick);
}
function selAutoTick() {
  _selAutoRAF = null;
  if (_selAutoY == null) return;
  const c = $('messages'); if (!c) return;
  const r = c.getBoundingClientRect();
  const edge = 56;
  let dy = 0;
  if (_selAutoY < r.top + edge) dy = -Math.ceil((r.top + edge - _selAutoY) / 3);
  else if (_selAutoY > r.bottom - edge) dy = Math.ceil((_selAutoY - (r.bottom - edge)) / 3);
  if (dy) {
    c.scrollTop += Math.max(-18, Math.min(18, dy));
    bandSelect(_selBandTop, _selBandBottom, null);
  }
  _selAutoRAF = requestAnimationFrame(selAutoTick);
}
function stopSelAutoScroll() {
  _selAutoY = null;
  if (_selAutoRAF) cancelAnimationFrame(_selAutoRAF);
  _selAutoRAF = null;
}
function bandSelect(top, bottom, cachedArr) {
  const holder = _dragSel || _touchDrag;
  let els = cachedArr;
  if (holder && holder.cached) els = holder.cached;
  if (!els) els = $('messages') ? $('messages').querySelectorAll('.msg') : [];
  if (holder && !holder.cached) holder.cached = els;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.bottom < top || r.top > bottom) continue;
    if (el.dataset.id && !_selectedMsgs.has(el.dataset.id)) _selectedMsgs.add(el.dataset.id);
  }
  renderSelectState(); renderSelectBar();
}
function initMultiSelect() {
  const msgs = $('messages');
  if (msgs) msgs.addEventListener('pointerdown', dragSelDown);
}
/* ===================== LONG-PRESS (MOBILE) ===================== */
let _lpTimer = null, _lpEl = null, _lpStart = null;
function lpStart(e) {
  if (e.target.closest('.vx-menu, .vx-menu-scrim, .msg-actions, .reply-ref, .composer, .emoji-pop, input, textarea, button, a')) return;
  const msg = e.target.closest('.msg');
  if (!msg) return;
  _lpEl = msg;
  const t = e.touches ? e.touches[0] : e;
  _lpStart = { x: t.clientX, y: t.clientY };
  clearTimeout(_lpTimer);
  _lpTimer = setTimeout(() => {
    _lpTimer = null;
    const msgId = msg.dataset.id;
    const p = _lpStart; _lpStart = null;
    if (msgId) {
      if (!_selectMode) enterSelectMode([msgId]);
      _touchDrag = { startY: p ? p.y : 0, startX: p ? p.x : 0, cached: null };
    }
    swallowNextClick(350);
  }, 450);
}
function lpMove(e) {
  if (_touchDrag) {
    const t = e.touches ? e.touches[0] : e;
    const dy = t.clientY - _touchDrag.startY;
    if (Math.abs(dy) > 8) {
      if (Math.abs(dy) > 24) { try { e.preventDefault(); } catch (err) {} }
      _selBandTop = Math.min(_touchDrag.startY, t.clientY);
      _selBandBottom = Math.max(_touchDrag.startY, t.clientY);
      dragAutoScroll(t.clientY);
      bandSelect(_selBandTop, _selBandBottom, null);
    }
    return;
  }
  if (!_lpTimer || !_lpStart) return;
  const t = e.touches ? e.touches[0] : e;
  if (Math.abs(t.clientX - _lpStart.x) > 10 || Math.abs(t.clientY - _lpStart.y) > 10) { cancelLp(); }
}
function lpEnd() {
  _touchDrag = null;
  stopSelAutoScroll();
  clearTimeout(_lpTimer); _lpTimer = null; _lpStart = null;
}
function cancelLp() { clearTimeout(_lpTimer); _lpTimer = null; _lpStart = null; }
$('messages').addEventListener('scroll', cancelLp, { passive: true });
function openForward(idOrIds) {
  const ids = Array.isArray(idOrIds) ? idOrIds.filter(Boolean) : (idOrIds ? [String(idOrIds)] : []);
  if (!state.room || !ids.length) return;
  const isMulti = ids.length > 1;
  const m = isMulti ? null : (state.rooms[state.room] || {}).messages.find((x) => x.id === ids[0]);
  if (isMulti ? false : !m) return;
  const items = allRoomIds().map((rid) => ({
    id: 'fwd-' + rid,
    icon: rid.startsWith('group:') ? 'users' : 'message-circle',
    label: roomTitle(rid),
    onSelect: async () => {
      if (isMulti) {
        try {
          const resp = await api('/api/forward', { method: 'POST', body: JSON.stringify({ sourceRoomId: state.room, messageIds: ids, destinationRoomId: rid }) });
          const d = await resp.json().catch(() => ({}));
          if (d && d.ok) { toast(d.count + ' پیام فوروارد شد'); if (_selectMode) exitSelectMode(); }
          else toast((d && d.error) || 'فوروارد ناموفق بود');
        } catch (err) { toast('فوروارد ناموفق بود'); }
      } else { await doForward(m, rid); toast('فوروارد شد'); }
    },
  }));
  items.push({ id: 'cancel', label: 'انصراف', cancel: true });
  VXMenu.open({
    id: 'forward',
    ariaLabel: 'ارسال به…',
    headerHTML: '<div class="vx-menu-head-tx"><div class="vx-menu-head-nm">ارسال به…</div></div>',
    items: items,
    /* The chat picker is a long list with no anchor of its own. */
    sheet: true,
  });
}
async function doForward(m, toRoomId) {
  const user = state.users.find((u) => u.username === m.from) || { displayName: m.fromName || m.from };
  const fwdFrom = m.fwdFrom || user.username;
  let kind = m.kind, content = '', src = m.src || m.url, name = m.name, mime = m.mime, duration = m.duration, wave = m.wave, album = m.album, poll = m.poll, checklist = m.checklist;
  if (kind === 'text') content = m.content || '';
  else if (kind === 'sticker') { content = m.content || m.sticker || ''; src = undefined; }
  else if (kind === 'gif') { content = ''; src = m.src || m.url; }
  else if (kind === 'poll' || kind === 'checklist' || kind === 'album') { src = undefined; }
  else { content = m.content || ''; }
  const fwd = { kind, content, src, name, mime, duration, wave, album, poll, checklist, replyTo: m.replyTo ? { id: m.replyTo.id, name: m.replyTo.name, snippet: m.replyTo.snippet } : undefined, fwdFrom };
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: 'message', roomId: toRoomId, ...fwd }));
}
/* ===================== REPLY GESTURE — swipe-right to reply ===================== */
let _rg = null, _rgT = null, _ctxEl = null;
const REPLY_IGNORE = '.msg-actions, .reply-ref, .reac, .vx-menu, .vx-menu-scrim, .emoji-pop, .composer, input, textarea, button, a, select, .react-pop';
function replyGrab(e, isTouch) {
  if (_rg || _rgT || _ctxEl) return;
  if (!state.room) return;
  if (!isTouch && e.button !== 0) return;
  if (e.target.closest(REPLY_IGNORE)) return;
  const wrap = e.target.closest('#messages .msg');
  if (!wrap || !wrap.dataset.id) return;
  const msg = ((state.rooms[state.room] || {}).messages || []).find((x) => x.id === wrap.dataset.id);
  if (!msg) return;
  const t = isTouch ? (e.touches && e.touches[0]) : null;
  const g = { wrap, msg, id: wrap.dataset.id, sx: t ? t.clientX : e.clientX, sy: t ? t.clientY : e.clientY, fx: 0, engaged: false, consumed: false };
  if (isTouch) _rgT = g; else _rg = g;
}
function replyDragStart(e) {
  if (e.pointerType === 'touch') return;   /* touch → مسیر اختصاصی replyTouch* */
  replyGrab(e, false);
}
function replyTouchStart(e) {
  replyGrab(e, true);
}
function replyDragMove(e) {
  const g = _rg; if (!g) return;
  const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
  if (!g.engaged) {
    if (dx > -REPLY_GRAB_TOLERANCE) return;               /* only left-swipe */
    if (Math.abs(dy) * REPLY_STICKY_RATIO > Math.abs(dx)) return; /* vertical scroll wins; stay passive */
    g.engaged = true;
    g.wrap.classList.add('replying-grab');
    try { g.wrap.setPointerCapture(e.pointerId); } catch (err) {}
  }
  const fx = Math.max(-REPLY_MAX_OFFSET, Math.min(0, dx));
  g.fx = fx;
  g.wrap.style.transform = 'translateX(' + fx + 'px)';
  g.wrap.classList.toggle('drag-past', Math.abs(fx) >= REPLY_THRESHOLD);
  if (e.cancelable) e.preventDefault();                  /* stop text-selection / native image drag */
}
function replyTouchMove(e) {
  const g = _rgT; if (!g) return;
  if (e.touches.length !== 1) return;
  const t = e.touches[0];
  const dx = t.clientX - g.sx, dy = t.clientY - g.sy;
  if (!g.engaged) {
    if (dx > -REPLY_GRAB_TOLERANCE) return;               /* only left-swipe */
    if (Math.abs(dy) * REPLY_STICKY_RATIO > Math.abs(dx)) return; /* vertical scroll wins; stay passive */
    if (_selectMode) { exitSelectMode(); _touchDrag = null; }     /* سوایپ بر سلکتِ لانگ‌پرس غلبه کند */
    if (_lpTimer) cancelLp();                           /* swipe را به‌جای لانگ‌پرس انتخاب فعال کن */
    g.engaged = true;
    g.wrap.classList.add('replying-grab');
  }
  const fx = Math.max(-REPLY_MAX_OFFSET, Math.min(0, dx));
  g.fx = fx;
  g.wrap.style.transform = 'translateX(' + fx + 'px)';
  g.wrap.classList.toggle('drag-past', Math.abs(fx) >= REPLY_THRESHOLD);
  if (e.cancelable) e.preventDefault();                  /* stop native pan / text-select / image drag */
}
function replyDragCleanup(g, animateBack) {
  const wrap = g.wrap;
  wrap.classList.remove('replying-grab');
  wrap.classList.remove('drag-past');
  wrap.style.willChange = '';
  if (animateBack && g.engaged && wrap.isConnected) {
    wrap.style.transition = 'transform .26s var(--ease)';
    wrap.style.transform = '';
    setTimeout(() => { if (wrap.isConnected) wrap.style.transition = ''; }, 290);
  } else {
    wrap.style.transform = '';
  }
}
function finishReply(g) {
  const wrap = g.wrap;
  const hit = g.engaged && Math.abs(g.fx) >= REPLY_THRESHOLD;
  if (hit && wrap.isConnected) {
    wrap.classList.remove('replying-grab');
    wrap.classList.remove('drag-past');
    wrap.style.willChange = '';
    wrap.style.transition = 'transform .2s var(--ease)';
    wrap.style.transform = 'translateX(' + Math.max(g.fx - 8, -REPLY_MAX_OFFSET - 8) + 'px)';
    void wrap.offsetWidth;
    wrap.style.transform = '';
    wrap.classList.add('replying-flash');
    setTimeout(() => { wrap.classList.remove('replying-flash'); if (wrap.isConnected) wrap.style.transition = ''; }, 640);
    setReply(g.msg);
    try { $('composer-input').focus(); } catch (err) {}
  } else {
    replyDragCleanup(g, true);
  }
  if (g.engaged) swallowWrapClick(wrap);
}
function replyDragEnd() {
  const g = _rg; if (!g) return; _rg = null;
  finishReply(g);
}
function replyDragCancel() {
  const g = _rg; if (!g) return; _rg = null;
  replyDragCleanup(g, true);
}
function replyTouchEnd() {
  const g = _rgT; if (!g) return; _rgT = null;
  finishReply(g);
}
function replyTouchCancel() {
  const g = _rgT; if (!g) return; _rgT = null;
  replyDragCleanup(g, true);
}
function swallowWrapClick(wrap) {
  const until = Date.now() + 350;
  const h = (ev) => {
    window.removeEventListener('click', h, true);
    if (Date.now() > until) return;
    if (ev.target && wrap.contains(ev.target)) { ev.stopPropagation(); ev.preventDefault(); }
  };
  window.addEventListener('click', h, true);
}
document.addEventListener('pointerdown', replyDragStart, { passive: true });
window.addEventListener('pointermove', replyDragMove, { passive: false });
window.addEventListener('pointerup', replyDragEnd, { passive: true });
window.addEventListener('pointercancel', replyDragCancel, { passive: true });
window.addEventListener('lostpointercapture', replyDragCancel, { passive: true });
document.addEventListener('touchstart', replyTouchStart, { passive: true });
document.addEventListener('touchmove', replyTouchMove, { passive: false });
document.addEventListener('touchend', replyTouchEnd, { passive: true });
document.addEventListener('touchcancel', replyTouchCancel, { passive: true });
/* PART 3 — views, palette, new menu, profile, misc, init */
const EMOJI_CATEGORIES = {
  '😀 چهره‌ها': ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩','😘','😗','😚','😙','🥲','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🫢','🫣','🤫','🤔','🫡','🤐','🤨','😐','😑','😶','🫥','😏','😒','🙄','😬','🤥','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤮','🥵','🥶','🥴','😵','🤯','🤠','🥳','🥸','😎','🤓','🧐','😕','🫤','😟','🙁','😮','😯','😲','😳','🥺','🥹','😦','😧','😨','😰','😥','😢','😭','😱','😖','😣','😞','😓','😩','😫','🥱','😤','😡','😠','🤬','😈','👿','💀','☠️','💩','🤡','👹','👺','👻','👽','👾','🤖'],
  '👋 اشاره': ['👋','🤚','🖐️','✋','🖖','🫱','🫲','🫳','🫴','🫷','🫸','👌','🤌','🤏','✌️','🤞','🫰','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','🫵','👍','👎','✊','👊','🤛','🤜','👏','🙌','🫶','👐','🤲','🤝','🙏','💪'],
  '❤️ قلب': ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','❤️‍🩹','❣️','💕','💞','💓','💗','💖','💘','💝','💟'],
  '🐾 حیوانات': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐻‍❄️','🐨','🐯','🦁','🐮','🐷','🐽','🐸','🐵','🙈','🙉','🙊','🐒','🐔','🐧','🐦','🐤','🐣','🐥','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🪱','🐛','🦋','🐌','🐞','🐜','🪲','🪳','🦟','🦗','🕷️','🦂','🐢','🐍','🦎','🦖','🦕','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊'],
  '🍕 غذا': ['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒','🌶️','🫑','🌽','🥕','🫒','🧄','🧅','🥔','🍠','🥐','🥖','🍞','🥨','🥯','🧀','🥚','🍳','🧈','🥞','🧇','🥓','🥩','🍗','🍖','🌭','🍔','🍟','🍕','🫓','🥪','🥙','🧆','🌮','🌯','🫔','🥗','🥘','🫕','🥫','🍝','🍜','🍲','🍛','🍣','🍱','🥟','🦪','🍤','🍙','🍚','🍘','🍥','🥠','🥮','🍢','🍡','🍧','🍨','🍦','🥧','🧁','🍰','🎂','🍮','🍭','🍬','🍫','🍿','🍩','🍪','🌰','🥜','🍯','🥛','🍼','🫖','☕','🍵','🧃','🥤','🧋','🍶','🍺','🍻','🥂','🍷','🥃','🍸','🍹','🧉','🍾'],
  '⚽ ورزش': ['⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🪀','🏓','🏸','🏒','🥍','🏑','🥅','⛳','🪁','🏹','🎣','🤿','🥊','🥋','🎽','🛹','🛼','🛷','⛸️','🥌','🎿','🎯','🪃','🏆','🥇','🥈','🥉','🏅','🎖️','🏵️','🎗️','🎫','🎟️','🎪','🤹','🎭','🩰','🎨','🎬','🎤','🎧','🎼','🎹','🥁','🪘','🎷','🎺','🪗','🎸','🪕','🎻','🎮','🕹️','🎰','🎲'],
  '🚗 وسایل نقلیه': ['🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🛻','🚚','🚛','🚜','🛵','🏍️','🛺','🚲','🛴','🛹','🛼','🚏','🛣️','🛤️','⛽','🛞','🚨','🚥','🚦','🛑','🚧','⚓','🛟','⛵','🛶','🛳️','⛴️','🛥️','🚢','✈️','🛩️','🛫','🛬','🪂','💺','🚁','🚟','🚠','🚡','🛰️','🚀','🛸'],
  '物件': ['⌚','📱','📲','💻','⌨️','🖥️','🖨️','🖱️','🖲️','🕹️','🗜️','💽','💾','💿','📀','📼','📷','📸','📹','🎥','📽️','🎞️','📞','☎️','📟','📠','📺','📻','🎙️','🎚️','🎛️','🧭','⏱️','⏲️','⏰','🕰️','⌛','⏳','📡','🔋','🪫','💡','🔦','🕯️','🧯','🛢️','💸','💵','💴','💶','💷','🪙','💰','💳','💎','⚖️','🪜','🧰','🪛','🔧','🔨','⚒️','🛠️','⛏️','🪚','🔩','⚙️','🪤','🧱','⛓️','🧲','🔫','💣','🧨','🪓','🔪','🗡️','⚔️','🛡️','🚬','⚰️','🪦','⚱️','🏺','🔮','📿','🧿','🪬','💈','⚗️','🔭','🔬','🕳️','🩹','🩺','🩻','🩼','💊','💉','🩸','🧬','🦠','🧫','🧪','🌡️','🧹','🪠','🧺','🧻','🚽','🚰','🚿','🛁','🛀','🧼','🫧','🪥','🪒','🧽','🪣','🧴','🛎️','🔑','🗝️','🚪','🪑','🛋️','🛏️','🛌','🧸','🪆','🖼️','🪞','🪟','🛍️','🛒','🎁','🎈','🎏','🎀','🪄','🪅','🎊','🎉','🎎','🏮','🎐','🧧','✉️','📩','📨','📧','💌','📥','📤','📦','🏷️','🪧','📪','📫','📬','📭','📮','📯','📜','📃','📄','📑','🧾','📊','📈','📉','🗒️','🗓️','📆','📅','🗑️','📇','🗃️','🗳️','🗄️','📋','📁','📂','🗂️','🗞️','📰','📓','📔','📒','📕','📖','📗','📘','📙','📚','🔖','🧷','🔗','📎','🖇️','📐','📏','🧮','📌','📍','✂️','🖊️','🖋️','✏️','✒️','🖌️','🖍️','📝','💼','📁','📂','🗂️'],
  '✳️ نمادها': ['🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔺','🔻','💠','🔶','🔷','🔳','🔲','▪️','▫️','◾','◽','◼️','◻️','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','✅','💯','❗','❓','❕','❔','‼️','⁉️','🔅','🔆','〽️','⚠️','🚸','🔱','⚜️','🔰','♻️','✅','🈯','💹','❇️','✳️','❎','🌐','💠','Ⓜ️','🌀','💤','🏧','🚾','🅿️','🛗','🈳','🈂️','🛂','🛃','🛄','🛅','🚹','🚺','🚼','⚧️','🚻','🚮','🎦','📶','🈁','🔣','ℹ️','🔤','🔡','🔠','🆖','🆗','🆙','🆒','🆕','🆓','0️⃣','1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟','🔢','#️⃣','*️⃣','⏏️','▶️','⏸️','⏯️','⏹️','⏺️','⏭️','⏮️','⏩','⏪','⏫','⏬','◀️','🔼','🔽','➡️','⬅️','⬆️','⬇️','↗️','↘️','↙️','↖️','↕️','↔️','↪️','↩️','⤴️','⤵️','🔀','🔁','🔂','🔄','🔃','🎵','🎶','➕','➖','➗','✖️','🟰','♾️','💲','💱','™️','©️','®️','〰️','➰','➿','🔚','🔙','🔛','🔝','🔜','✔️','☑️','🔘','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤']
};
const ALL_EMOJIS = [...new Set(Object.values(EMOJI_CATEGORIES).flat())];
let _beepCtx = null;
function beep() {
  // Legacy: route through default sound
  playNotifSoundName('default');
}

function playNotifSoundName(name) {
  try {
    if (!name || name === 'none') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_beepCtx) _beepCtx = new AC();
    if (_beepCtx.state === 'suspended') _beepCtx.resume();
    const ctx = _beepCtx;
    const patterns = {
      default: [[660,0,0.08,0.04],[880,0.1,0.08,0.035]],
      note: [[523,0,0.1,0.045],[659,0.12,0.12,0.04]],
      pop: [[440,0,0.06,0.045],[660,0.07,0.06,0.04]],
      chime: [[784,0,0.12,0.04],[988,0.14,0.14,0.035],[1175,0.3,0.16,0.03]],
      bubble: [[520,0,0.05,0.04],[620,0.06,0.05,0.035],[720,0.12,0.06,0.03]],
      ping: [[1200,0,0.09,0.035]],
    };
    const seq = patterns[name] || patterns.default;
    seq.forEach(([freq, t, dur, gain]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = name === 'chime' ? 'sine' : 'triangle';
      o.frequency.value = freq;
      g.gain.value = gain || 0.04;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + dur);
    });
  } catch (e) {}
}
function initAuthNeural() {
  try {
    const canvas = document.getElementById('auth-neural-canvas');
    if (!canvas || !window.URIDOXAuthNeural) return;
    if (!window.__uridoxNeural) {
      window.__uridoxNeural = window.URIDOXAuthNeural.create(canvas);
    }
    if (window.__uridoxNeural && window.__uridoxNeural.start) window.__uridoxNeural.start();
  } catch (e) {}
}
async function logout(force) { if (!force && !(await uConfirm('آیا می‌خواهید از حساب خارج شوید؟'))) return; try { if (state.token) await fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + state.token } }); } catch (e) {} try { if (state.ws) state.ws.close(); } catch (e) {} closeAttachPop(); attachSelection = []; clearRoomsCache(); localStorage.removeItem('ft_token'); localStorage.removeItem('ft_me'); localStorage.removeItem('ft_me_ts'); location.reload(); }
$('auth-logout').onclick = logout;
function clearLocalSession() {
  state.token = null;
  state.me = null;
  try { if (state.ws) { try { state.ws.close(); } catch (e) {} state.ws = null; } } catch (e) {}
  try { if (_wsRetryTimer) { clearTimeout(_wsRetryTimer); _wsRetryTimer = null; } } catch (e) {}
  try { localStorage.removeItem('ft_token'); localStorage.removeItem('ft_me'); localStorage.removeItem('ft_me_ts'); } catch (e) {}
}
function showAuth(force) {
  if (force) clearLocalSession();
  var t = force ? null : (localStorage.getItem('ft_token') || localStorage.getItem('ft_admin_token') || (typeof state !== 'undefined' && state && state.token));
  if (t) {
    // Don't force auth screen if we have a token
    try { if (typeof enterApp === 'function') { state.token = state.token || t; enterApp(); try { if (typeof refreshMeSession === 'function') refreshMeSession(); } catch(e){} return; } } catch(e){}
  }
  const appEl = $('app');
  if (appEl) appEl.classList.add('hidden');
  try {
    document.body.classList.remove('has-bottom-nav', 'keyboard-open', 'vx-pill-hidden', 'vx-room-open');
    document.documentElement.style.setProperty('--keyboard-h', '0px');
  } catch (e) {}
  $('auth-screen').classList.remove('hidden');
  try { window.__vortexAuthAmbient && window.__vortexAuthAmbient.start && window.__vortexAuthAmbient.start(); } catch(e) {}
  try { initAuthNeural && initAuthNeural(); } catch(e) {}
  const sp = $('boot-splash'); if (sp) sp.classList.add('hidden');
  const box = $('auth-box'); if (box) box.classList.remove('hidden');
  const lb = $('auth-logout');
  if (lb) { var _t1,_t2; try{_t1=localStorage.getItem('ft_token');}catch(e){_t1=null;} try{_t2=localStorage.getItem('ft_admin_token');}catch(e){_t2=null;} lb.style.display = (_t1 || _t2) ? '' : 'none'; }
  try { if (typeof showAuthStep === 'function') showAuthStep('phone'); } catch(e){}
}

/* PROFILE */

/* ---------- دانلود امن یک رسانهٔ دریافتی ---------- */
async function downloadMedia(url, name) {
  if (!url) return toast('فایلی برای دانلود نیست');
  const nm = (name && name.indexOf('.') > 0 ? name : 'image.jpg');
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('http ' + r.status);
    const b = await r.blob();
    const obj = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = obj; a.download = nm;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(obj); } catch (e) {} }, 2000);
    toast('دانلود شد');
  } catch (e) {
    /* اگر گرفتن فایل ممکن نبود (مثلاً لینک بیرونی) همان لینک باز شود */
    const a = document.createElement('a');
    a.href = url; a.download = nm; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
}
/* ---------- نقاشی/ویرایش روی عکسی که از دیگری گرفته‌ایم ----------
   فایل اول دانلود می‌شود، بعد همان ویرایشگر عکس باز می‌شود و نتیجه
   به‌صورت پیام تازه فرستاده می‌شود (پیام اصلی دست‌نخورده می‌ماند). */
async function editReceivedImage(url, name) {
  if (!url) return toast('تصویری برای ویرایش نیست');
  toast('در حال آماده‌سازی تصویر…');
  let file;
  try {
    const r = await fetch(url, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('http ' + r.status);
    const b = await r.blob();
    file = new File([b], (name || 'image.jpg').replace(/[\\/:*?"<>|]+/g, '_'), { type: b.type || 'image/jpeg' });
  } catch (e) { return toast('دریافت تصویر ممکن نشد'); }
  openPhotoEditor(file, (blob, nm) => {
    if (blob === file) return;
    sendFileMessage(blob, nm);
  });
}

/* ═══════════════ پخش‌کنندهٔ اختصاصی ویدیو ═══════════════
   رفتارها:
     • نگه‌داشتن انگشت روی نیمهٔ چپ/راست ویدیو ⇒ رفتن به عقب/جلو
     • در همان حالت، کشیدن انگشت به بالا/پایین ⇒ کم/زیاد شدن سرعت جست‌وجو
     • نوار پیشرفت، زمان، سرعت پخش، صدا، تصویر‌در‌تصویر، چرخش،
       تمام‌صفحه، دانلود، ویرایش و تبدیل به GIF                        */
const VXP_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
function vxpMediaItems() { try { const r = state.rooms[state.room]; if (!r || !r.messages) return []; const items = []; for (const m of r.messages) { if (m && (m.kind === 'image' || m.kind === 'gif' || m.kind === 'video')) { const url = m.url || m.src; if (url) items.push({ kind: m.kind === 'video' ? 'video' : 'image', url: url, time: m.time || 0, sender: msgSenderName(m), date: fmtViewerDate(m.time), caption: m.content || '', msgId: m.id }); } } items.sort((a, b) => (a.time || 0) - (b.time || 0)); return items; } catch (e) { return []; } }
function vxpMediaIndex(url) { const items = vxpMediaItems(); if (!url) return -1; let i = items.findIndex((it) => it.url === url); if (i < 0) { try { const u = new URL(url, location.href).pathname; i = items.findIndex((it) => { try { return new URL(it.url, location.href).pathname === u; } catch (e) { return false; } }); } catch (e) {} } return i; }
function vxpOpenMedia(it) { if (!it) return; if (it.kind === 'video') openVideoPlayer(it.url, it.url, it); else openViewer(it.url, 'image', it.url, it); }
function vxpGo(curEl, currentUrl, step) { const items = vxpMediaItems(); const i = vxpMediaIndex(currentUrl); if (i < 0) return; const j = i + step; if (j < 0 || j >= items.length) return; if (curEl && curEl._vxClose) curEl._vxClose(); vxpOpenMedia(items[j]); }
function vxpFmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}
/* متادیتای پیامِ صاحب یک رسانه در گفتگوی فعلی — نام فرستنده، تاریخ کامل و کپشن. */
function mediaMetaFor(url) {
  try {
    const r = state.rooms[state.room];
    if (!r || !r.messages || !url) return {};
    const norm = (u) => { try { return new URL(u, location.href).pathname; } catch (e) { return u; } };
    const target = norm(url);
    for (const m of r.messages) {
      if (!m) continue;
      const urls = m.kind === 'album' ? (m.album || m.urls || []) : [m.url || m.src];
      if (urls.some((u) => u && norm(u) === target)) {
        const su = (state.users || []).find((x) => x && x.username === m.from);
        return { sender: msgSenderName(m), date: fmtViewerDate(m.time), caption: m.content || '', msgId: m.id, time: m.time || 0, roomId: m.roomId || state.room, avatar: (su && su.avatar) || '' };
      }
    }
  } catch (e) {}
  return {};
}
/* آلبوم عکس‌های همین گفتگو برای ورق‌زدن در نمایشگر — مثل تلگرام. */
function chatImageItems() {
  try {
    const r = state.rooms[state.room];
    if (!r || !r.messages) return [];
    const norm = (u) => { try { return new URL(u, location.href).pathname; } catch (e) { return u; } };
    const seen = new Set();
    const items = [];
    for (const m of r.messages) {
      if (!m || m.kind === 'video') continue;
      const urls = m.kind === 'album' ? (m.album || m.urls || []) : ((m.kind === 'image' || m.kind === 'gif') ? [m.url || m.src] : []);
      const su = (state.users || []).find((x) => x && x.username === m.from);
      const sender = msgSenderName(m);
      const avatar = (su && su.avatar) || '';
      urls.forEach((u, i) => {
        if (!u) return;
        const key = norm(u);
        if (seen.has(key)) return;
        seen.add(key);
        items.push({
          url: u,
          src: u,
          name: m.name || 'تصویر',
          caption: m.content || '',
          sender: sender,
          date: fmtViewerDate(m.time),
          time: m.time || 0,
          msgId: m.id,
          avatar: avatar
        });
      });
    }
    items.sort((a, b) => (a.time || 0) - (b.time || 0));
    return items;
  } catch (e) { return []; }
}
function openVideoPlayer(src, origUrl, meta) {
  const real = origUrl || src;
  let name = 'video.mp4';
  try { const p = decodeURIComponent(new URL(real, location.href).pathname.split('/').pop() || ''); if (p) name = p; } catch (e) {}
  const v = document.createElement('div');
  v.className = 'viewer vxp';
  v.innerHTML =
    '<div class="vxp-stage">'
    +   '<video playsinline preload="metadata"></video>'
    +   '<div class="vxp-top">'
    +     '<button type="button" class="vxp-ib" data-a="close" title="بستن" aria-label="بستن">' + ic('x') + '</button>'
    +     '<div class="vxp-who"><span class="vxp-name"></span><span class="vxp-date"></span></div>'
    +     '<button type="button" class="vxp-ib" data-a="more" title="بیشتر" aria-label="بیشتر">' + ic('more-horizontal') + '</button>'
    +   '</div>'
    +   '<div class="vxp-hud" hidden>'
    +     '<div class="vxp-hud-dir"></div>'
    +     '<div class="vxp-hud-rate"></div>'
    +     '<div class="vxp-hud-time"></div>'
    +   '</div>'
    +   '<button type="button" class="vxp-big" data-a="pp" title="پخش/توقف" aria-label="پخش یا توقف">' + ic('play') + '</button>'
    +   '<div class="vxp-hint">دوتایی بزن: ۱۰ ثانیه • نگه‌داشتن راست: سرعت ۲× • بالا/پایین: تنظیم سرعت</div>'
    +   '<div class="vxp-controls">'
    +     '<div class="vxp-prog" role="slider" tabindex="0" aria-label="نوار پیشرفت" aria-valuemin="0" aria-valuemax="100">'
    +       '<div class="vxp-buf"></div>'
    +       '<div class="vxp-fill"><i></i></div>'
    +     '</div>'
    +     '<div class="vxp-bottom">'
    +       '<div class="vxp-left">'
    +         '<button type="button" class="vxp-ib" data-a="pp2" title="پخش/توقف" aria-label="پخش یا توقف">' + ic('play') + '</button>'
    +         '<span class="vxp-vol">'
    +           '<button type="button" class="vxp-ib" data-a="mute" title="صدا" aria-label="صدا">' + ic('volume-2') + '</button>'
    +           '<input type="range" class="vxp-vol-range" min="0" max="1" step="0.01" value="1" aria-label="میزان صدا">'
    +         '</span>'
    +         '<span class="vxp-time"><b class="vxp-cur">0:00</b><span class="vxp-slash"> / </span><b class="vxp-dur">0:00</b></span>'
    +       '</div>'
    +       '<div class="vxp-right">'
    +         '<button type="button" class="vxp-ib vxp-rate" data-a="rate" title="سرعت پخش">1x</button>'
    +         '<button type="button" class="vxp-ib" data-a="pic" title="تصویر در تصویر" aria-label="تصویر در تصویر">' + ic('picture-in-picture-2') + '</button>'
    +         '<button type="button" class="vxp-ib" data-a="fs" title="تمام‌صفحه" aria-label="تمام‌صفحه">' + ic('maximize') + '</button>'
    +       '</div>'
    +     '</div>'
    +   '</div>'
    + '</div>'
    + '<div class="vxp-menu" hidden>'
    +   '<button type="button" data-m="dl">' + ic('download') + '<span>دانلود</span></button>'
    +   '<button type="button" data-m="rot">' + ic('rotate-cw') + '<span>چرخش ۹۰ درجه</span></button>'
    +   '<button type="button" data-m="pip">' + ic('picture-in-picture-2') + '<span>تصویر در تصویر</span></button>'
    +   '<button type="button" data-m="share">' + ic('share-2') + '<span>اشتراک‌گذاری</span></button>'
    +   '<button type="button" data-m="loop">' + ic('repeat') + '<span>تکرار ویدیو</span></button>'
    +   '<button type="button" data-m="edit">' + ic('edit-3') + '<span>ویرایش ویدیو</span></button>'
    +   '<button type="button" data-m="gif">' + ic('image') + '<span>تبدیل به GIF</span></button>'
    + '</div>';
  document.body.appendChild(v);
  const metaInfo = meta || mediaMetaFor(real) || {};
  v.querySelector('.vxp-name').textContent = metaInfo.sender || name;
  v.querySelector('.vxp-name').title = name;
  v.querySelector('.vxp-date').textContent = metaInfo.date || '';
  const vd = v.querySelector('video');
  vd.src = src;
  // Restore persisted volume/mute/speed (best-effort, no crash on storage errors).
  try {
    const vv = parseFloat(localStorage.getItem('vx_vid_volume') || '1');
    if (isFinite(vv)) vd.volume = Math.max(0, Math.min(1, vv));
    if (localStorage.getItem('vx_vid_muted') === '1') vd.muted = true;
    const vr = parseFloat(localStorage.getItem('vx_vid_rate') || '1');
    if (isFinite(vr)) { try { vd.playbackRate = vr; } catch (e) {} }
  } catch (e) {}
  applyIcons(v);
  vxOverlayOpen();

  const $ = (s) => v.querySelector(s);
  const stage = $('.vxp-stage'), hud = $('.vxp-hud'), hudDir = $('.vxp-hud-dir');
  const hudRate = $('.vxp-hud-rate'), hudTime = $('.vxp-hud-time');
  const fill = $('.vxp-fill'), knob = fill.querySelector('i'), buf = $('.vxp-buf');
  const prog = $('.vxp-prog'), curEl = $('.vxp-cur'), durEl = $('.vxp-dur');
  const btnPP = $('[data-a="pp"]'), btnPP2 = $('[data-a="pp2"]'), btnMute = $('[data-a="mute"]');
  const btnFs = $('[data-a="fs"]'), rateBtn = $('.vxp-rate');
  const volRange = $('.vxp-vol-range');
  let hintTimer = setTimeout(() => { const h = $('.vxp-hint'); if (h) h.remove(); }, 4200);

  const dur = () => (isFinite(vd.duration) ? vd.duration : 0);
  function setFill() {
    const d = dur();
    const p = d ? Math.max(0, Math.min(1, vd.currentTime / d)) : 0;
    fill.style.width = (p * 100) + '%';
    knob.style.insetInlineStart = (p * 100) + '%';
    curEl.textContent = vxpFmt(vd.currentTime);
    durEl.textContent = vxpFmt(d);
  }
  function paintPP() {
    const icn = vd.paused ? 'play' : 'pause';
    btnPP.innerHTML = ic(icn); btnPP2.innerHTML = ic(icn);
    applyIcons(btnPP); applyIcons(btnPP2);
    v.classList.toggle('vxp-playing', !vd.paused);
  }
  function setRate(r) {
    vd.playbackRate = r;
    rateBtn.textContent = (r % 1 === 0 ? r : r.toFixed(2).replace(/0$/, '')) + 'x';
    try { localStorage.setItem('vx_vid_rate', String(r)); } catch (e) {}
  }
  function toggle() { if (vd.paused) { vd.play().catch(() => {}); } else { vd.pause(); } }
  function seekTo(t) { try { vd.currentTime = Math.max(0, Math.min(dur() || 0, t)); } catch (e) {} setFill(); }
  vd.addEventListener('timeupdate', setFill);
  vd.addEventListener('progress', () => {
    try { if (vd.buffered.length) buf.style.width = (vd.buffered.end(vd.buffered.length - 1) / (dur() || 1) * 100) + '%'; } catch (e) {}
  });
  vd.addEventListener('loadedmetadata', setFill);
  /* Remember playback position per video */
  const posKey = 'vx_vidpos_' + (real || '').slice(-40);
  try { const saved = parseFloat(localStorage.getItem(posKey) || '0'); if (saved > 1) vd.currentTime = saved; } catch (e) {}
  vd.addEventListener('timeupdate', () => { try { localStorage.setItem(posKey, String(vd.currentTime)); } catch (e) {} });
  vd.addEventListener('play', paintPP);
  vd.addEventListener('pause', paintPP);
  vd.addEventListener('volumechange', () => {
    const silent = vd.muted || vd.volume === 0;
    btnMute.innerHTML = ic(silent ? 'volume-x' : 'volume-2'); applyIcons(btnMute);
    if (volRange) volRange.value = String(silent ? 0 : vd.volume);
    v.classList.toggle('vxp-muted', silent);
    try { localStorage.setItem('vx_vid_volume', String(vd.volume)); localStorage.setItem('vx_vid_muted', vd.muted ? '1' : '0'); } catch (e) {}
  });
  vd.addEventListener('error', () => { toast('پخش این ویدیو ممکن نیست'); });

  btnPP.onclick = toggle; btnPP2.onclick = toggle;
  const b10 = $('[data-a="b10"]'), f10 = $('[data-a="f10"]');
  if (b10) b10.onclick = () => seekTo(vd.currentTime - 10);
  if (f10) f10.onclick = () => seekTo(vd.currentTime + 10);
  if (volRange) {
    volRange.value = String(vd.muted ? 0 : (isFinite(vd.volume) ? vd.volume : 1));
    volRange.addEventListener('input', () => {
      vd.volume = Math.max(0, Math.min(1, parseFloat(volRange.value) || 0));
      if (vd.volume > 0 && vd.muted) vd.muted = false;
    });
  }
  btnMute.onclick = () => { vd.muted = !vd.muted; if (!vd.muted && vd.volume === 0) vd.volume = 1; };
  const menu = $('.vxp-menu'), moreBtn = $('[data-a="more"]');
  const closeMenu = () => { if (menu) menu.hidden = true; };
  if (moreBtn) moreBtn.onclick = (e) => { e.stopPropagation(); if (menu) menu.hidden = !menu.hidden; };
  let loopOn = false;
  if (menu) menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    e.stopPropagation();
    const what = b.dataset.m;
    closeMenu();
    if (what === 'dl') {
      doDownload();
    } else if (what === 'pip') {
      if (!document.pictureInPictureEnabled) { toast('تصویر در تصویر پشتیبانی نمی‌شود'); return; }
      try {
        if (document.pictureInPictureElement) document.exitPictureInPicture();
        else if (vd.requestPictureInPicture) vd.requestPictureInPicture().catch(() => toast('تصویر در تصویر در این مرورگر ممکن نیست'));
        else toast('تصویر در تصویر پشتیبانی نمی‌شود');
      } catch (err) { toast('تصویر در تصویر پشتیبانی نمی‌شود'); }
    } else if (what === 'rot') {
      const deg = (((v.dataset.deg | 0) + 90) % 360);
      v.dataset.deg = deg;
      vd.style.transform = 'rotate(' + deg + 'deg)';
      v.classList.toggle('vxp-rot90', deg === 90 || deg === 270);
    } else if (what === 'share') {
      if (navigator.share) navigator.share({ title: name, url: real }).catch(() => {});
      else toast('اشتراک‌گذاری پشتیبانی نمی‌شود');
    } else if (what === 'loop') {
      loopOn = !loopOn;
      vd.loop = loopOn;
      toast(loopOn ? 'تکرار روشن شد' : 'تکرار خاموش شد');
    } else if (what === 'edit') {
      close(); openVideoEditor(real);
    } else if (what === 'gif') {
      close(); openGifConverter(real);
    }
  });
  const onDocDown = (e) => {
    if (!menu || menu.hidden) return;
    if (menu.contains(e.target) || (moreBtn && moreBtn.contains(e.target))) return;
    closeMenu();
  };
  document.addEventListener('pointerdown', onDocDown, true);
  const fsIcon = () => { const full = document.fullscreenElement === v || document.fullscreenElement === vd; btnFs.innerHTML = ic(full ? 'minimize' : 'maximize'); applyIcons(btnFs); };
  btnFs.onclick = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (v.requestFullscreen) v.requestFullscreen().catch(() => toast('تمام‌صفحه ممکن نیست'));
      else if (vd.webkitEnterFullscreen) vd.webkitEnterFullscreen();
    } catch (e) { toast('تمام‌صفحه ممکن نیست'); }
  };
  document.addEventListener('fullscreenchange', fsIcon);
  const dlBtn = $('[data-a="dl"]');
  const doDownload = () => { const a = document.createElement('a'); a.href = real; a.download = name; a.click(); };
  if (dlBtn) dlBtn.onclick = doDownload;
  const picBtn = $('[data-a="pic"]');
  const togglePip = () => {
    try {
      if (document.pictureInPictureElement) document.exitPictureInPicture();
      else if (vd.requestPictureInPicture) vd.requestPictureInPicture().catch(() => toast('تصویر در تصویر در این مرورگر ممکن نیست'));
      else toast('تصویر در تصویر پشتیبانی نمی‌شود');
    } catch (err) { toast('تصویر در تصویر پشتیبانی نمی‌شود'); }
  };
  if (picBtn) { if (!document.pictureInPictureEnabled) picBtn.style.display = 'none'; else picBtn.onclick = togglePip; }
  /* Caption display — Telegram keeps it just above the controls. */
  if (metaInfo.caption) {
    const captionEl = document.createElement('div');
    captionEl.className = 'vxp-caption';
    captionEl.textContent = metaInfo.caption;
    stage.appendChild(captionEl);
  }

  /* ---------- منوی سرعت ---------- */
  let pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  rateBtn.onclick = (e) => {
    e.stopPropagation();
    if (pop) { closePop(); return; }
    pop = document.createElement('div');
    pop.className = 'vxp-pop';
    VXP_RATES.forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vxp-pop-item' + (vd.playbackRate === r ? ' active' : '');
      b.innerHTML = ic(r < 1 ? 'rewind' : r > 1 ? 'fast-forward' : 'play') + '<span>' + r + 'x</span>';
      b.onclick = () => { setRate(r); closePop(); };
      pop.appendChild(b);
    });
    v.appendChild(pop);
    const r = rateBtn.getBoundingClientRect();
    pop.style.bottom = (v.clientHeight - r.top + 8) + 'px';
    pop.style.insetInlineStart = '8px';
    const ph = pop.offsetHeight;
    if (r.top - ph - 8 < 8) { pop.style.bottom = ''; pop.style.top = (r.bottom + 8) + 'px'; }
  };

  /* ---------- نوار پیشرفت: کلیک و کشیدن ---------- */
  const progSeek = (e) => {
    const r = prog.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    if (dur()) seekTo(p * dur());
  };
  let dragging = false;
  prog.addEventListener('pointerdown', (e) => { dragging = true; prog.setPointerCapture(e.pointerId); progSeek(e); });
  prog.addEventListener('pointermove', (e) => { if (dragging) progSeek(e); });
  const endDrag = () => { dragging = false; };
  prog.addEventListener('pointerup', endDrag);
  prog.addEventListener('pointercancel', endDrag);

  /* ---------- نگه‌داشتن چپ/راست = جست‌وجو؛ بالا/پایین = سرعت ---------- */
  const HOLD_MS = 180;
  let hold = null, scrub = null, scrubRaf = 0, wasPlaying = false, tapMoved = false, vxpGesture = false;
  let pendingTap = null;
  const clearPendingTap = () => { if (pendingTap) { clearTimeout(pendingTap.timer); pendingTap = null; } };
  function tapHud(side) {
    hud.hidden = false;
    hudDir.innerHTML = ic(side < 0 ? 'rewind' : 'fast-forward') + '<span>' + (side < 0 ? '۱۰ ثانیه عقب' : '۱۰ ثانیه جلو') + '</span>';
    hudRate.textContent = '10s';
    hudTime.textContent = vxpFmt(vd.currentTime);
    clearTimeout(hud._tapTimer);
    hud._tapTimer = setTimeout(() => { hud.hidden = true; }, 700);
  }
  const zoneOf = (x) => (x < stage.getBoundingClientRect().width / 2 ? -1 : 1);
  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button, .vxp-prog, .vxp-pop')) return;
    closePop();
    const dir = zoneOf(e.clientX);
    const isTouch = e.pointerType === 'touch';
    tapMoved = false;
    hold = setTimeout(() => {
      hold = null;
      startScrub(dir, e.clientY);
    }, HOLD_MS);
    const move = (ev) => {
      if (scrub) { updateScrub(ev.clientY); return; }
      const dxm = ev.clientX - e.clientX, dym = ev.clientY - e.clientY;
      if (hold && (Math.abs(dxm) > 8 || Math.abs(dym) > 8)) { clearTimeout(hold); hold = null; }
      if (!scrub && Math.abs(dxm) > 70 && Math.abs(dym) < 40) { tapMoved = true; vxpGo(v, real, dxm < 0 ? 1 : -1); }
    };
    const up = (ev) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      if (hold) {
        clearTimeout(hold); hold = null;
        if (!tapMoved) {
          /* A tap on the left/right third waits one beat: a second tap there
             seeks ±10s (Telegram mobile), otherwise it toggles playback. */
          const x = (ev && typeof ev.clientX === 'number') ? ev.clientX : e.clientX;
          const r = stage.getBoundingClientRect();
          const rel = x - r.left;
          const side = isTouch ? (rel < r.width / 3 ? -1 : (rel > r.width * 2 / 3 ? 1 : 0)) : 0;
          if (side && pendingTap && pendingTap.side === side && Date.now() - pendingTap.t < 340) {
            clearPendingTap();
            seekTo(vd.currentTime + side * 10);
            tapHud(side);
          } else if (side) {
            clearPendingTap();
            pendingTap = { side: side, t: Date.now(), timer: setTimeout(() => { pendingTap = null; toggle(); }, 320) };
          } else {
            clearPendingTap();
            toggle();
          }
        }
      }
      if (scrub) endScrub();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }
  function startScrub(dir, y0) {
    clearPendingTap();
    vxpGesture = true;
    wasPlaying = !vd.paused;
    if (dir > 0) {
      scrub = { dir: dir, y0: y0, rate: 2, from: vd.currentTime, t: 0, mode: 'boost', prevRate: vd.playbackRate };
      if (vd.paused) { vd.play().catch(() => {}); }
      v.classList.add('vxp-scrub');
      hud.hidden = false;
      hudRate.textContent = '2x';
      paintHud();
      try { vd.playbackRate = 2; } catch (e) {}
      return;
    }
    scrub = { dir: dir, y0: y0, rate: 1, from: vd.currentTime, t: 0, mode: 'seek' };
    vd.pause();
    v.classList.add('vxp-scrub');
    hud.hidden = false;
    hudRate.textContent = '1x';
    paintHud();
    const step = (now) => {
      if (!scrub) return;
      const dt = Math.min(0.05, (now - (scrub.last || now)) / 1000);
      scrub.last = now;
      scrub.t += dir * scrub.rate * dt;
      seekTo(scrub.from + scrub.t);
      paintHud();
      scrubRaf = requestAnimationFrame(step);
    };
    scrubRaf = requestAnimationFrame(step);
  }
  function updateScrub(y) {
    if (!scrub) return;
    const dy = scrub.y0 - y;
    if (scrub.mode === 'boost') {
      const idx = Math.max(-6, Math.min(10, Math.round(dy / 26)));
      let r = 2 * Math.pow(1.6, idx);
      r = Math.max(0.5, Math.min(8, r));
      scrub.rate = r;
      try { vd.playbackRate = r; } catch (e) {}
      paintHud();
      return;
    }
    const steps = Math.round(dy / 26);
    const idx = Math.max(-4, Math.min(8, steps));
    scrub.rate = Math.pow(1.6, idx);
    paintHud();
  }
  function paintHud() {
    if (!scrub) return;
    const back = scrub.t < 0;
    hudDir.innerHTML = ic(scrub.dir < 0 ? 'rewind' : 'fast-forward')
      + '<span>' + (scrub.dir < 0 ? 'عقب' : 'جلو') + '</span>'
      + (scrub.rate >= 1.001 ? ic('chevrons-up') : ic('chevrons-down'));
    hudRate.textContent = (scrub.rate >= 10 ? scrub.rate.toFixed(0) : scrub.rate.toFixed(1)) + 'x';
    const d = dur();
    hudTime.textContent = vxpFmt(Math.max(0, Math.min(d || 0, scrub.from + scrub.t))) + ' / ' + vxpFmt(d);
    hud.classList.toggle('back', back);
  }
  function endScrub() {
    if (scrubRaf) cancelAnimationFrame(scrubRaf);
    const s = scrub;
    scrubRaf = 0; scrub = null;
    v.classList.remove('vxp-scrub');
    hud.hidden = true;
    if (s && s.mode === 'boost') {
      try { vd.playbackRate = s.prevRate; } catch (e) {}
      if (s.wasPlaying) { vd.play().catch(() => {}); } else { try { vd.pause(); } catch (e) {} }
      return;
    }
    if (wasPlaying) vd.play().catch(() => {});
  }
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- کیبورد ---------- */
  const onKey = (e) => {
    if (!document.body.contains(v)) { document.removeEventListener('keydown', onKey); return; }
    const k = e.key;
    if (k === ' ' || k === 'k' || k === 'K') { toggle(); e.preventDefault(); }
    else if (k === 'ArrowRight') { seekTo(vd.currentTime + 5); e.preventDefault(); }
    else if (k === 'ArrowLeft') { seekTo(vd.currentTime - 5); e.preventDefault(); }
    else if (k === 'ArrowUp') { vd.muted = false; vd.volume = Math.min(1, vd.volume + 0.1); e.preventDefault(); }
    else if (k === 'ArrowDown') { vd.volume = Math.max(0, vd.volume - 0.1); if (vd.volume === 0) vd.muted = true; e.preventDefault(); }
    else if (k === 'm' || k === 'M') { vd.muted = !vd.muted; }
    else if (k === 'f' || k === 'F') { btnFs.click(); }
    else if (k === 'j' || k === 'J') { seekTo(vd.currentTime - 10); }
    else if (k === 'l' || k === 'L') { seekTo(vd.currentTime + 10); }
    else if (k === 'Escape' || k === 'Esc') { if (menu && !menu.hidden) closeMenu(); else close(); }
  };
  document.addEventListener('keydown', onKey);

  /* ---------- بستن ---------- */
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(hintTimer);
    clearPendingTap();
    if (scrubRaf) cancelAnimationFrame(scrubRaf);
    closePop();
    closeMenu();
    try { vd.pause(); } catch (e) {}
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', fsIcon);
    document.removeEventListener('pointerdown', onDocDown, true);
    if (document.fullscreenElement === v) { try { document.exitFullscreen(); } catch (e) {} }
    v.remove();
    vxOverlayClose();
  }
  v._vxClose = close;
  $('[data-a="close"]').onclick = close;
  setRate(1);
  setFill();
  paintPP();
  vd.play().catch(() => {});
  /* Auto-hide is wired after the showControls() definition below; calling it
     earlier would hit idleTimer's temporal dead zone. */
  /* Swipe down to close */
  let swipeStartY = 0, swiping = false;
  stage.addEventListener('touchstart', (e) => {
    if (e.target.closest && e.target.closest('button, .vxp-prog, .vxp-pop')) return;
    if (e.touches.length === 1) { swipeStartY = e.touches[0].clientY; swiping = true; vxpGesture = false; }
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!swiping) return;
    swiping = false;
    if (vxpGesture) { vxpGesture = false; return; }
    const dy = e.changedTouches[0].clientY - swipeStartY;
    if (dy > 120) close();
  });
  /* Long-press for 2x speed is handled by hold-to-boost above; no extra timer. */
  /* Error retry */
  vd.addEventListener('error', () => {
    toast('پخش این ویدیو ممکن نیست');
    const errBtn = document.createElement('button');
    errBtn.className = 'vxp-ib';
    errBtn.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:auto;padding:8px 16px;border-radius:8px;background:var(--danger);color:var(--on-danger);z-index:var(--z-local-10);';
    errBtn.textContent = 'تلاش دوباره';
    errBtn.onclick = () => { errBtn.remove(); vd.load(); vd.play().catch(() => {}); };
    stage.appendChild(errBtn);
  });
  /* ---------- Auto-hide controls after inactivity ---------- */
  let idleTimer = 0;
  function showControls() { v.classList.remove('vxp-idle'); clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (!vd.paused) v.classList.add('vxp-idle'); }, 3000); }
  ['mousemove','pointerdown','touchstart','keydown'].forEach((ev) => v.addEventListener(ev, showControls, { passive: true }));
  vd.addEventListener('play', showControls); vd.addEventListener('pause', () => { v.classList.remove('vxp-idle'); clearTimeout(idleTimer); });
  showControls();
  return v;
}

/* VIEWER — custom, swipe up/down to dismiss, uses cached blob if available */
function openViewerBase(src, kind, origUrl) {
  if (kind === 'video') return openVideoPlayer(src, origUrl);
  const v = document.createElement('div'); v.className = 'viewer';
  const useSrc = src;
  const escSrc = esc(useSrc);
  v.innerHTML = '<img src="' + escSrc + '" draggable="false"><div class="v-close">' + ic('x') + '</div>';
  document.body.appendChild(v); luc();
  applyIcons(v);
  vxOverlayOpen();
  let closed = false;
  const closeImg = () => { if (closed) return; closed = true; cleanup(); v.remove(); vxOverlayClose(); };
  v._vxClose = closeImg;
  v.querySelector('.v-close').onclick = (e) => { e.stopPropagation(); closeImg(); };
  v.onclick = (e) => { if (e.target === v) closeImg(); };
  // swipe up/down to dismiss, left/right to navigate media
  let sy = 0, sx = 0, dy = 0, dx = 0, dragging = false;
  const el = v.querySelector('img');
  const onDown = (e) => { dragging = true; sx = (e.touches ? e.touches[0].clientX : e.clientX); sy = (e.touches ? e.touches[0].clientY : e.clientY); v.style.transition = 'none'; };
  const onMove = (e) => { if (!dragging) return; const x = (e.touches ? e.touches[0].clientX : e.clientX); const y = (e.touches ? e.touches[0].clientY : e.clientY); dy = y - sy; dx = x - sx; if (el) { if (Math.abs(dx) > Math.abs(dy)) el.style.transform = 'translateX(' + dx + 'px)'; else el.style.transform = 'translateY(' + dy + 'px) scale(' + (1 - Math.min(0.2, Math.abs(dy) / 600)) + ')'; v.style.background = 'rgba(0,0,0,' + (0.9 - Math.min(0.5, Math.abs(dy) / 400)) + ')'; } };
  const onUp = () => { if (!dragging) return; dragging = false; v.style.transition = ''; if (Math.abs(dy) > 90) closeImg(); else if (Math.abs(dx) > 80 && Math.abs(dy) < 50) { const step = dx < 0 ? 1 : -1; vxpGo(v, origUrl || useSrc, step); } else { if (el) el.style.transform = ''; v.style.background = ''; } dy = 0; dx = 0; };
  v.addEventListener('touchstart', onDown, { passive: true }); v.addEventListener('touchmove', onMove, { passive: true }); v.addEventListener('touchend', onUp);
  v.addEventListener('mousedown', onDown); window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  // cleanup on remove
  const cleanup = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); document.removeEventListener('keydown', escH); };
  // esc close
  const escH = (e) => { if (e.key === 'Escape') closeImg(); };
  document.addEventListener('keydown', escH);
  return v;
}

/* IN-APP DIALOGS (موبایل: بدون prompt/confirm مرورگر که روی iOS باز نمی‌شود) */
function uPrompt(title, initial, placeholder) {
  return new Promise((resolve) => {
    const pop = document.createElement('div'); pop.className = 'u-pop';
    pop.innerHTML = '<div class="u-pop-box"><div class="u-pop-title">' + esc(title) + '</div><input class="inp" data-k="inp" value="' + esc(initial || '') + '" placeholder="' + esc(placeholder || '') + '"><div class="u-pop-actions"><button class="btn sm ghost" data-k="0">انصراف</button><button class="btn sm" data-k="1">تأیید</button></div></div>';
    const inp = pop.querySelector('[data-k="inp"]');
    pop.querySelector('[data-k="0"]').onclick = () => { pop.remove(); resolve(null); };
    pop.querySelector('[data-k="1"]').onclick = () => { const v = inp.value; pop.remove(); resolve(v); };
    document.body.appendChild(pop);
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') pop.querySelector('[data-k="1"]').click(); if (e.key === 'Escape') pop.querySelector('[data-k="0"]').click(); });
  });
}
function uConfirm(message) {
  return new Promise((resolve) => {
    const pop = document.createElement('div'); pop.className = 'u-pop';
    pop.innerHTML = '<div class="u-pop-box"><div class="u-pop-title">' + esc(message) + '</div><div class="u-pop-actions"><button class="btn sm ghost" data-k="0">انصراف</button><button class="btn sm" data-k="1">تأیید</button></div></div>';
    pop.querySelector('[data-k="0"]').onclick = () => { pop.remove(); resolve(false); };
    pop.querySelector('[data-k="1"]').onclick = () => { pop.remove(); resolve(true); };
    document.body.appendChild(pop);
  });
}
function uConfirmCb(title, options) {
  return new Promise((resolve) => {
    const pop = document.createElement('div'); pop.className = 'u-pop';
    let rows = '';
    for (const o of options) rows += '<label class="u-pop-check"><input type="checkbox" data-k="' + esc(o.key) + '"' + (o.checked ? ' checked' : '') + '><span>' + esc(o.label) + '</span></label>';
    pop.innerHTML = '<div class="u-pop-box"><div class="u-pop-title">' + esc(title) + '</div><div class="u-pop-checks">' + rows + '</div><div class="u-pop-actions"><button class="btn sm ghost" data-k="0">انصراف</button><button class="btn sm danger" data-k="1">تأیید</button></div></div>';
    pop.querySelector('[data-k="0"]').onclick = () => { pop.remove(); resolve(null); };
    pop.querySelector('[data-k="1"]').onclick = () => {
      const out = {};
      for (const o of options) out[o.key] = !!pop.querySelector('[data-k="' + o.key + '"]').checked;
      pop.remove(); resolve(out);
    };
    document.body.appendChild(pop);
  });
}

/* ---------- حذف پیام: برای همه یا فقط برای من ---------- */
/* اگر تیک «برای طرف مقابل هم حذف شود» زده شود پیام از سرور پاک می‌شود،
   وگرنه فقط همین‌جا مخفی می‌ماند (سرور آن را از تاریخچه‌ی من فیلتر می‌کند). */
function deleteScopeLabel() {
  const rid = state.room || '';
  if (rid.startsWith('dm:')) {
    const other = rid.slice(3).split('|').find((p) => p !== state.me.username);
    if (!other || other === BOT_USERNAME || other === state.me.username) return null;
    const u = (state.users || []).find((x) => x.username === other);
    return 'برای ' + ((u && (u.displayName || u.username)) || other) + ' هم حذف شود';
  }
  if (rid.startsWith('group:')) return 'برای همه حذف شود';
  return null;
}
async function askDeleteScope(title) {
  const label = deleteScopeLabel();
  if (!label) {
    if (!(await uConfirm(title || 'حذف شود؟'))) return null;
    return { forEveryone: true };
  }
  const r = await uConfirmCb(title || 'حذف پیام؟', [{ key: 'all', label, checked: true }]);
  if (!r) return null;
  return { forEveryone: !!r.all };
}
function sendDeleteMsg(id, forEveryone) {
  if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify({ type: 'delete-message', roomId: state.room, id, forEveryone: forEveryone !== false }));
}
/* NEW MENU */
function openNewMenu(anchor) {
  vxMenu(anchor || $('cl-new'), [
    { id: 'dm', icon: 'user-plus', label: 'چت خصوصی جدید', onSelect: startDM },
    { id: 'group', icon: 'users', label: 'گروه جدید', onSelect: () => startGroup() },
    { id: 'channel', icon: 'megaphone', label: 'کانال جدید', onSelect: () => startGroup(true) },
  ], 'چت جدید');
}
async function startDM() { const who = await uPrompt('نام کاربری مقابل (مثلاً ali):'); if (!who) return; let other = (who + '').replace('@', '').trim(); if (!other) return; if (other.toLowerCase() === state.me.username.toLowerCase()) { toast('با خودت نمیتونی چت کنی!'); return; } if (other !== BOT_USERNAME && !state.me.isAdmin && !getContacts()[other]) { try { const r = await api('/api/users/exists/' + encodeURIComponent(other)); if (r.status === 404) { toast('چنین کاربری ثبت نشده'); return; } if (r.ok) { const j = await r.json(); other = j.username || other; } } catch (e) { } } const rid = 'dm:' + [state.me.username, other].sort().join('|'); if (state.me.isAdmin || getContacts()[other] || other === BOT_USERNAME) { openRoom(rid); } else { const c = getContacts(); const cu = (state.users || []).find((u) => u.username === other); c[other] = (cu && cu.displayName) || other; saveContacts(c); openRoom(rid); } }
function openDM(other) {
  if (other === state.me.username) return;
  const rid = 'dm:' + [state.me.username, other].sort().join('|');
  if (!state.me.isAdmin && !getContacts()[other] && other !== BOT_USERNAME) { const c = getContacts(); c[other] = (state.users.find((u) => u.username === other) || {}).displayName || other; saveContacts(c); }
  switchNav('chats'); openRoom(rid);
}
/* ── Contacts (Telegram-mobile parity) ───────────────────────────────
   Centered title + search/sort actions live in .view-head; the body is a
   plain full-width list: Invite Friends, Recent Calls, one sort divider,
   then rows with a last-seen subtitle. No cards, no per-row button rows. */
function vxContactSeenWhen(ts) {
  const t = Number(ts || 0);
  if (!t) return '';
  const d = new Date(t), now = new Date();
  const fmtTime = () => { try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(d); } catch (e) { return ''; } };
  if (d.toDateString() === now.toDateString()) return fmtTime();
  const y = new Date(now.getTime() - 86400000);
  if (d.toDateString() === y.toDateString()) return 'دیروز';
  try { return new Intl.DateTimeFormat('fa-IR', { month: 'long', day: 'numeric' }).format(d); } catch (e) { return d.toLocaleDateString('fa-IR'); }
}
function vxContactSeenText(u) {
  if (!u) return '';
  if (u.banned) return 'مسدود';
  if (u.online) return 'آنلاین';
  const t = Number(u.lastSeen || 0);
  if (t > 0) return 'آخرین بازدید ' + vxContactSeenWhen(t);
  return '@' + (u.username || '');
}
function renderContacts(wrap) {
  let contactSort = 'seen';
  try { contactSort = localStorage.getItem('vx_contact_sort') === 'name' ? 'name' : 'seen'; } catch (e) {}
  let currentList = [];
  wrap.innerHTML = '<div class="vx-contacts-split">'
    + '<div class="tg-clist-page">'
    + '<div class="tg-clist-actions">'
    + '<button type="button" class="tg-clrow" id="ct-invite"><span class="tg-clrow-ic is-invite">' + ic('user-plus') + '</span><span class="tg-clrow-tx">دعوت دوستان</span></button>'
    + '<button type="button" class="tg-clrow" id="ct-calls"><span class="tg-clrow-ic is-calls">' + ic('phone') + '</span><span class="tg-clrow-tx">تماس‌های اخیر</span></button>'
    + '</div>'
    + '<div class="tg-csearch hidden" id="ct-searchwrap"><input id="ct-search" class="tg-csearch-inp" placeholder="جستجوی نام یا آیدی…" autocomplete="off" aria-label="جستجوی مخاطب"></div>'
    + '<div id="ct-results" class="ct-results"></div>'
    + '<div class="tg-clist-divider" id="ct-divider">مرتب‌شده بر اساس آخرین بازدید</div>'
    + '<div id="ct-list" class="tg-clist" role="list"></div>'
    + '</div>'
    + '<aside class="vx-contact-preview" id="ct-preview" aria-live="polite"></aside>'
    + '</div>';
  const listEl = wrap.querySelector('#ct-list');
  const resultsEl = wrap.querySelector('#ct-results');
  const dividerEl = wrap.querySelector('#ct-divider');
  const searchWrap = wrap.querySelector('#ct-searchwrap');
  const searchInp = wrap.querySelector('#ct-search');
  const previewEl = wrap.querySelector('#ct-preview');
  wrap.querySelector('#ct-invite').onclick = showInviteLink;
  wrap.querySelector('#ct-calls').onclick = showRecentCalls;
  const hasAside = () => false; /* Phase 5: contacts is the phone list; a tap opens the chat. */

  /* Master/detail: the list keeps its Telegram rows; the detail pane shows the
     selected person instead of leaving two thirds of a desktop pane empty. */
  const previewHTML = (u) => {
    if (!u) {
      return '<div class="vx-cprev-empty">'
        + '<div class="vx-cprev-glow" aria-hidden="true"></div>'
        + '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20.2 12a8.2 8.2 0 1 1-3.3-6.6"/><path d="M12 7.4a4.6 4.6 0 1 0 4.4 5.9"/></svg></span>'
        + '<div class="vx-cprev-empty-t">یک مخاطب را انتخاب کنید</div>'
        + '<div class="vx-cprev-empty-s">پروفایل، وضعیت و راه‌های تماس اینجا نمایش داده می‌شود.</div>'
        + '<button type="button" class="vx-cprev-primary" id="ct-prev-invite">' + ic('user-plus') + ' دعوت دوستان</button>'
        + '</div>';
    }
    const online = !!u.online && !u.banned;
    const sub = vxContactSeenText(u);
    const hasMember = (g, uname) => Array.isArray(g.members) && g.members.some((m) => (typeof m === 'string' ? m : (m && m.username)) === uname);
    const sharedGroups = (state.groups || []).filter((g) => hasMember(g, u.username));
    const sharedMedia = [];
    Object.keys(state.rooms || {}).forEach((rid) => {
      const r = state.rooms[rid];
      if (!r || !Array.isArray(r.messages)) return;
      const isDM = rid.indexOf('dm:') === 0 && rid.slice(3).split('|').indexOf(u.username) !== -1;
      const g = rid.indexOf('group:') === 0 ? (state.groups || []).find((x) => 'group:' + x.id === rid) : null;
      const inGroup = !!(g && hasMember(g, u.username));
      if (!isDM && !inGroup) return;
      r.messages.forEach((m) => {
        if ((m.kind === 'image' || m.kind === 'gif') && (m.src || m.url)) sharedMedia.push(m);
      });
    });
    const mediaHtml = sharedMedia.slice(-4).reverse().map((m) => '<img src="' + escAttr(m.src || m.url) + '" alt="">').join('');
    const groupsHtml = sharedGroups.slice(0, 4).map((g) => '<div class="vx-cprev-row"><span class="k">' + esc(g.name || 'گروه') + '</span><span class="v">' + esc(String((g.members || []).length)) + ' عضو</span></div>').join('');
    return '<div class="vx-cprev-card">'
      + '<div class="vx-cprev-hero">' + avatarEl(u, 'lg').outerHTML
      + '<div class="vx-cprev-nm">' + esc(u.displayName || u.username) + '</div>'
      + '<div class="vx-cprev-sub' + (online ? ' is-online' : '') + '">' + esc(sub) + '</div>'
      + '</div>'
      + '<div class="vx-cprev-actions">'
      + '<button type="button" class="vx-cprev-primary" data-act="dm">' + ic('message-circle') + ' ارسال پیام</button>'
      + '<button type="button" class="vx-cprev-ghost" data-act="profile">' + ic('user') + ' پروفایل</button>'
      + '</div>'
      + '<div class="vx-cprev-rows">'
      + '<div class="vx-cprev-row"><span class="k">نام کاربری</span><span class="v">@' + esc(u.username || '') + '</span></div>'
      + '<div class="vx-cprev-row"><span class="k">وضعیت</span><span class="v">' + esc(u.banned ? 'مسدود' : online ? 'آنلاین' : 'آفلاین') + '</span></div>'
      + (Number(u.lastSeen || 0) ? '<div class="vx-cprev-row"><span class="k">آخرین بازدید</span><span class="v">' + esc(vxContactSeenText(u).replace('آخرین بازدید ', '')) + '</span></div>' : '')
      + '</div>'
      + '<div class="vx-cprev-sec"><div class="vx-cprev-sec-h">رسانه‌های مشترک</div>'
      + (mediaHtml ? '<div class="vx-cprev-media">' + mediaHtml + '</div>' : '<div class="vx-cprev-hint">هنوز رسانه‌ای رد و بدل نشده است.</div>')
      + '</div>'
      + '<div class="vx-cprev-sec"><div class="vx-cprev-sec-h">گروه‌های مشترک</div>'
      + (groupsHtml ? '<div class="vx-cprev-rows">' + groupsHtml + '</div>' : '<div class="vx-cprev-hint">گروه مشترکی ندارید.</div>')
      + '</div>'
      + '</div>';
  };
  let selectedU = null;
  const drawPreview = (u) => {
    selectedU = u || null;
    if (!previewEl) return;
    previewEl.innerHTML = previewHTML(u);
    listEl.querySelectorAll('.tg-contact-item').forEach((it) => it.classList.toggle('is-selected', !!u && it.dataset.u === u.username));
    applyIcons(previewEl);
    const dm = previewEl.querySelector('[data-act="dm"]');
    if (dm && u) dm.onclick = () => openDM(u.username);
    const pf = previewEl.querySelector('[data-act="profile"]');
    if (pf && u) pf.onclick = () => openProfile(u.username);
    const invite = previewEl.querySelector('#ct-prev-invite');
    if (invite) invite.onclick = showInviteLink;
  };


  const sortRows = (list) => {
    const arr = list.slice();
    if (contactSort === 'name') {
      arr.sort((a, b) => String(a.displayName || a.username || '').localeCompare(String(b.displayName || b.username || ''), 'fa'));
    } else {
      arr.sort((a, b) => {
        const ao = a.online && !a.banned ? 1 : 0, bo = b.online && !b.banned ? 1 : 0;
        if (ao !== bo) return bo - ao;
        const at = Number(a.lastSeen || 0), bt = Number(b.lastSeen || 0);
        if (at !== bt) return bt - at;
        return String(a.displayName || a.username || '').localeCompare(String(b.displayName || b.username || ''), 'fa');
      });
    }
    return arr;
  };

  const draw = (list) => {
    list = (list || []).filter((u) => u && u.username !== state.me.username);
    currentList = list;
    dividerEl.textContent = contactSort === 'name' ? 'مرتب‌شده بر اساس نام' : 'مرتب‌شده بر اساس آخرین بازدید';
    if (!list.length) {
      vxEmptyPane(listEl, {
        title: 'هنوز مخاطبی ثبت نشده',
        sub: 'از دکمهٔ «چت جدید» گفتگو بسازید یا با جستجو آیدی کاربر را پیدا کنید.',
        action: 'چت جدید', actionIcon: 'user-plus',
        onAction: () => { const b = $('cl-new'); if (b) b.click(); else toast('از منوی کناری یک گفتگو بسازید'); }
      });
      if (hasAside()) drawPreview(null);
      return;
    }
    const rowHTML = (u) => {
      const online = !!u.online && !u.banned;
      const av = avatarEl(u, 'md').outerHTML;
      const sub = vxContactSeenText(u);
      return '<div class="tg-clrow tg-contact-item" data-u="' + esc(u.username) + '"' + (online ? ' data-online="1"' : '')
        + ' role="listitem" tabindex="0" aria-label="' + escAttr(u.displayName || u.username) + '، ' + escAttr(sub) + '">'
        + '<span class="ci-av">' + av + (online ? '<span class="ci-on" aria-label="آنلاین"></span>' : '') + '</span>'
        + '<div class="ci-body"><div class="ci-name">' + esc(u.displayName || u.username) + (u.isAdmin ? ' <span class="badge adm">ادمین</span>' : '') + (u.banned ? ' <span class="badge ban">مسدود</span>' : '') + '</div>'
        + '<div class="ci-sub">' + esc(sub) + '</div></div>'
        + '</div>';
    };
    listEl.innerHTML = sortRows(list).map(rowHTML).join('');
    listEl.querySelectorAll('.tg-contact-item').forEach((it) => {
      const u = it.dataset.u;
      const user = list.find((x) => x.username === u) || { username: u };
      const open = () => openDM(u);
      /* Desktop: click selects the detail pane, double-click/Enter opens the
         chat. Phones keep the original single-tap behaviour. */
      it.onclick = (e) => { if (e.target.closest('[data-act]')) return; if (hasAside()) drawPreview(user); else open(); };
      it.ondblclick = () => { if (hasAside()) open(); };
      it.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); open(); } else if (e.key === 'ContextMenu') { e.preventDefault(); contactActionSheet(u, it); } };
      /* Long-press / right-click keeps admin + profile actions available without
         putting buttons on every row (Telegram rows are plain). */
      let lp = null, moved = false;
      it.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        moved = false;
        lp = setTimeout(() => { lp = null; if (!moved) contactActionSheet(u, it); }, 520);
      });
      it.addEventListener('pointermove', () => { moved = true; if (lp) { clearTimeout(lp); lp = null; } });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => it.addEventListener(ev, () => { if (lp) { clearTimeout(lp); lp = null; } }));
      it.addEventListener('contextmenu', (e) => { e.preventDefault(); if (lp) { clearTimeout(lp); lp = null; } contactActionSheet(u, it); });
    });
    applyIcons(listEl);
    if (hasAside()) {
      const keep = selectedU && list.find((x) => x.username === selectedU.username);
      drawPreview(keep || sortRows(list)[0] || null);
    }
  };

  /* Header actions (rendered by renderView for this section). */
  const headSearch = $('ct-head-search');
  if (headSearch) headSearch.onclick = () => {
    const show = searchWrap.classList.contains('hidden');
    searchWrap.classList.toggle('hidden', !show);
    if (show) { try { searchInp.focus({ preventScroll: true }); } catch (e) { searchInp.focus(); } }
    else { searchInp.value = ''; resultsEl.innerHTML = ''; }
  };
  const headSort = $('ct-head-sort');
  if (headSort) headSort.onclick = () => {
    contactSort = contactSort === 'seen' ? 'name' : 'seen';
    try { localStorage.setItem('vx_contact_sort', contactSort); } catch (e) {}
    draw(currentList);
    toast(contactSort === 'name' ? 'مرتب‌سازی بر اساس نام' : 'مرتب‌سازی بر اساس آخرین بازدید');
  };

  let timer;
  searchInp.oninput = (e) => {
    const q = e.target.value.trim();
    clearTimeout(timer);
    if (!q) { resultsEl.innerHTML = ''; return; }
    timer = setTimeout(() => {
      api('/api/users/search?q=' + encodeURIComponent(q)).then((r) => r.json()).then((d) => {
        const us = d.users || [];
        if (!us.length) { resultsEl.innerHTML = '<div class="placeholder">کاربری با این آیدی یافت نشد.</div>'; return; }
        resultsEl.innerHTML = us.map((u) => '<div class="tg-clrow tg-search-row" data-u="' + esc(u.username) + '" role="listitem" tabindex="0">' + avatarEl(u, 'md').outerHTML + '<div class="ci-body"><div class="ci-name">' + esc(u.displayName || u.username) + (u.isAdmin ? ' <span class="badge adm">ادمین</span>' : '') + (u.banned ? ' <span class="badge ban">مسدود</span>' : '') + '</div><div class="ci-sub">@' + esc(u.username) + (u.online ? ' • آنلاین' : '') + '</div></div></div>').join('');
        resultsEl.querySelectorAll('.tg-search-row').forEach((row) => {
          const u = row.dataset.u;
          row.onclick = () => { openDM(u); };
          row.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openDM(u); } };
        });
        applyIcons(resultsEl);
      }).catch(() => {});
    }, 250);
  };

  let list = state.me.isAdmin ? (state.users || []) : Object.keys(getContacts()).map((u) => ({ username: u, displayName: getContacts()[u] || u }));
  if (state.me.isAdmin && (!state.users || !state.users.length)) {
    api('/api/admin/users').then((r) => r.json()).then((d) => { if (d.users) { state.users = d.users; draw(state.users); } }).catch(() => {});
  }
  draw(list);
  luc();
}
function contactActionSheet(username, anchor) {
  const u = (state.users || []).find((x) => x.username === username) || { username: username, displayName: getContacts()[username] || username };
  const admin = state.me && state.me.isAdmin;
  const items = [
    { id: 'chat', icon: 'message-circle', label: 'ارسال پیام', onSelect: () => openDM(username) },
    { id: 'profile', icon: 'user', label: 'مشاهده پروفایل', onSelect: () => openProfile(username) },
  ];
  if (admin && username !== state.me.username) {
    items.push({
      id: 'ban', icon: 'user-x', label: u.banned ? 'رفع مسدودی' : 'مسدودسازی', danger: true, separatorBefore: true,
      onSelect: async () => {
        await api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ username: username, banned: !u.banned }) });
        toast('انجام شد');
        renderView('contacts');
      },
    });
  }
  VXMenu.open({
    anchor: anchor || null,
    ariaLabel: escAttr(u.displayName || username),
    headerHTML: avatarEl(u, 'md').outerHTML
      + '<div class="vx-menu-head-tx"><div class="vx-menu-head-nm">' + esc(u.displayName || username) + '</div>'
      + '<div class="vx-menu-head-sub">@' + esc(username) + '</div></div>',
    items: items,
  });
}
function showRecentCalls() {
  const existing = document.getElementById('ct-calls-sheet'); if (existing) existing.remove();
  const rooms = Object.keys(state.rooms || {}).filter((rid) => String(rid).indexOf('dm:') === 0).map((rid) => {
    const r = state.rooms[rid] || {};
    const peer = rid.slice(3).split('|').find((p) => p !== state.me.username) || '';
    const msgs = r.messages || [];
    return { rid: rid, peer: peer, time: msgs.length ? (msgs[msgs.length - 1].time || 0) : 0 };
  }).filter((x) => x.peer).sort((a, b) => b.time - a.time).slice(0, 15);
  const m = document.createElement('div'); m.id = 'ct-calls-sheet'; m.className = 'tg-sheet-backdrop';
  const rows = rooms.length ? rooms.map((x) => {
    const u = (state.users || []).find((z) => z.username === x.peer) || { username: x.peer, displayName: getContacts()[x.peer] || x.peer };
    return '<div class="tg-clrow tg-call-row" data-u="' + esc(x.peer) + '" data-rid="' + esc(x.rid) + '" role="listitem">' + avatarEl(u, 'md').outerHTML
      + '<div class="ci-body"><div class="ci-name">' + esc(u.displayName || x.peer) + '</div><div class="ci-sub">' + (x.time ? 'آخرین تماس ' + vxContactSeenWhen(x.time) : 'تماس صوتی') + '</div></div>'
      + '<button type="button" class="tg-call-btn" data-act="call" aria-label="تماس با ' + escAttr(u.displayName || x.peer) + '">' + ic('phone') + '</button></div>';
  }).join('') : '<div class="vx-empty">' + ic('phone') + '<div class="t">تماسی ثبت نشده</div><div class="s">از یک گفتگوی خصوصی تماس صوتی بگیرید تا اینجا نمایش داده شود.</div></div>';
  m.innerHTML = '<div class="tg-sheet tg-calls-sheet" role="dialog" aria-modal="true" aria-label="تماس‌های اخیر">'
    + '<div class="tg-sheet-title">تماس‌های اخیر</div>' + rows + '</div>';
  document.body.appendChild(m);
  applyIcons(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelectorAll('.tg-call-row').forEach((row) => {
    const peer = row.dataset.u;
    row.onclick = (e) => {
      close();
      if (e.target.closest('[data-act="call"]')) { try { startCall(peer, row.dataset.rid); } catch (err) { toast('امکان برقراری تماس نیست'); } return; }
      openDM(peer);
    };
  });
}

async function syncPhoneContacts() {
  const pickPhones = async () => {
    if (navigator.contacts && navigator.contacts.select) {
      try { const props = await navigator.contacts.select(['name', 'tel'], { multiple: true }); return props.flatMap((c) => c.tel || []); } catch (e) { if (e && e.name === 'NotAllowedError') { toast('دسترسی به مخاطبین رد شد'); return null; } }
    }
    return uPrompt('شماره‌های تلفن مخاطبین را بفرست (با کاما جدا کن)', '', '۰۹۱۲۳۴۵۶۷۸۹، ۰۹۳۵۴۳۲۱۰۹۸');
  };
  const raw = await pickPhones();
  if (!raw) return;
  const phones = (Array.isArray(raw) ? raw : String(raw).split(/[،,;]+/)).map((p) => String(p).trim()).filter(Boolean);
  if (!phones.length) return;
  const uniq = [...new Set(phones)];
  toast('در حال جستجوی مخاطبین…');
  api('/api/contacts/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phones: uniq }) })
    .then((r) => r.json())
    .then((d) => {
      const us = d.users || [];
      if (!us.length) { toast('هیچ‌کدام از مخاطبین شما در وی‌ورتگرام نیستند'); return; }
      const c = getContacts();
      us.forEach((u) => { if (!c[u.username]) c[u.username] = u.displayName || u.username; });
      saveContacts(c);
      state.users = state.users || [];
      us.forEach((u) => { if (!state.users.some((x) => x.username === u.username)) state.users.push(u); });
      toast(us.length + ' مخاطب از دفتر تلفن شما پیدا شد');
      renderView('contacts');
    })
    .catch(() => { toast('خطا در همگام‌سازی مخاطبین'); });
}
function showInviteLink() {
  const base = location.origin;
  const code = (state.me && state.me.username) ? encodeURIComponent(state.me.username) : '';
  const url = base + '/invite?ref=' + code;
  const m = document.createElement('div'); m.className = 'skin-preview-modal' + (isMobile() ? ' mobile' : '');
  m.innerHTML = '<div class="spm-backdrop"></div><div class="spm-card"><div class="spm-head"><b>' + ic('share') + ' دعوت دوستان</b></div><div class="spm-desc">این لینک را برای دوستانت بفرست — اگر هنوز وی‌ورتگرام ندارند، با این لینک ثبت‌نام می‌کنند و مستقیم با تو چت می‌شوند.</div><input class="inp" id="invite-url" readonly value="' + esc(url) + '" style="width:100%;text-align:center;direction:ltr"><div class="spm-actions"><button class="btn sm ghost" id="invite-copy">' + ic('copy') + ' کپی لینک</button><button class="btn sm primary" id="invite-close">بستن</button></div></div>';
  document.body.appendChild(m);
  m.querySelector('.spm-backdrop').onclick = () => m.remove();
  m.querySelector('#invite-close').onclick = () => m.remove();
  m.querySelector('#invite-copy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('لینک دعوت کپی شد'); } catch (e) { toast(url); } };
}
async function renderUsers(wrap) {
  wrap.innerHTML = '<div class="ph-loading">در حال بارگذاری کاربران…</div>';
  const d = await (await api('/api/admin/users')).json().catch(() => ({ users: [] }));
  const users = d.users || [];
  let h = '<div class="admin-users">';
  h += '<div class="au-tools"><input id="au-search" class="inp" placeholder="جستجوی کاربر…" style="flex:1"><button class="btn sm" id="au-refresh">بازخوانی</button></div>';
  h += '<div class="au-tabs"><button class="btn sm glass au-tab-btn active" data-tab="all">همه</button><button class="btn sm glass au-tab-btn" data-tab="danger">متخلف</button><button class="btn sm glass au-tab-btn" data-tab="restricted">محدود</button></div>';
  h += '<div class="au-list">';
  users.forEach((u) => {
    const cat = (u.danger ? 'danger' : '') + (u.restricted ? ' restricted' : '');
    h += '<div class="au-row" data-u="' + esc(u.username) + '" data-cat="' + (cat || 'normal') + '">' + avatarEl(u, 'md').outerHTML +
      '<div class="au-body"><div class="au-name">' + esc(u.displayName || u.username) + (u.isAdmin ? ' <span class="badge adm">ادمین</span>' : '') + (u.banned ? ' <span class="badge ban">مسدود</span>' : '') + (u.danger ? ' <span class="badge ban">⚠ خطرناک</span>' : '') + (u.restricted ? ' <span class="badge ban">⛔ محدود</span>' : '') + '</div><div class="au-sub">@' + esc(u.username) + (u.phone ? ' • ' + esc(u.phone) : '') + ' • ' + (u.online ? 'آنلاین' : 'آفلاین') + '</div></div>' +
      '<div class="au-actions"><button class="btn sm" data-act="profile">پروفایل</button><button class="btn sm ghost" data-act="msgs">پیام‌ها</button>' +
      (u.isAdmin ? '' : '<button class="btn sm danger" data-act="ban">' + (u.banned ? 'رفع مسدودی' : 'مسدود') + '</button>') +
      (u.isAdmin ? '' : '<button class="btn sm glass" data-act="limit">' + (u.restricted ? 'رفع محدودیت' : 'محدود') + '</button>') + '</div></div>';
  });
  h += '</div></div>';
  wrap.innerHTML = h;
  wrap.querySelector('#au-refresh').onclick = () => renderUsers(wrap);
  let activeTab = 'all';
  const reDraw = () => { const q = (wrap.querySelector('#au-search').value || '').toLowerCase(); wrap.querySelectorAll('.au-row').forEach((r) => { const t = r.textContent.toLowerCase(); const c = (r.dataset.cat || 'normal'); let showTab = activeTab === 'all' ? true : c.split(' ').includes(activeTab); r.style.display = (showTab && t.includes(q)) ? '' : 'none'; }); };
  wrap.querySelector('#au-search').oninput = reDraw;
  wrap.querySelectorAll('.au-tab-btn').forEach((tb) => tb.onclick = () => { activeTab = tb.dataset.tab; wrap.querySelectorAll('.au-tab-btn').forEach((x) => x.classList.toggle('active', x === tb)); reDraw(); });
  wrap.querySelectorAll('.au-row').forEach((row) => {
    const u = row.dataset.u; const cur = users.find((x) => x.username === u);
    row.querySelector('[data-act="profile"]').onclick = () => openProfile(u);
    row.querySelector('[data-act="msgs"]').onclick = () => viewUserMessages(u);
    const ban = row.querySelector('[data-act="ban"]'); if (ban) ban.onclick = async () => { await api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ username: u, banned: !cur.banned }) }); renderUsers(wrap); };
    const lim2 = row.querySelector('[data-act="limit"]'); if (lim2) lim2.onclick = async () => { if (cur.restricted) { await api('/api/admin/restrict', { method: 'POST', body: JSON.stringify({ username: u, restricted: false }) }); } else { await api('/api/admin/restrict', { method: 'POST', body: JSON.stringify({ username: u, restricted: true, maxFileMB: 100, filesPerDay: 5 }) }); } renderUsers(wrap); };
  });
  luc();
}
async function viewUserMessages(username) {
  const modal = document.createElement('div'); modal.className = 'modal-ov';
  modal.innerHTML = '<div class="modal wide"><h3 class="modal-title">پیام‌های @' + esc(username) + '</h3><div class="modal-body" id="um-body"><div class="ph-loading">در حال بارگذاری…</div></div><div class="modal-actions"><button class="btn ghost" id="um-close">بستن</button></div></div>';
  document.body.appendChild(modal);
  modal.querySelector('#um-close').onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
  const body = modal.querySelector('#um-body');
  try {
    const rd = await (await api('/api/admin/user/' + encodeURIComponent(username) + '/rooms')).json();
    const rooms = rd.rooms || [];
    let all = [];
    for (const room of rooms) {
      const md = await (await api('/api/admin/room/messages?roomId=' + encodeURIComponent(room.roomId))).json();
      (md.messages || []).forEach((m) => { all.push(Object.assign({ _room: room.title || room.roomId }, m)); });
    }
    all.sort((a, b) => (a.time || 0) - (b.time || 0));
    if (!all.length) { body.innerHTML = '<div class="placeholder">پیامی یافت نشد.</div>'; return; }
    let h = '<div class="um-list">';
    all.forEach((m) => { h += '<div class="um-row"><span class="um-room">' + esc(m._room) + '</span><span class="um-time">' + new Date(m.time || Date.now()).toLocaleString('fa-IR') + '</span><span class="um-text">' + esc(previewText(m)) + '</span></div>'; });
    h += '</div>';
    body.innerHTML = h;
  } catch (e) { body.innerHTML = '<div class="placeholder">خطا در بارگذاری.</div>'; }
}
async function renderSignups(wrap) {
  wrap.innerHTML = '<div class="ph-loading">در حال بارگذاری درخواست‌ها…</div>';
  const d = await (await api('/api/admin/requests')).json().catch(() => ({ requests: [] }));
  const list = (d.requests || []).filter((s) => s.status === 'pending');
  state.signupCount = list.length; renderNav();
  if (!list.length) { wrap.innerHTML = '<div class="placeholder">درخواست تغییر نام جدیدی نیست.</div>'; return; }
  let h = '<div class="signup-list">';
  list.forEach((s) => {
    h += '<div class="signup-row" data-id="' + esc(s.id) + '"><div class="su-body"><div class="su-name">' + esc(s.newName || s.username) + '</div><div class="su-sub">@' + esc(s.username) + ' • نام فعلی: ' + esc(s.oldName || '—') + '</div></div><div class="su-actions"><button class="btn sm primary" data-act="approve">تایید</button><button class="btn sm danger" data-act="reject">رد</button></div></div>';
  });
  h += '</div>';
  wrap.innerHTML = h;
  wrap.querySelectorAll('.signup-row').forEach((row) => {
    const id = row.dataset.id;
    row.querySelector('[data-act="approve"]').onclick = async () => { await api('/api/admin/requests/' + encodeURIComponent(id), { method: 'POST', body: JSON.stringify({ approve: true }) }); toast('نام تغییر کرد'); renderSignups(wrap); };
    row.querySelector('[data-act="reject"]').onclick = async () => { await api('/api/admin/requests/' + encodeURIComponent(id), { method: 'POST', body: JSON.stringify({ approve: false }) }); toast('درخواست رد شد'); renderSignups(wrap); };
  });
  luc();
}
async function renderReports(wrap) {
  wrap.innerHTML = '<div class="ph-loading">در حال بارگذاری گزارشات…</div>';
  const d = await (await api('/api/admin/reports')).json().catch(() => ({ reports: [] }));
  const list = d.reports || [];
  let h = '<div class="admin-users">';
  if (!list.length) h += '<div class="placeholder">گزارشی وجود ندارد.</div>';
  list.forEach((r, i) => {
    const who = r.fromName || r.fromUsername || '';
    h += '<div class="report-card' + (r.type === 'suspicious-image' ? ' danger' : '') + '">'
      + '<div class="report-head">' + (r.type === 'suspicious-image' ? 'گزارش خیلی مهم' : 'گزارش') + '</div>'
      + (r.filename ? '<img class="report-img" src="/uploads/' + esc(r.filename) + '">' : '')
      + '<div><b>کاربر:</b> ' + esc(who) + ' (@' + esc(r.fromUsername || '') + ')</div>'
      + '<div><b>شناسه عددی:</b> ' + esc(String(r.fromUid || '')) + ' <b>تلفن:</b> ' + esc(r.fromPhone || '') + '</div>'
      + '<div><b>IP:</b> ' + esc(r.ip || '') + ' <b>دستگاه:</b> ' + esc(r.device || '') + '</div>'
      + '<div><b>تاریخ:</b> ' + esc(new Date(r.time || Date.now()).toLocaleString('fa-IR')) + '</div>'
      + '<div><b>چت/گروه:</b> ' + esc(r.roomId || '') + '</div>'
      + '<div><b>متن/اطلاعات مشکوک:</b><pre>' + esc(r.excerpt || r.reason || '') + '</pre></div>'
      + '<div class="report-actions">'
      + '<button class="btn sm glass danger" data-act="del">حذف</button>'
      + '<button class="btn sm glass" data-act="ign">نادیده گرفتن</button>'
      + '</div></div>';
  });
  h += '</div>';
  wrap.innerHTML = h;
  wrap.querySelectorAll('.report-img').forEach((img) => img.addEventListener('error', () => { img.style.display = 'none'; }, { once: true }));
  wrap.querySelectorAll('[data-act="del"]').forEach((b, i) => b.onclick = async () => { if (!(await uConfirm('حذف شود؟'))) return; await api('/api/admin/reports/' + encodeURIComponent(list[i].id) + '/delete-message', { method: 'POST' }); renderReports(wrap); });
  wrap.querySelectorAll('[data-act="ign"]').forEach((b, i) => b.onclick = async () => { await api('/api/admin/reports/' + encodeURIComponent(list[i].id) + '/ignore', { method: 'POST' }); renderReports(wrap); });
}
async function renderAudit(wrap) {
  wrap.innerHTML = '<div class="ph-loading">در حال بارگذاری حسابرسی…</div>';
  try {
    const d = await (await api('/api/admin/audit')).json().catch(() => ({ audit: [] }));
    const labels = { impersonate: 'ورود به حساب', promote: 'ارتقا/تنزل', ban: 'مسدودسازی', 'reset-password': 'ریست رمز', restrict: 'محدودسازی', 'room-messages-read': 'خواندن پیام‌های اتاق' };
    const rows = [...(d.audit || [])].reverse();
    if (!rows.length) { wrap.innerHTML = '<div class="placeholder">رویداد حسابرسی ثبت نشده است.</div>'; return; }
    let h = '<div class="admin-users"><div class="au-list">';
    rows.forEach((entry) => {
      h += '<div class="au-row"><div class="au-body"><div class="au-name">' + esc(labels[entry.action] || entry.action) + '</div>'
        + '<div class="au-sub">کنشگر: ' + esc(entry.actor || '') + ' • هدف: ' + esc(entry.target || '') + ' • ' + esc(new Date(entry.time || Date.now()).toLocaleString('fa-IR')) + '</div>'
        + '<div class="au-sub">' + esc(JSON.stringify(entry.details || {})) + '</div></div></div>';
    });
    h += '</div></div>';
    wrap.innerHTML = h;
  } catch (e) { wrap.innerHTML = '<div class="placeholder">خطا در بارگذاری حسابرسی.</div>'; }
  luc();
}
async function renderStats(wrap) {
  wrap.innerHTML = '<div class="ph-loading">در حال بارگذاری آمار…</div>';
  try {
    const d = await (await api('/api/admin/stats')).json();
    const stats = [
      { label: 'کل کاربران', value: d.totalUsers, icon: 'users' },
      { label: 'آنلاین', value: d.onlineUsers, icon: 'wifi' },
      { label: 'گروه‌ها و کانال‌ها', value: d.totalGroups, icon: 'users' },
      { label: 'کل پیام‌ها', value: d.totalMessages, icon: 'message-square' },
      { label: 'پیام‌های امروز', value: d.msgsToday, icon: 'calendar' },
      
      { label: 'کاربران مسدود', value: d.bannedUsers, icon: 'user-x' },
      { label: 'فایل‌های آپلود', value: d.totalUploads, icon: 'upload' },
    ];
    // ردیف «پریمیوم» فقط در حالت قدیمی معنا دارد؛ با «پرمیوم برای همه» همیشه صفر
    // می‌شود و نمایشش گمراه‌کننده است.
    if (d.premiumForAll === false) stats.push({ label: 'پریمیوم (حالت قدیمی)', value: d.premiumUsers, icon: 'crown' });
    let h = '<div class="stats-grid">';
    stats.forEach((s) => { h += '<div class="stat-card"><div class="stat-ic">' + ic(s.icon) + '</div><div class="stat-val">' + (s.value || 0) + '</div><div class="stat-lbl">' + s.label + '</div></div>'; });
    h += '</div>';
    wrap.innerHTML = h;
  } catch (e) { wrap.innerHTML = '<div class="placeholder">خطا در بارگذاری آمار.</div>'; }
  luc();
}
function renameModal(current, onOk) {
  const ov = document.createElement('div'); ov.className = 'modal-ov';
  ov.innerHTML = '<div class="modal"><h3 class="modal-title">تغییر نام نمایشی</h3><input id="rm-input" class="inp" maxlength="25" value="' + esc(current || '') + '" /><div class="modal-actions"><button class="btn ghost" id="rm-cancel">انصراف</button><button class="btn primary" id="rm-ok">تأیید</button></div></div>';
  document.body.appendChild(ov);
  const input = ov.querySelector('#rm-input');
  setTimeout(() => input.focus(), 40);
  const close = () => ov.remove();
  ov.querySelector('#rm-cancel').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  const ok = async () => { const v = input.value.trim(); if (v.length < 2) { toast('نام باید حداقل ۲ کاراکتر باشد'); return; } await onOk(v); close(); };
  ov.querySelector('#rm-ok').onclick = ok;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); else if (e.key === 'Escape') close(); });
}
function promptRename() {
  renameModal(state.me.displayName || '', async (v) => {
    const r = await api('/api/rename', { method: 'POST', body: JSON.stringify({ displayName: v }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && (d.applied || d.ok)) { if (d.me) Object.assign(state.me, d.me); else state.me.displayName = v; renderNav(); renderDock(); buildChatList(); if (state.nav === 'settings') renderView('settings'); toast('نام نمایشی تغییر کرد'); }
    else if (r.ok && d.applied === false) toast('درخواست تغییر نام ثبت شد؛ منتظر تایید ادمین باشید');
    else toast(d.error || 'خطا در تغییر نام');
  });
}
function renameUser(username, current, cb) {
  renameModal(current || '', async (v) => {
    const r = await api('/api/admin/displayname', { method: 'POST', body: JSON.stringify({ username, displayName: v }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { toast('نام کاربر تغییر کرد'); const du = await (await api('/api/admin/users')).json().catch(() => ({})); if (du.users) state.users = du.users; if (cb) cb(v); } else toast(d.error || 'خطا');
  });
}
function openProfile(username, explicitReturnRoom) {
  if (explicitReturnRoom !== undefined) {
    state.profileReturnRoom = explicitReturnRoom || null;
    state.profileReturnNav = explicitReturnRoom ? 'chats' : (state.nav || 'contacts');
  } else {
    const inChatsMode = viewHost ? viewHost.classList.contains('hidden') : state.nav === 'chats';
    if (inChatsMode && state.room) {
      state.profileReturnRoom = state.room;
      state.profileReturnNav = 'chats';
    } else {
      state.profileReturnRoom = null;
      state.profileReturnNav = state.nav || 'contacts';
    }
  }
  renderProfile(username);
}
function profileGoBack() {
  const retRoom = state.profileReturnRoom;
  const retNav = state.profileReturnNav;
  state.profileReturnRoom = null;
  state.profileReturnNav = null;
  if (retRoom) { openRoom(retRoom); return; }
  if (retNav && retNav !== 'chats') { renderView(retNav); return; }
  if (state.room) { openRoom(state.room); return; }
  switchNav('chats');
}
/* ── Own profile (Telegram "My Profile") ─────────────────────────────
   A real page: photo + status, three actions, account info card, Posts /
   Archived tabs with a FAB. Other users keep the existing profile panel. */
function vxPostsGet() {
  try { return JSON.parse(localStorage.getItem('vx_posts_' + state.me.username) || '[]') || []; } catch (e) { return []; }
}
function vxPostsSave(list) {
  try { localStorage.setItem('vx_posts_' + state.me.username, JSON.stringify(list)); } catch (e) {}
}
function vxPostTime(ts) {
  try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ts || Date.now())); } catch (e) { return ''; }
}
function openProfileEditField(sel) {
  state.nav = 'settings';
  state.settingsCat = 'profile-edit';
  state.settingsSub = null;
  state.settingsFocus = sel || null;
  state.settingsStack = [];
  renderView('settings');
}
/* The pill/nav "Profile" tab opens the real My Profile page (not the info
   panel). Kept separate from renderProfile so the far-elsewhere panel entry
   points keep their existing behaviour. */
function openOwnProfile() {
  if (!state.me) return;
  try { if (typeof exitSelectMode === 'function') exitSelectMode(); } catch (e) {}
  /* The back chevron always lands on the chats surface: the room that was
     open, or the chat list. Opening My Profile from Settings/Contacts must
     never send the reader back into those pages. */
  state.profileReturnNav = 'chats';
  state.profileReturnRoom = (state.nav === 'chats' && state.room) ? state.room : null;
  state.nav = 'profile';
  state.room = null;
  renderOwnProfile();
}
function renderOwnProfile() {
  const u = state.me;
  if (!u) return;
  updateBottomNav();
  if (isMobile()) closeDrawers();
  if (isMobile()) vxPush({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: 'profile:' + u.username, overlay: 1 });
  setMode('view');
  viewHost.dataset.view = 'profile';
  const name = u.displayName || u.username;
  const phone = u.phone || '';
  const bio = u.bio || '';
  const bday = u.birthday ? formatBirthday(u.birthday) : '';
  viewHost.innerHTML = '<div class="prof-page" role="region" aria-labelledby="prof-name">'
    + '<div class="prof-bar">'
    + '<button type="button" class="icon-btn prof-bar-btn" data-act="back" aria-label="بازگشت">' + ic('chevron-right') + '</button>'
    + '<div class="prof-bar-center" aria-hidden="true"><b>' + esc(name) + '</b><small><span class="prof-bar-dot"></span>آنلاین</small></div>'
    + '<button type="button" class="icon-btn prof-bar-btn" data-act="more" aria-label="گزینه‌های بیشتر">' + ic('more-vertical') + '</button>'
    + '</div>'
    + '<div class="prof-scroll" id="prof-scroll" tabindex="0" aria-label="محتوای پروفایل">'
    + '<div class="prof-hero" id="prof-hero">'
    + '<div class="prof-photo" aria-label="عکس پروفایل">' + avatarEl(u, 'xl').outerHTML + '</div>'
    + '<div class="prof-hero-meta"><h2 class="prof-name" id="prof-name">' + esc(name) + '</h2>'
    + '<div class="prof-status"><span class="prof-dot" aria-hidden="true"></span><span>آنلاین</span></div></div>'
    + '<div class="prof-hero-over" aria-hidden="true"><div class="prof-name-over">' + esc(name) + '</div>'
    + '<div class="prof-status-over"><span class="prof-dot"></span><span>آنلاین</span></div></div>'
    + '</div>'
    + '<div class="prof-content">'
    + '<div class="prof-acts">'
    + '<button type="button" class="prof-act" data-act="photo"><span class="prof-act-ic">' + ic('camera') + '</span><span>تنظیم عکس</span></button>'
    + '<button type="button" class="prof-act" data-act="edit"><span class="prof-act-ic">' + ic('edit-3') + '</span><span>ویرایش اطلاعات</span></button>'
    + '<button type="button" class="prof-act" data-act="settings"><span class="prof-act-ic">' + ic('settings') + '</span><span>تنظیمات</span></button>'
    + '</div>'
    + '<div class="prof-card">'
    + '<button type="button" class="prof-info-row" data-act="phone"><span class="prof-info-body"><b class="prof-info-value"' + (phone ? ' dir="ltr"' : '') + '>' + (phone ? esc(phone) : 'افزودن شماره') + '</b><small>موبایل</small></span></button>'
    + '<button type="button" class="prof-info-row" data-act="bio"><span class="prof-info-body"><b class="prof-info-value">' + (bio ? esc(bio) : 'افزودن بیو') + '</b><small>بیو</small></span></button>'
    + '<button type="button" class="prof-info-row" data-act="birthday"><span class="prof-info-body"><b class="prof-info-value">' + (bday ? esc(bday) : 'افزودن تاریخ تولد') + '</b><small>تاریخ تولد</small></span></button>'
    + '</div>'
    + '<div class="prof-tabs" role="tablist" aria-label="پست‌ها">'
    + '<button type="button" class="prof-tab active" role="tab" aria-selected="true" data-tab="posts">پست‌ها</button>'
    + '<button type="button" class="prof-tab" role="tab" aria-selected="false" data-tab="archived">آرشیو</button>'
    + '</div>'
    + '<div class="prof-pane" id="prof-pane"></div>'
    + '</div>'
    + '</div>'
    + '<button type="button" class="prof-fab" data-act="newpost" aria-label="ایجاد پست جدید">' + ic('camera') + '<span>افزودن پست</span></button>'
    + '<input type="file" id="prof-file" accept="image/*" style="display:none" data-target="avatar">'
    + '</div>';
  applyIcons(viewHost);
  bindLongPressCopy(viewHost, '.prof-info-row');
  viewHost.querySelector('[data-act="back"]').onclick = () => profileGoBack();
  viewHost.querySelectorAll('[data-act="more"]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); openOwnProfileMenu(b); }; });
  viewHost.querySelector('[data-act="edit"]').onclick = () => openProfileEditField(null);
  viewHost.querySelector('[data-act="settings"]').onclick = () => switchNav('settings');
  viewHost.querySelector('[data-act="phone"]').onclick = () => openProfileEditField('#pe-phone');
  viewHost.querySelector('[data-act="bio"]').onclick = () => openProfileEditField('#pe-bio');
  viewHost.querySelector('[data-act="birthday"]').onclick = () => openProfileEditField('#pe-birthday');
  const pf = viewHost.querySelector('#prof-file');
  viewHost.querySelector('[data-act="photo"]').onclick = () => { if (pf) { pf.dataset.target = 'avatar'; pf.click(); } };
  if (pf) pf.onchange = (e) => {
    const f = e.target.files[0]; if (!f) return; pf.value = '';
    if (pf.dataset.target === 'bg') uploadProfileFile(f, f.name, 'background', () => renderOwnProfile());
    else openAvatarCrop(f, (blob, nm) => uploadProfileFile(blob, nm, 'avatar', () => renderOwnProfile()));
  };

  const pane = viewHost.querySelector('#prof-pane');
  const drawPane = (tab) => {
    viewHost.querySelectorAll('.prof-tab').forEach((t) => { const on = t.dataset.tab === tab; t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (tab === 'archived') {
      pane.innerHTML = '<div class="prof-empty"><div class="t">پستی آرشیو نشده</div><div class="s">پست‌هایی که آرشیو کنید اینجا نگه‌داری می‌شوند.</div></div>';
      applyIcons(pane);
      return;
    }
    const posts = vxPostsGet();
    if (!posts.length) {
      pane.innerHTML = '<div class="prof-empty"><div class="t">هنوز پستی نداری...</div><div class="s">برای نمایش در صفحه پروفایل، عکس و ویدیو منتشر کن</div></div>';
      applyIcons(pane);
      return;
    }
    pane.innerHTML = posts.slice().reverse().map((p) => '<article class="prof-post"><p>' + esc(p.text || '') + '</p><time>' + esc(vxPostTime(p.time)) + '</time></article>').join('');
  };
  viewHost.querySelectorAll('.prof-tab').forEach((t) => { t.onclick = () => drawPane(t.dataset.tab); });
  viewHost.querySelector('[data-act="newpost"]').onclick = async () => {
    const text = await uPrompt('متن پست جدید:', '', 'چه خبر؟');
    if (text === null) return;
    const v = String(text).trim(); if (!v) return;
    const posts = vxPostsGet(); posts.push({ text: v, time: Date.now() }); vxPostsSave(posts);
    drawPane('posts');
    toast('پست منتشر شد');
  };
  drawPane('posts');
  luc();
  if (pillEl) requestAnimationFrame(() => syncPillIndicator(true));
}
function openOwnProfileMenu(anchor) {
  vxMenu(anchor || null, [
    { id: 'rename', icon: 'edit-3', label: 'تغییر نام نمایشی', onSelect: promptRename },
    { id: 'settings', icon: 'edit-3', label: 'ویرایش پروفایل', onSelect: () => openProfileEditField(null) },
    { id: 'photo', icon: 'camera', label: 'تغییر عکس پروفایل', separatorBefore: true, onSelect: () => { const pf = viewHost.querySelector('#prof-file'); if (pf) { pf.dataset.target = 'avatar'; pf.click(); } } },
    { id: 'bg', icon: 'image', label: 'تغییر پس‌زمینه', onSelect: () => { const pf = viewHost.querySelector('#prof-file'); if (pf) { pf.dataset.target = 'bg'; pf.click(); } } },
    { id: 'pin', icon: 'lock', label: pinIsSet() ? 'غیرفعال کردن PIN' : 'قفل PIN', separatorBefore: true, onSelect: () => { if (pinIsSet()) { localStorage.removeItem(PIN_LS); toast('PIN غیرفعال شد'); } else pinShow('set'); } },
    { id: 'cancel', label: 'انصراف', cancel: true },
  ], 'تنظیمات پروفایل');
}

/* Long-press (or right-click) an info row to copy its value, with a small
   Telegram-style confirmation toast. */
function copyToast() {
  let t = document.getElementById('copy-toast');
  if (!t) { t = document.createElement('div'); t.id = 'copy-toast'; document.body.appendChild(t); }
  t.textContent = 'کپی شد';
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(t._hideTimer);
  t._hideTimer = setTimeout(() => t.classList.remove('show'), 1950);
}
function bindLongPressCopy(root, sel) {
  if (!root) return;
  root.querySelectorAll(sel).forEach((el) => {
    let timer = null, sx = 0, sy = 0;
    const value = () => String(el.dataset.copy || el.textContent || '').replace(/\s+/g, ' ').trim();
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const doCopy = () => { const v = value(); if (!v) return; try { const p = navigator.clipboard.writeText(v); if (p && p.catch) p.catch(() => {}); } catch (e) {} copyToast(); };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY;
      cancel();
      timer = setTimeout(() => { timer = null; doCopy(); }, 550);
    });
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('pointermove', (e) => { if (timer && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) cancel(); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); doCopy(); });
  });
}

function renderProfile(username) {
  if (state.me && username === state.me.username) { renderOwnProfile(); return; }
  if (isMobile()) closeDrawers();
  if (isMobile()) vxPush({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: 'profile:' + username, overlay: 1 });
  let u = (state.me.username === username) ? state.me : (state.users || []).find((x) => x.username === username);
  if (!u) { api('/api/user/' + encodeURIComponent(username)).then((r) => r.json()).then((d) => { if (d.u) { state.users = state.users || []; if (!state.users.find((x) => x.username === d.u.username)) state.users.push(d.u); renderProfile(username); } else { setMode('view'); viewHost.innerHTML = '<div class="placeholder">پروفایل یافت نشد.</div>'; } }).catch(() => { setMode('view'); viewHost.innerHTML = '<div class="placeholder">خطا در بارگذاری پروفایل.</div>'; }); return; }
  setMode('view');
  const online = !!u.online;
  const skin = SKINS.find((s) => s.id === (u.activeSkin || 'default'));
  const sa = ' data-uid="' + esc(username) + '"';
  const badge = (u.isAdmin ? ' <span class="badge adm">ادمین</span>' : '') + (u.banned ? ' <span class="badge ban">مسدود</span>' : '');
  let h = '<div class="profile-view"' + sa + ' role="region" aria-labelledby="profile-title">';
  if (u.profileBg) h += '<div class="profile-bg" style="background-image:url(\'' + esc(u.profileBg) + '\')" aria-hidden="true"></div>';
  h += '<div class="profile-top"><button class="btn sm ghost" data-act="back" aria-label="بازگشت">' + ic('chevron-right') + ' بازگشت</button></div>';
  h += '<div class="profile-hero">';
  h += '<div class="profile-av">' + avatarEl(u, 'xl').outerHTML + '</div>';
  h += '<h2 class="profile-name" id="profile-title">' + esc(u.displayName || u.username) + (u.emojiStatus ? ' <span class="profile-emoji" aria-hidden="true">' + esc(u.emojiStatus) + '</span>' : '') + badge + '</h2>';
  h += '<div class="profile-uname">@' + esc(u.username) + (online ? ' <span class="onl">● آنلاین</span>' : '') + '</div></div>';
  if (u.bio) h += '<div class="profile-bio">' + esc(u.bio) + '</div>';
  if (u.birthday) h += '<div class="profile-row">🎂 ' + esc(formatBirthday(u.birthday)) + '</div>';
  if (u.phone && (state.me.isAdmin || u.username === state.me.username)) h += '<div class="profile-row">📱 ' + esc(u.phone) + '</div>';
  h += '<div class="profile-actions">';
  h += '<button class="btn primary" data-act="chat">شروع چت</button>';
  if (state.me.isAdmin) {
    h += '<button class="btn" data-act="rename">تغییر نام</button>';
    // دکمهٔ پرمیوم فقط در حالت قدیمی معنا دارد؛ با «پرمیوم برای همه» همه حساب‌ها
    // از قبل سطح کامل را دارند.
    if (state.me.premiumForAll === false) h += '<button class="btn" data-act="premium">' + (u.isPremium ? 'حذف پرمیوم' : 'پرمیوم‌سازی') + '</button>';
    if (u.username !== state.me.username) {
      h += '<button class="btn" data-act="impersonate">ورود به حساب کاربر</button>';
      if (u.isAdmin) h += '<button class="btn danger" data-act="demote">حذف ادمین</button>';
      else h += '<button class="btn" data-act="promote">ارتقا به ادمین</button>';
      h += '<button class="btn danger" data-act="ban">' + (u.banned ? 'رفع مسدودی' : 'مسدودسازی') + '</button>';
      h += '<button class="btn danger" data-act="reset-pass">تغییر رمز کاربر</button>';
    }
  }
  if (u.username === state.me.username) {
    h += '<div class="profile-edit">';
    h += '<button class="btn sm ghost" data-act="av-up">تغییر عکس</button>';
    h += '<button class="btn sm ghost" data-act="bg-up">پس‌زمینه</button>';
    h += '<button class="btn sm ghost" data-act="bg-gallery">گالری پینترست</button>';
    h += '<button class="btn sm ghost" data-act="pin-toggle">' + (pinIsSet() ? 'غیرفعال کردن PIN' : 'قفل PIN') + '</button>';
    h += '</div>';
    h += '<input type="file" id="prof-file" accept="image/*" style="display:none" data-target="avatar">';
  }
  h += '</div></div>';
  viewHost.innerHTML = h;
  /* hand focus to the screen we just mounted so keyboard/SR users are not dropped */
  const pv = viewHost.querySelector('.profile-view');
  if (pv) { pv.tabIndex = -1; try { pv.focus({ preventScroll: true }); } catch (e) {} }
  bindLongPressCopy(viewHost, '.profile-row');
  viewHost.querySelector('[data-act="back"]').onclick = () => profileGoBack();
  viewHost.querySelector('[data-act="chat"]').onclick = () => openDM(username);
  const rn = viewHost.querySelector('[data-act="rename"]'); if (rn) rn.onclick = () => renameUser(username, u.displayName, () => renderProfile(username));
  const pr = viewHost.querySelector('[data-act="premium"]'); if (pr) pr.onclick = async () => { await api('/api/admin/premium', { method: 'POST', body: JSON.stringify({ username, isPremium: !u.isPremium }) }); toast('انجام شد'); const d = await (await api('/api/admin/users')).json(); if (d.users) { state.users = d.users; renderProfile(username); } };
  const bn = viewHost.querySelector('[data-act="ban"]'); if (bn) bn.onclick = async () => { await api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ username, banned: !u.banned }) }); toast('انجام شد'); const d = await (await api('/api/admin/users')).json(); if (d.users) { state.users = d.users; renderProfile(username); } };
  const imp = viewHost.querySelector('[data-act="impersonate"]'); if (imp) imp.onclick = () => enterAsUser(username);
  const pm = viewHost.querySelector('[data-act="promote"]'); if (pm) pm.onclick = async () => { await api('/api/admin/promote', { method: 'POST', body: JSON.stringify({ username, scope: 'global', role: 'admin' }) }); toast('کاربر به ادمین ارتقا یافت'); const d = await (await api('/api/admin/users')).json(); if (d.users) { state.users = d.users; renderProfile(username); } };
  const dm = viewHost.querySelector('[data-act="demote"]'); if (dm) dm.onclick = async () => { if (!(await uConfirm('ادمین بودن @' + username + ' حذف شود؟'))) return; await api('/api/admin/promote', { method: 'POST', body: JSON.stringify({ username, scope: 'global', role: 'member' }) }); toast('از ادمینی حذف شد'); const d = await (await api('/api/admin/users')).json(); if (d.users) { state.users = d.users; renderProfile(username); } };
  const rp = viewHost.querySelector('[data-act="reset-pass"]'); if (rp) rp.onclick = async () => {
    const np = await uPrompt('رمز جدید برای @' + username + ' (حداقل ۴ کاراکتر):', '', 'رمز جدید');
    if (!np) return;
    const r = await api('/api/admin/reset-password', { method: 'POST', body: JSON.stringify({ username, newPassword: np }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return toast(d.error || 'خطا');
    toast('رمز @' + username + ' بازنشانی شد 👌');
  };
  if (state.me.isAdmin) {
    const sec = document.createElement('div'); sec.className = 'profile-files';
    sec.innerHTML = '<h3>' + ic('paperclip') + ' فایل‌های ارسالی</h3><div class="pf-body ph-loading">در حال بارگذاری…</div>';
    viewHost.querySelector('.profile-view').appendChild(sec);
    api('/api/admin/user/' + encodeURIComponent(username) + '/files').then((r) => r.json()).then((d) => {
      const imgs = d.images || [], auds = d.audios || [], vids = d.videos || [], fils = d.files || [], links = d.links || [];
      const total = imgs.length + auds.length + vids.length + fils.length + links.length;
      if (!total) { sec.querySelector('.pf-body').innerHTML = '<div class="placeholder">فایلی ارسال نشده است.</div>'; return; }
      let h = '';
      if (imgs.length) { h += '<div class="pf-group"><b>تصاویر (' + imgs.length + ')</b><div class="pf-grid">' + imgs.map((m) => '<a class="pf-thumb" href="' + esc(m.src || '') + '" target="_blank" rel="noopener noreferrer"><img src="' + esc(m.src || '') + '" loading="lazy"></a>').join('') + '</div></div>'; }
      if (vids.length) { h += '<div class="pf-group"><b>ویدیو (' + vids.length + ')</b><div class="pf-grid">' + vids.map((m) => '<a class="pf-thumb" href="' + esc(m.src || '') + '" target="_blank" rel="noopener noreferrer">' + ic('video') + '</a>').join('') + '</div></div>'; }
      if (auds.length) { h += '<div class="pf-group"><b>صدا (' + auds.length + ')</b>' + auds.map((m) => '<div class="pf-audio"><button type="button" aria-label="پخش ' + escAttr(m.name || 'پیام صوتی') + '">' + ic('play') + '</button><audio src="' + esc(m.src || '') + '" preload="none"></audio><span>' + esc(m.name || 'ویس') + '</span></div>').join('') + '</div>'; }
      if (fils.length) { h += '<div class="pf-group"><b>فایل‌ها (' + fils.length + ')</b>' + fils.map((m) => '<div class="pf-file"><a href="' + esc(m.src || '') + '" download>' + ic('file') + esc(m.name || 'فایل') + '</a></div>').join('') + '</div>'; }
      if (links.length) { h += '<div class="pf-group"><b>لینک‌ها (' + links.length + ')</b>' + links.map((m) => '<div class="pf-link"><a href="' + esc(m.url || '') + '" target="_blank" rel="noopener noreferrer">' + ic('link') + esc(String(m.url || '').slice(0, 60)) + '</a></div>').join('') + '</div>'; }
      sec.querySelector('.pf-body').innerHTML = h;
      /* inline onclick is blocked by script-src 'self' — wire playback in JS */
      sec.querySelectorAll('.pf-audio button').forEach((b) => {
        b.onclick = () => { const a = b.nextElementSibling; if (!a || typeof a.play !== 'function') return; if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } else a.pause(); };
      });
    }).catch(() => { sec.querySelector('.pf-body').innerHTML = '<div class="placeholder">خطا در بارگذاری.</div>'; });
  }
  const pf = viewHost.querySelector('#prof-file');
  if (pf) {
    pf.onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const target = pf.dataset.target;
      pf.value = '';
      if (target === 'avatar') {
        openAvatarCrop(f, (blob, name) => uploadProfileFile(blob, name, 'avatar', () => renderProfile(username)));
      } else {
        uploadProfileFile(f, f.name, 'background', () => renderProfile(username));
      }
    };
  }
  const avUp = viewHost.querySelector('[data-act="av-up"]'); if (avUp) avUp.onclick = () => { if (pf) { pf.dataset.target = 'avatar'; pf.click(); } };
  const bgUp = viewHost.querySelector('[data-act="bg-up"]'); if (bgUp) bgUp.onclick = () => { if (pf) { pf.dataset.target = 'bg'; pf.click(); } };
  const bgGal = viewHost.querySelector('[data-act="bg-gallery"]'); if (bgGal) bgGal.onclick = () => openGallery('backgrounds', (url) => {
    api('/api/profile/background/url', { method: 'POST', body: JSON.stringify({ url }) }).then((r) => r.json()).then((d) => { if (d.me) state.me = d.me; toast('پس‌زمینه از گالری تنظیم شد'); renderProfile(username); }).catch(() => toast('خطا در تنظیم پس‌زمینه'));
  });
  const pinT = viewHost.querySelector('[data-act="pin-toggle"]'); if (pinT) pinT.onclick = () => {
    if (pinIsSet()) { localStorage.removeItem(PIN_LS); toast('PIN غیرفعال شد'); }
    else { pinShow('set'); }
  };
  luc();
}
function uploadProfileFile(blob, name, target, onDone) {
  const fd = new FormData(); fd.append('file', blob, name || 'avatar.png');
  toast('در حال آپلود…');
  fetch('/api/profile/' + (target === 'bg' ? 'background' : 'avatar'), { method: 'POST', headers: { Authorization: 'Bearer ' + state.token }, body: fd })
    .then((r) => r.json()).then((d) => { if (d.me) state.me = d.me; toast(target === 'bg' ? 'پس‌زمینه تنظیم شد' : 'عکس پروفایل تغییر کرد'); if (onDone) onDone(d); })
    .catch(() => toast('خطا در آپلود'));
}
// ویرایش عکس پروفایل: کاربر قسمت موردنظر را جابه‌جا/زوم می‌کند و فقط همان قسمت آپلود می‌شود
function openAvatarCrop(file, onDone) {
  const url = URL.createObjectURL(file);
  let img = new Image();
  img.onload = function () {
    const SIZE = 512;
    const VIEW = Math.max(180, Math.min(340, Math.round(Math.min(window.innerWidth * 0.78, window.innerHeight * 0.46))));
    let zoom = 1, ox = 0, oy = 0;
    let minZoom = (img.naturalWidth > 0 && img.naturalHeight > 0)
      ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
    const MAX_FACTOR = 5;
    const m = document.createElement('div'); m.className = 'modal-ov vx-crop-ov';
    m.innerHTML = '<div class="vx-crop" role="dialog" aria-modal="true" aria-label="برش تصویر">'
      + '<div class="vx-crop-top">'
      + '<button type="button" class="vx-crop-btn" id="crop-cancel" aria-label="لغو">' + ic('x') + '</button>'
      + '<div class="vx-crop-title">برش تصویر</div>'
      + '<button type="button" class="vx-crop-btn primary" id="crop-ok" aria-label="ذخیره">' + ic('check') + '</button>'
      + '</div>'
      + '<div class="vx-crop-canvas"><div class="vx-crop-view" id="crop-stage"><div class="crop-img" id="crop-img"></div></div><div class="vx-crop-ring" aria-hidden="true"></div></div>'
      + '<div class="vx-crop-bottom"><div class="vx-crop-tools">'
      + '<button type="button" class="vx-crop-tool" id="crop-rotate" title="چرخش ۹۰ درجه" aria-label="چرخش ۹۰ درجه">' + ic('rotate-cw') + '</button>'
      + '<div class="vx-crop-zoom">' + ic('zoom-out') + '<input type="range" id="crop-zoom" min="0" max="100" value="0" aria-label="بزرگنمایی">' + ic('zoom-in') + '</div>'
      + '</div><div class="vx-crop-hint">برای جابه‌جایی بکشید، با دو انگشت زوم کنید</div></div>'
      + '</div>';
    m.style.setProperty('--crop-size', VIEW + 'px');
    document.body.appendChild(m);
    applyIcons(m);
    const stage = m.querySelector('#crop-stage');
    const imgEl = m.querySelector('#crop-img');
    imgEl.style.backgroundImage = 'url(' + url + ')';
    function apply() {
      const dispW = img.naturalWidth * zoom, dispH = img.naturalHeight * zoom;
      const maxX = Math.max(0, dispW - VIEW), maxY = Math.max(0, dispH - VIEW);
      if (ox < 0) ox = 0; if (ox > maxX) ox = maxX;
      if (oy < 0) oy = 0; if (oy > maxY) oy = maxY;
      imgEl.style.backgroundSize = dispW + 'px ' + dispH + 'px';
      imgEl.style.backgroundPosition = (-ox) + 'px ' + (-oy) + 'px';
    }
    function setZoom(next, keepCenter) {
      const prev = zoom;
      zoom = Math.max(minZoom, Math.min(minZoom * MAX_FACTOR, next));
      if (keepCenter && prev > 0) {
        const cx = (ox + VIEW / 2) / prev, cy = (oy + VIEW / 2) / prev;
        ox = cx * zoom - VIEW / 2; oy = cy * zoom - VIEW / 2;
      }
      const zi = m.querySelector('#crop-zoom');
      if (zi) zi.value = String(Math.round(((zoom / minZoom - 1) / (MAX_FACTOR - 1)) * 100));
      apply();
    }
    let dragging = false, sx = 0, sy = 0, sox = 0, soy = 0;
    let pinchDist = 0, pinchZoom = 1;
    const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = (ev) => {
      if (ev.touches) {
        if (ev.touches.length === 2) {
          dragging = false; pinchDist = touchDist(ev.touches); pinchZoom = zoom;
          return;
        }
        if (ev.touches.length !== 1) return;
      }
      const t = ev.touches ? ev.touches[0] : ev;
      dragging = true; sx = t.clientX; sy = t.clientY; sox = ox; soy = oy;
      m.classList.add('is-drag');
      if (ev.cancelable) ev.preventDefault();
    };
    const move = (ev) => {
      if (ev.touches && ev.touches.length === 2 && pinchDist > 0) {
        setZoom(pinchZoom * (touchDist(ev.touches) / pinchDist), true);
        if (ev.cancelable) ev.preventDefault();
        return;
      }
      if (!dragging) return;
      const t = ev.touches ? ev.touches[0] : ev;
      const touch = ev.touches ? 1.15 : 1;
      ox = sox + (t.clientX - sx) * touch; oy = soy + (t.clientY - sy) * touch;
      apply();
      if (ev.cancelable) ev.preventDefault();
    };
    const end = (ev) => {
      if (ev && ev.touches && ev.touches.length) return;
      dragging = false; pinchDist = 0;
      m.classList.remove('is-drag');
    };
    stage.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    stage.addEventListener('touchstart', start, { passive: false });
    stage.addEventListener('touchmove', move, { passive: false });
    stage.addEventListener('touchend', end, { passive: true });
    stage.addEventListener('touchcancel', end, { passive: true });
    const onWheel = (ev) => {
      if (!ev.deltaY) return;
      ev.preventDefault();
      setZoom(zoom * (ev.deltaY < 0 ? 1.08 : 1 / 1.08), true);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    const zoomInput = m.querySelector('#crop-zoom');
    if (zoomInput) zoomInput.addEventListener('input', () => {
      setZoom(minZoom * (1 + (zoomInput.value / 100) * (MAX_FACTOR - 1)), true);
    });
    zoom = minZoom; apply();
    const rotateBtn = m.querySelector('#crop-rotate');
    if (rotateBtn) rotateBtn.onclick = () => {
      const c = document.createElement('canvas');
      const w = img.naturalWidth, h = img.naturalHeight;
      c.width = h; c.height = w;
      const cx = c.getContext('2d');
      cx.translate(h, 0); cx.rotate(Math.PI / 2);
      cx.drawImage(img, 0, 0);
      const data = c.toDataURL('image/png');
      const ni = new Image();
      ni.onload = () => {
        img = ni;
        minZoom = Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight);
        zoom = minZoom; ox = 0; oy = 0; if (zoomInput) zoomInput.value = '0';
        imgEl.style.backgroundImage = 'url(' + data + ')';
        apply();
      };
      ni.src = data;
    };
    m.querySelector('#crop-cancel').onclick = cleanup;
    m.querySelector('#crop-ok').onclick = () => {
      const cv = document.createElement('canvas'); cv.width = SIZE; cv.height = SIZE;
      const ctx = cv.getContext('2d');
      const srcX = ox / zoom, srcY = oy / zoom, srcW = VIEW / zoom, srcH = VIEW / zoom;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, SIZE, SIZE);
      cv.toBlob((b) => { cleanup(); if (b) onDone(b, 'avatar.png'); else toast('خطا در آماده‌سازی تصویر'); }, 'image/png', 0.92);
    };
    function cleanup() {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', end);
      stage.removeEventListener('wheel', onWheel);
      const esc = m._esc; if (esc) document.removeEventListener('keydown', esc);
      URL.revokeObjectURL(url);
      m.remove();
    }
    m._esc = (e) => { if (e.key === 'Escape') cleanup(); };
    document.addEventListener('keydown', m._esc);
    m.onclick = (e) => { if (e.target === m) cleanup(); };
  };
  img.onerror = () => { toast('خطا در خواندن تصویر'); URL.revokeObjectURL(url); };
  img.src = url;
}
function openGallery(dir, cb) {
  if (document.getElementById('gallery-modal')) return;
  const m = document.createElement('div'); m.id = 'gallery-modal'; m.className = 'modal-overlay';
  m.innerHTML = '<div class="modal"><div class="modal-head"><b>انتخاب از گالری</b><button class="icon-btn" data-close aria-label="بستن گالری">✕</button></div>' +
    '<div class="gallery-grid" id="gallery-grid"><div class="placeholder">در حال بارگذاری…</div></div>' +
    '<div class="modal-foot">تصویرهایی که از پینترست دانلود کردی رو توی پوشهٔ <code>public/img/' + dir + '</code> بریز تا اینجا نمایش داده شوند.</div></div>';
  document.body.appendChild(m);
  const close = () => m.remove();
  m.querySelector('[data-close]').onclick = close;
  m.addEventListener('click', (e) => { if (e.target === m || e.target.classList.contains('modal')) close(); });
  api('/api/images?dir=' + dir).then((r) => r.json()).then((d) => {
    const g = m.querySelector('#gallery-grid');
    if (!d.images || !d.images.length) { g.innerHTML = '<div class="placeholder">هنوز تصویری نیست. فایل‌ها رو در <code>public/img/' + dir + '</code> قرار بده.</div>'; return; }
    g.innerHTML = d.images.map((u) => '<button class="gallery-item" data-url="' + u + '"><img src="' + u + '" loading="lazy"></button>').join('');
    g.querySelectorAll('.gallery-item').forEach((b) => b.onclick = () => { close(); cb(b.dataset.url); });
  }).catch(() => { m.querySelector('#gallery-grid').innerHTML = '<div class="placeholder">خطا در بارگذاری گالری.</div>'; });
}
async function enterAsUser(username) {
  if (!(await uConfirm('وارد حساب @' + username + ' می‌شوید؟ پس از ورود می‌توانید با دکمه بازگشت به پنل ادمین برگردید.'))) return;
  localStorage.setItem('ft_admin_token', state.token);
  api('/api/admin/impersonate', { method: 'POST', body: JSON.stringify({ username }) }).then((r) => r.json()).then((d) => { if (d.token) { localStorage.setItem('ft_token', d.token); localStorage.removeItem('ft_me'); localStorage.removeItem('ft_me_ts'); location.reload(); } else toast(d.error || 'خطا'); });
}
function showImpersonateBanner() {
  if (!localStorage.getItem('ft_admin_token')) return;
  const me = (state.me && state.me.username) || '';
  let b = $('imp-banner');
  if (!b) { b = document.createElement('div'); b.id = 'imp-banner'; b.className = 'imp-banner'; document.body.appendChild(b); }
  b.innerHTML = 'شما به عنوان @' + esc(me) + ' وارد شده‌اید <button id="imp-back">بازگشت به پنل ادمین</button>';
  b.querySelector('#imp-back').onclick = () => { const t = localStorage.getItem('ft_admin_token'); if (t) { localStorage.setItem('ft_token', t); localStorage.removeItem('ft_admin_token'); localStorage.removeItem('ft_me'); localStorage.removeItem('ft_me_ts'); location.reload(); } };
}
async function startGroup(isChannel) {
  const name = await uPrompt('نام ' + (isChannel ? 'کانال' : 'گروه') + ':');
  if (!name) return;
  const body = { name: name, type: isChannel ? 'channel' : 'group' };
  if (isChannel) {
    const uid = await uPrompt('آیدی کانال (۳-۲۰ حرف/عدد/_، مثل my_channel):');
    if (uid === null) return;
    if (uid.trim()) body.username = uid.trim().replace(/^@/, '').toLowerCase();
    const vis = await uPrompt('نوع کانال:\n1 = عمومی (همه ببینند/جستجو کنند)\n2 = خصوصی (فقط با لینک)');
    if (vis === null) return;
    body.visibility = String(vis).trim() === '1' ? 'public' : 'private';
    const desc = await uPrompt('توضیح کانال (اختیاری):');
    if (desc === null) return;
    if (desc.trim()) body.description = desc.trim().slice(0, 200);
    const cats = ['tech', 'finance', 'sports', 'culture', 'fun', 'learn', 'media', 'games', 'study', 'other'];
    const cat = await uPrompt('دسته کانال (اختیاری):\n' + cats.map((c, i) => (i + 1) + ' = ' + GROUP_CAT_LABELS[c]).join('\n'));
    if (cat === null) return;
    const catIdx = parseInt(String(cat).trim(), 10);
    if (catIdx >= 1 && catIdx <= cats.length) body.category = cats[catIdx - 1];
  }
  const d = await (await api('/api/groups', { method: 'POST', body: JSON.stringify(body) })).json();
  if (!d.group || !d.group.id) { toast(d.error || 'ساخت گروه ناموفق بود'); return; }
  d.group.avatar = null;
  state.groups.push(d.group);
  if (state.ws) state.ws.send(JSON.stringify({ type: 'groups', groups: state.groups }));
  openRoom('group:' + d.group.id);
  setTimeout(async () => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const fd = new FormData(); fd.append('avatar', f);
      const res = await fetch('/api/groups/' + d.group.id + '/avatar', { method: 'POST', headers: { 'Authorization': 'Bearer ' + state.token }, body: fd });
      const r = await res.json();
      if (r.ok) { toast('آواتار ' + (isChannel ? 'کانال' : 'گروه') + ' تنظیم شد'); const g = state.groups.find((x) => x.id === d.group.id); if (g) g.avatar = r.avatar; buildChatList(); }
      input.remove();
    };
    if (await uConfirm('آیا می‌خواهید آواتار برای ' + (isChannel ? 'کانال' : 'گروه') + ' انتخاب کنید؟')) input.click(); else input.remove();
  }, 500);
}

/* THEME */
function cycleTheme() { const D = window.VXDesign; if (D && typeof D.setPref === 'function') { const pref = D.pref; const next = pref === 'dark' ? 'light' : (pref === 'light' ? 'system' : 'dark'); D.setPref(next); try { VXSettings.set('appearance.theme', D.theme); } catch(e){} } else { const themes = ['day', 'night', 'dark']; const cur = localStorage.getItem('vx_theme') || 'night'; const idx = (themes.indexOf(cur) + 1) % themes.length; localStorage.setItem('vx_theme', themes[idx]); applyAppearance(); } }
function applyVX() { $('app').classList.add('vx'); document.documentElement.style.setProperty('--radius', localStorage.getItem('vx_radius') || '18px'); }

/* FONT SIZE (settings) */
function setFont(delta) { state.fontScale = Math.max(12, Math.min(20, state.fontScale + delta)); localStorage.setItem('vx_fontsize', state.fontScale); applyAppearance(); }

/* AI PANEL */
async function aiOnMessage(roomId) { const inp = $('ai-input'); const text = inp.value.trim(); if (!text) return; inp.value = ''; appendAIMsg('user', text); const loading = appendAIMsg('bot', 'در حال فکر کردن…'); try { const d = await (await api('/api/ai', { method: 'POST', body: JSON.stringify({ action: 'ask', roomId: roomId, text: text }) })).json(); loading.textContent = d.result || d.error || 'پاسخی دریافت نشد'; } catch (e) { loading.textContent = 'خطا: ' + e.message; } }
function appendAIMsg(role, text) { const box = $('ai-conv'); const el = document.createElement('div'); el.className = 'ai-msg ' + role; el.textContent = text; box.appendChild(el); box.scrollTop = box.scrollHeight; return el; }

/* VIEW ROUTER */
function renderView(id, opts) {
  opts = opts || {};
  if (id === 'profile') { openOwnProfile(); return; }
  updateBottomNav();
  setMode('view'); viewHost.classList.remove('hidden'); viewHost.innerHTML = ''; viewHost.dataset.view = id;
  $('app').dataset.vxView = id;
  const title = NAV.find((n) => n.id === id);
  let icon = (title && title.icon) || 'layout';
  let label = title ? title.label : id;

  // Settings navigation state
  if (id === 'settings') {
    state.settingsCat = resolveCat(state.settingsCat || 'main');
    state.settingsSub = state.settingsSub || null;
  }

  const isSettings = id === 'settings';
  const cat = isSettings ? (state.settingsCat || 'main') : null;
  const sub = isSettings ? (state.settingsSub || null) : null;
  /* Phase 6: above 1100 the settings page is master/detail in one frame — the
     same category rows the phone shows on the left, the pushed page on the
     right. Below that it stays the phone's single column. */
  const twoCol = isSettings && window.innerWidth >= 1100;
  /* The pane shown on the right at >=1100: the phone's "main" list maps to the
     General detail, exactly as the master/detail model below does. */
  const detailCat = twoCol ? (cat === 'main' ? 'general' : cat) : cat;
  const onPage = isSettings && (cat !== 'main' || sub);
  const peHeader = isSettings && !twoCol && cat === 'profile-edit';
  const SUB_TITLES = { lastSeen:'آخرین بازدید و آنلاین', profilePhoto:'عکس پروفایل', phone:'شماره تلفن', bio:'بیوگرافی', birthday:'تاریخ تولد', forwards:'پیام‌های هدایت‌شده', calls:'تماس‌ها', voiceMessages:'پیام‌های صوتی', addToGroups:'دعوت به گروه و کانال', groups:'دعوت به گروه و کانال', messages:'چه کسی می‌تواند پیام دهد', blocked:'کاربران مسدود', devices:'دستگاه‌ها و نشست‌ها', password:'رمز عبور', readReceipts:'رسید خواندن', presence:'وضعیت آنلاین', typing:'نمایش در حال تایپ', private:'چت‌های خصوصی', group:'گروه‌ها', channel:'کانال‌ها', exceptions:'استثناها و گفتگوهای بی‌صدا', wallpaper:'پس‌زمینه چت' };

  // Header — names the detail pane, never a page the reader is not on.
  let headerIcon = icon;
  let headerLabel = label;
  let showBackToSettings = false;
  if (isSettings) {
    if (twoCol) {
      const cmeta = SETCATS[detailCat] || { icon: 'settings', title: 'تنظیمات' };
      headerIcon = cat === 'main' ? 'settings' : (cmeta.icon || 'settings');
      headerLabel = cat === 'main' ? 'تنظیمات' : (sub ? (SUB_TITLES[sub] || cmeta.title || 'تنظیمات') : (cmeta.title || 'تنظیمات'));
    } else if (onPage) {
      const cmeta = SETCATS[cat] || { icon: 'settings', title: cat };
      headerIcon = cmeta.icon || 'settings';
      // If sub-page, try to get a better title
      if (sub) {
        if (sub.indexOf('ex:') === 0) headerLabel = (sub.split(':')[1] === 'alwaysShare' ? 'همیشه مجاز' : 'هرگز مجاز');
        else headerLabel = SUB_TITLES[sub] || cmeta.title || 'تنظیمات';
      } else {
        headerLabel = cmeta.title || 'تنظیمات';
      }
      showBackToSettings = true;
    } else {
      headerIcon = 'settings';
      headerLabel = peHeader ? 'ویرایش پروفایل' : 'تنظیمات';
    }
  }

  const h = document.createElement('div'); h.className = 'view-head vxs-head';
  if (peHeader) headerLabel = 'ویرایش پروفایل';
  const backLabel = (isSettings && showBackToSettings) ? 'بازگشت' : 'بازگشت';
  const spacer = '<span class="vxs-spacer" aria-hidden="true"></span>';
  const backHtml = '<button class="icon-btn view-back" id="view-back" aria-label="' + escAttr(backLabel) + '"><i data-lucide="chevron-right" class="icon"></i></button>';
  if (id === 'contacts') {
    /* Contacts: back circle in the leading slot (to chats), title capsule,
       search + sort in the trailing action capsule. */
    viewHost.classList.add('vx-view-contacts');
    h.classList.add('tg-contacts-head');
    h.innerHTML = backHtml
      + '<h2 class="tg-head-title">مخاطبین</h2>'
      + '<div class="vxs-actions">'
      + '<button class="icon-btn tg-head-btn" id="ct-head-search" aria-label="جستجوی مخاطب" title="جستجو">' + ic('search') + '</button>'
      + '<button class="icon-btn tg-head-btn" id="ct-head-sort" aria-label="مرتب‌سازی مخاطبین" title="مرتب‌سازی">' + ic('arrow-up-down') + '</button>'
      + '</div>';
  } else {
    viewHost.classList.remove('vx-view-contacts');
    /* Every view uses the chat header's three slots: the back circle (root
       settings returns to chats, sub-pages pop the settings stack), the title
       capsule, and a trailing slot. */
    h.classList.add('tg-head-center', 'has-back');
    /* Phase 6: no page-level "Save" pill on profile edit. Each section owns
       its endpoint and its own save control — the same set the phone shows. */
    const trailing = spacer;
    h.innerHTML = backHtml
      + '<h2 class="tg-head-title">' + esc(headerLabel) + '</h2>'
      + trailing;
  }
  viewHost.appendChild(h);
  const peHeadSave = h.querySelector('#pe-head-save');
  if (peHeadSave) peHeadSave.onclick = () => { if (typeof window.__peSave === 'function') window.__peSave(); };
  const back = h.querySelector('#view-back');
  if (back) back.onclick = () => {
    if (isSettings) settingsBack();
    else switchNav('chats');
  };

  const wrap = document.createElement('div'); wrap.className = 'view-body'; viewHost.appendChild(wrap);

  if (id === 'ai') {
    wrap.innerHTML = '<div class="ai-card"><div class="ai-conv" id="ai-conv"></div><div class="ai-input-row"><input id="ai-input" placeholder="به دستیار پیام دهید…" /><button id="ai-send">' + ic('send') + '</button></div><div class="ai-actions"><button data-a="summarize">' + ic('file-text') + ' خلاصه کن</button><button data-a="reply">' + ic('corner-down-left') + ' پیشنهاد پاسخ</button><button data-a="translate">' + ic('languages') + ' ترجمه</button><button data-a="rewrite">' + ic('edit-3') + ' بازنویسی</button></div></div>';
    $('ai-send').onclick = () => aiOnMessage(state.room); $('ai-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') aiOnMessage(state.room); });
    wrap.querySelectorAll('.ai-actions button').forEach((b) => b.onclick = async () => { const a = b.dataset.a; if (a === 'summarize' && !state.room) return toast('ابتدا یک چت باز کن'); if (a === 'reply' && !state.room) return toast('ابتدا یک چت باز کن'); const act = a === 'summarize' ? 'summarize' : a === 'reply' ? 'reply' : a === 'translate' ? 'translate' : 'rewrite'; const d = await (await api('/api/ai', { method: 'POST', body: JSON.stringify({ action: act, roomId: state.room, text: $('ai-input').value }) })).json(); appendAIMsg('bot', d.result || d.error || ''); });
  } else if (id === 'contacts') { renderContacts(wrap); }
  else if (id === 'settings') {
    if (twoCol) {
      /* Left: the phone's category rows (identical markup, identical labels),
         with the active category highlighted. Right: the pushed page. */
      wrap.classList.add('settings-two-col');
      const layout = document.createElement('div');
      layout.className = 'settings-layout';
      const navPane = document.createElement('div');
      navPane.className = 'settings-pane settings-pane-nav';
      const contentPane = document.createElement('div');
      contentPane.className = 'settings-pane settings-pane-content';
      renderSettingsMain(navPane, detailCat);
      if (sub) {
        const backRow = document.createElement('button');
        backRow.type = 'button';
        backRow.className = 'set-detail-back';
        backRow.innerHTML = '<i data-lucide="chevron-right" class="icon"></i><span>بازگشت</span>';
        backRow.onclick = () => settingsBack();
        contentPane.appendChild(backRow);
      }
      renderSettingsPage(detailCat, sub, contentPane);
      layout.appendChild(navPane); layout.appendChild(contentPane);
      wrap.appendChild(layout);
    } else {
      wrap.classList.remove('settings-two-col');
      const content = document.createElement('div');
      content.className = 'set-page-content';
      if (cat === 'main' && !sub) {
        renderSettingsMain(content);
      } else {
        renderSettingsPage(cat, sub, content);
      }
      wrap.appendChild(content);
      // Slide animation
      const slide = opts.slide;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (slide && !reduce) {
        const dir = document.documentElement.dir || 'rtl';
        const forward = slide === 'forward';
        // In RTL, forward goes "left" visually? Telegram slides content from left when going deeper in RTL.
        const cls = forward ? 'set-slide-in-forward' : 'set-slide-in-back';
        content.classList.add(cls);
        setTimeout(() => content.classList.remove(cls), 300);
      }
    }
    // URL sync (replace on direct render without explicit nav)
    if (!opts.noUrl) {
      try { setSettingsUrl(state.settingsCat || 'main', state.settingsSub || null, true); } catch(e) {}
    }
  } else if (id === 'communities') {
    const gs = state.groups.filter((g) => g.type === 'group');
    if (!gs.length) vxEmptyPane(wrap, { title: 'هنوز کامیونیتی‌ای نساخته‌اید', sub: 'گروهی بسازید و دوستانتان را به آن اضافه کنید.', action: 'ساخت کامیونیتی', actionIcon: 'users', onAction: () => startGroup() });
    else { wrap.innerHTML = groupsHTML('group'); bindGroupCards(wrap); }
  }
  else if (id === 'channels') {
    const gs = state.groups.filter((g) => g.type === 'channel');
    if (!gs.length) vxEmptyPane(wrap, { title: 'هنوز کانالی نساخته‌اید', sub: 'کانالی برای انتشار عمومی بسازید.', action: 'ساخت کانال', actionIcon: 'megaphone', onAction: () => startGroup(true) });
    else { wrap.innerHTML = groupsHTML('channel'); bindGroupCards(wrap); }
  }
  else if (id === 'discover') { renderDiscover(wrap); }
  else if (id === 'cloud') { vxEmptyPane(wrap, { title: 'ابر ذخیره‌سازی فعال نیست', sub: 'در این نسخه فایل‌ها روی همین سرور نگه‌داری می‌شوند.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else if (id === 'tasks') { renderTasks(wrap); }
  else if (id === 'calendar') { renderCalendar(wrap); }
  else if (id === 'bookmarks') { renderBookmarksInto(wrap); }
  else if (id === 'saved') { renderSavedList(wrap); }
  else if (id === 'users') { if (state.me && state.me.isAdmin) renderUsers(wrap); else vxEmptyPane(wrap, { title: 'دسترسی محدود', sub: 'این بخش فقط برای مدیر کل است.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else if (id === 'signups') { if (state.me && state.me.isAdmin) renderSignups(wrap); else vxEmptyPane(wrap, { title: 'دسترسی محدود', sub: 'این بخش فقط برای مدیر کل است.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else if (id === 'reports') { if (state.me && state.me.isAdmin) renderReports(wrap); else vxEmptyPane(wrap, { title: 'دسترسی محدود', sub: 'این بخش فقط برای مدیر کل است.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else if (id === 'stats') { if (state.me && state.me.isAdmin) renderStats(wrap); else vxEmptyPane(wrap, { title: 'دسترسی محدود', sub: 'این بخش فقط برای مدیر کل است.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else if (id === 'audit') { if (state.me && state.me.isAdmin) renderAudit(wrap); else vxEmptyPane(wrap, { title: 'دسترسی محدود', sub: 'این بخش فقط برای مدیر کل است.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  else { vxEmptyPane(wrap, { title: 'این بخش در نسخهٔ فعلی نیست', sub: 'به‌زودی برمی‌گردد.', action: 'بازگشت به چت‌ها', actionIcon: 'message-square' }); }
  luc();
}
function gridCard(id, name, em) { return '<div class="grid-card" data-gc="' + id + '"><div class="gc-ic">' + em + '</div><div class="gc-name">' + name + '</div></div>'; }
async function renderDiscover(wrap) {
  wrap.innerHTML = '<div class="disc-sec"><div class="skeleton" style="height:120px"></div></div><div class="disc-sec"><div class="skeleton" style="height:120px"></div></div>';
  try {
    const d = await (await api('/api/groups/explore')).json().catch(() => ({}));
    const list = (d && d.groups) || [];
    if (!list.length) { wrap.innerHTML = '<div class="empty-state"><div class="es-ic">🧭</div><div class="es-title">کانال عمومی‌ای برای کشف نیست</div><div class="es-sub">بعداً دوباره سر بزنید</div></div>'; return; }
    const order = ['tech', 'finance', 'sports', 'culture', 'fun', 'learn', 'media', 'games', 'study', 'other'];
    const byCat = {};
    list.forEach((g) => { const c = (g.category && GROUP_CAT_LABELS[g.category]) ? g.category : 'other'; (byCat[c] = byCat[c] || []).push(g); });
    wrap.innerHTML = '';
    order.filter((c) => byCat[c] && byCat[c].length).forEach((c) => {
      const sec = document.createElement('div');
      sec.className = 'disc-sec';
      const head = document.createElement('div');
      head.className = 'disc-sec-t';
      head.textContent = GROUP_CAT_LABELS[c];
      const grid = document.createElement('div');
      grid.className = 'disc-grid';
      byCat[c].forEach((g) => grid.appendChild(exploreCardEl(g)));
      sec.appendChild(head); sec.appendChild(grid); wrap.appendChild(sec);
    });
  } catch (e) { wrap.innerHTML = '<div class="empty-state"><div class="es-ic">⚠️</div><div class="es-title">خطا در بارگذاری</div></div>'; }
}
function groupsHTML(type) { const gs = state.groups.filter((g) => g.type === type); if (!gs.length) return '<div class="placeholder">' + (type === 'channel' ? 'کانالی' : 'کامیونیتی‌ای') + ' یافت نشد. از منوی + ایجاد کنید.</div>'; return '<div class="group-list">' + gs.map((g) => '<div class="group-card" data-gid="' + g.id + '">' + avatarEl({ displayName: g.name }, 'md').outerHTML + '<div class="gc-name">' + esc(g.name) + '</div><div class="gc-sub">' + (Array.isArray(g.members) ? g.members.length : 0) + ' عضو</div></div>').join('') + '</div>'; }
function bindGroupCards(wrap) { wrap.querySelectorAll('.group-card').forEach((c) => { c.onclick = () => { const gid = c.dataset.gid; const me = state.me.username; const isMember = (() => { const g = state.groups.find((x) => x.id === gid); return g && g.members && g.members.some((m) => m.username === me); })(); if (isMember) openRoom('group:' + gid); else toast('ابتدا به گروه بپیوندید'); }; }); }

function manageGroup(g) {
  if (!g) return;
  const isCh = (g.type || 'group') === 'channel';
  const kindLbl = isCh ? 'کانال' : 'گروه';
  const pop = document.createElement('div'); pop.className = 'u-pop';
  pop.innerHTML =
    '<div class="u-pop-box mg-pop" style="width:min(420px,92vw)">' +
      '<div class="u-pop-title">مدیریت ' + kindLbl + '</div>' +
      '<div class="mg-row"><label>نام</label><input class="inp" data-k="name" value="' + esc(g.name || '') + '" maxlength="30" /></div>' +
      (isCh ? '<div class="mg-row"><label>آیدی (شناسه)</label><input class="inp" data-k="uname" value="' + esc(g.username || '') + '" placeholder="بدون @ — ۳ تا ۲۰ حرف/عدد/_" maxlength="20" dir="ltr" /></div>' : '') +
      (isCh ? '<div class="mg-row"><label>نوع کانال</label><div class="mg-seg">' +
        '<button class="btn sm" data-k="vis-pub" data-v="public">عمومی</button>' +
        '<button class="btn sm" data-k="vis-prv" data-v="private">خصوصی</button></div></div>' : '') +
      '<div class="mg-row"><label>توضیح</label><input class="inp" data-k="desc" value="' + esc(g.description || '') + '" maxlength="200" /></div>' +
      '<div class="mg-row mg-avatar"><label>عکس پروفایل</label><div class="mg-av-row"><span class="mg-av" data-k="avprev"></span>' +
        '<button class="btn sm" data-k="avpick">انتخاب عکس</button>' +
        '<button class="btn sm ghost" data-k="avclr">حذف</button></div></div>' +
      '<div class="u-pop-actions"><button class="btn sm ghost" data-k="0">انصراف</button><button class="btn sm" data-k="1">ذخیره</button></div>' +
    '</div>';
  document.body.appendChild(pop);
  const avPrev = pop.querySelector('[data-k="avprev"]');
  avPrev.className = 'av md mg-av';
  if (g.avatar) { const i = document.createElement('img'); i.src = g.avatar; avPrev.appendChild(i); } else avPrev.textContent = initial(g.name);
  let picked = null;
  pop.querySelector('[data-k="avpick"]').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      picked = f;
      const url = URL.createObjectURL(f);
      avPrev.innerHTML = '';
      const i = document.createElement('img'); i.src = url; avPrev.appendChild(i);
    };
    inp.click();
  };
  pop.querySelector('[data-k="avclr"]').onclick = () => { picked = 'clear'; avPrev.innerHTML = ''; avPrev.textContent = initial(g.name); };
  let visState = g.visibility || 'private';
  const paintVis = () => {
    pop.querySelectorAll('[data-k^="vis-"]').forEach((b) => {
      const on = b.dataset.v === visState;
      b.classList.toggle('primary', on);
      b.classList.toggle('ghost', !on);
    });
  };
  pop.querySelector('[data-k="vis-pub"]').onclick = () => { visState = 'public'; paintVis(); };
  pop.querySelector('[data-k="vis-prv"]').onclick = () => { visState = 'private'; paintVis(); };
  paintVis();
  pop.querySelector('[data-k="0"]').onclick = () => pop.remove();
  pop.querySelector('[data-k="1"]').onclick = async () => {
    const name = pop.querySelector('[data-k="name"]').value.trim();
    const uname = isCh ? pop.querySelector('[data-k="uname"]').value.trim().replace(/^@/, '').toLowerCase() : null;
    const desc = pop.querySelector('[data-k="desc"]').value.trim();
    if (!name) { toast('نام الزامی است'); return; }
    const body = { name };
    if (isCh) {
      body.username = uname || undefined;
      body.visibility = visState;
      body.description = desc || undefined;
      if (picked === 'clear') body.avatar = '';
    }
    const btn = pop.querySelector('[data-k="1"]'); btn.disabled = true; btn.textContent = '…';
    try {
      const res = await api('/api/groups/' + g.id, { method: 'PATCH', body: JSON.stringify(body) });
      const d = await res.json();
      if (!d.ok) { toast(d.error || 'ذخیره ناموفق'); btn.disabled = false; btn.textContent = 'ذخیره'; return; }
      Object.assign(g, d.group || {});
      if (picked && picked !== 'clear') {
        const fd = new FormData(); fd.append('avatar', picked);
        const ares = await fetch('/api/groups/' + g.id + '/avatar', { method: 'POST', headers: { 'Authorization': 'Bearer ' + state.token }, body: fd });
        const ar = await ares.json();
        if (ar.ok) g.avatar = ar.avatar;
      }
      pop.remove();
      toast(kindLbl + ' ذخیره شد');
       renderRoomHeader(); buildChatList();
       if (state.ws) state.ws.send(JSON.stringify({ type: 'groups', groups: state.groups }));
    } catch (e) { toast('خطا: ' + e.message); btn.disabled = false; btn.textContent = 'ذخیره'; }
  };
  luc();
}
function getTasks() { try { return JSON.parse(localStorage.getItem('vx_tasks') || '[]'); } catch (e) { return []; } }
function setTasks(t) { localStorage.setItem('vx_tasks', JSON.stringify(t)); }
function renderTasks(wrap) {
  const tasks = getTasks();
  let h = '<div class="tasks-view"><div class="task-add"><input id="task-input" class="inp" placeholder="افزودن وظیفه جدید…" style="flex:1"><button class="btn sm primary" id="task-add">افزودن</button></div>';
  h += '<div class="task-list">';
  if (!tasks.length) h += '<div class="placeholder">وظیفه‌ای ندارید.</div>';
  tasks.forEach((t) => { h += '<div class="task-item' + (t.done ? ' done' : '') + '" data-id="' + t.id + '"><span class="cl-box" data-act="toggle">' + (t.done ? ic('check') : '') + '</span><span class="task-text">' + esc(t.text) + '</span><span class="task-x" data-act="del">' + ic('x') + '</span></div>'; });
  h += '</div></div>';
  wrap.innerHTML = h;
  const add = () => { const inp = wrap.querySelector('#task-input'); const v = inp.value.trim(); if (!v) return; const tasks = getTasks(); tasks.push({ id: 't' + Date.now(), text: v, done: false }); setTasks(tasks); renderTasks(wrap); };
  wrap.querySelector('#task-add').onclick = add;
  wrap.querySelector('#task-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  wrap.querySelectorAll('.task-item').forEach((it) => {
    const id = it.dataset.id;
    it.querySelector('[data-act="toggle"]').onclick = () => { const ts = getTasks(); const t = ts.find((x) => x.id === id); if (t) t.done = !t.done; setTasks(ts); renderTasks(wrap); };
    it.querySelector('[data-act="del"]').onclick = () => { setTasks(getTasks().filter((x) => x.id !== id)); renderTasks(wrap); };
  });
  luc();
}
function renderCalendar(wrap) {
  const now = new Date();
  const month = now.toLocaleDateString('fa-IR', { month: 'long', year: 'numeric' });
  let h = '<div class="cal"><div class="cal-head">' + month + '</div><div class="cal-grid">';
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  for (let i = 1; i <= days; i++) h += '<div class="cal-day' + (i === now.getDate() ? ' today' : '') + '">' + i + '</div>';
  h += '</div></div>';
  const tasks = getTasks().filter((t) => !t.done);
  h += '<div class="cal-tasks"><h4>وظایف باقی‌مانده (' + tasks.length + ')</h4>';
  if (!tasks.length) h += '<div class="placeholder">وظیفه باز ندارید.</div>';
  tasks.forEach((t) => { h += '<div class="task-item" data-id="' + t.id + '"><span class="cl-box"></span><span class="task-text">' + esc(t.text) + '</span></div>'; });
  h += '</div>';
  wrap.innerHTML = h; luc();
}
function applyBackground() { var _bg='', _bgimg=''; try { _bg = localStorage.getItem('vx_bg') || ''; } catch(e){} try { _bgimg = localStorage.getItem('vx_bgimg') || ''; } catch(e){} document.documentElement.style.setProperty('--chat-bg', _bg); if (_bgimg) document.documentElement.style.setProperty('--chat-bg-img', "url('" + _bgimg + "')"); else document.documentElement.style.removeProperty('--chat-bg-img'); try { if (window.VXDesign && window.VXDesign.syncWallpaper) window.VXDesign.syncWallpaper(); } catch(e){} }
function persistActiveSkin() {
  let th = 'night', ac = 'blue';
  try { th = localStorage.getItem('vx_theme') || 'night'; } catch(e){}
  try { ac = localStorage.getItem('vx_accent') || 'blue'; } catch(e){}
  // vx_skin is authoritative: inferring from theme+accent collides with the paid
  // skin 'light' (day+blue) after returning to default with a light preference.
  let id = 'default'; try { id = localStorage.getItem('vx_skin') || 'default'; } catch (e) {}
  if (!SKINS.some(x => x.id === id)) id = 'default';
  try { localStorage.setItem('vx_skin', id); } catch(e){}
  if (state.me) state.me.activeSkin = id;
  try { api('/api/skin', { method: 'POST', body: JSON.stringify({ skin: id }) }).catch(() => {}); } catch(e){}
}
/* ═══════════════════════════════════════════════════════════════
   SETTINGS — Phase 1 restructure (Telegram-like IA, own UI)
   Navigation: stack-based (cat/sub), URL ?view=settings&cat=&sub=
   Skins store (renderSkinsSub/openSkinPreview/SKINS) is UNCHANGED.
   ═══════════════════════════════════════════════════════════════ */

const SETGRP_ORDER = ['حساب', 'تنظیمات', 'VortexGram Plus', 'پشتیبانی'];

const SETCATS = {
  /* حساب */
  'profile-edit':    { title: 'ویرایش پروفایل', icon: 'user-pen',    desc: 'نام، آواتار، نام کاربری، شماره، بیو', grp: 'حساب' },
  /* تنظیمات کلی */
  'general':         { title: 'تنظیمات کلی',     icon: 'sliders-horizontal', desc: 'ارسال، متن، پس‌زمینه، زبان، انیمیشن', grp: 'تنظیمات' },
  /* اعلان‌ها */
  'notifications':   { title: 'اعلان‌ها و صداها', icon: 'bell',      desc: 'خصوصی، گروه، کانال و استثناها', grp: 'تنظیمات' },
  /* حریم خصوصی */
  'privacy':         { title: 'حریم خصوصی و امنیت', icon: 'shield',  desc: 'دید، مسدودها، دستگاه‌ها و امنیت', grp: 'تنظیمات' },
  /* داده و حافظه */
  'data':            { title: 'داده و حافظه',     icon: 'hard-drive', desc: 'دانلود خودکار، مصرف و کش', grp: 'تنظیمات' },
  /* پوشه‌ها */
  'folders':         { title: 'پوشه‌های گفتگو',  icon: 'folder',     desc: 'دسته‌بندی گفتگوها', grp: 'VortexGram Plus' },
  /* پرمیوم */
  'premium':         { title: 'پرمیوم — رایگان برای همه', icon: 'crown', desc: 'سطح دسترسی واقعی حساب تو', grp: 'VortexGram Plus' },
  /* ظاهر */
  'skins':           { title: 'اسکین‌ها و تم‌ها', icon: 'paintbrush', desc: 'پوسته‌های آماده', grp: 'تنظیمات' },
  'appearance':      { title: 'ظاهر گفتگو',       icon: 'palette',    desc: 'رنگ تأکید، حباب، شیشه و چگالی', grp: 'تنظیمات' },
  /* AI */
  'ai':              { title: 'URIDOX AI',        icon: 'sparkles',   desc: 'دستیار هوشمند', grp: 'VortexGram Plus' },
  /* کمک */
  'help':            { title: 'کمک و درباره',     icon: 'info',       desc: 'پرسش‌ها، حریم خصوصی، شرایط، نسخه', grp: 'پشتیبانی' },
  /* خروج */
  'logout':          { title: 'خروج از حساب',     icon: 'log-out',    desc: 'خروج از این نشست', grp: 'پشتیبانی', action: 'logout', danger: true },
};

const SET_CAT_ALIASES = {
  account: 'profile-edit', chat: 'general', storage: 'data', devices: 'privacy',
  power: 'data', background: 'general', language: 'general', effects: 'appearance',
};
function resolveCat(cat) {
  if (!cat || cat === 'main') return cat || 'main';
  if (SETCATS[cat]) return cat;
  if (SET_CAT_ALIASES[cat]) return SET_CAT_ALIASES[cat];
  return cat;
}

/* ── Live subtitles ── */
function getCatSubtitle(cat) {
  try {
    const S = VXSettings;
    const me = state.me || {};
    if (cat === 'profile-edit') return (me.phone ? me.phone + ' · ' : '') + '@' + (me.username || '');
    if (cat === 'general') {
      const lang = S.get('language.code') === 'en' ? 'English' : 'فارسی';
      const enter = S.get('chat.enterToSend') !== false ? 'ارسال با Enter' : 'ارسال با دکمه';
      return lang + '، ' + enter;
    }
    if (cat === 'notifications') {
      const on = S.get('notifications.enabled') !== false;
      return on ? 'فعال' : 'غیرفعال';
    }
    if (cat === 'privacy') {
      const ls = S.get('privacy.lastSeen') || 'everybody';
      const map = { everybody: 'همه', contacts: 'مخاطبین', nobody: 'هیچ‌کس' };
      const al = Array.isArray(S.get('privacy.alwaysShare')) ? S.get('privacy.alwaysShare').length : 0;
      const nv = Array.isArray(S.get('privacy.neverShare')) ? S.get('privacy.neverShare').length : 0;
      const ex = al + nv;
      return 'آخرین بازدید: ' + (map[ls] || 'همه') + (ex ? '، ' + ex + ' استثنا' : '');
    }
    if (cat === 'data') return S.get('data.saveData') ? 'صرفه‌جویی فعال' : 'استاندارد';
    if (cat === 'folders') { const n = (typeof userFolders === 'function' ? userFolders() : []).length; return n ? n + ' پوشه' : 'بدون پوشه'; }
    if (cat === 'skins') {
      try { const id = localStorage.getItem('vx_skin') || 'default'; const sk = (typeof SKINS !== 'undefined' ? SKINS : []).find(x=>x.id===id); return sk ? sk.name : 'پیش‌فرض'; } catch(e) { return ''; }
    }
    if (cat === 'appearance') return 'رنگ، حباب، شیشه، چگالی';
    if (cat === 'ai') return S.get('ai.enabled') !== false ? 'فعال' : 'غیرفعال';
    if (cat === 'help') return 'راهنما، قوانین، نسخه';
  } catch(e) {}
  return '';
}

/* ── URL / stack navigation ── */
function setSettingsUrl(cat, sub, replace) {
  try {
    const p = new URLSearchParams(location.search);
    p.set('view', 'settings');
    if (cat && cat !== 'main') p.set('cat', cat); else p.delete('cat');
    if (sub) p.set('sub', sub); else p.delete('sub');
    const url = location.pathname + '?' + p.toString();
    if (replace) history.replaceState({ view: 'settings', cat: cat || 'main', sub: sub || null }, '', url);
    else history.pushState({ view: 'settings', cat: cat || 'main', sub: sub || null }, '', url);
  } catch(e) {}
}
function settingsNavigate(cat, sub, opts) {
  opts = opts || {};
  try { if (typeof exitSelectMode === 'function') exitSelectMode(); } catch (e) {}
  // Preserve the settings nav-pane scroll so returning to a section doesn't jump to top.
  let _preserveScroll = null;
  try {
    const navPane = document.querySelector('.settings-pane-nav');
    const body = document.querySelector('.view-body');
    _preserveScroll = { nav: navPane ? navPane.scrollTop : null, body: body ? body.scrollTop : null };
  } catch (e) {}
  const prev = { cat: state.settingsCat || 'main', sub: state.settingsSub || null };
  const next = { cat: resolveCat(cat || 'main'), sub: sub || null };
  if (prev.cat === next.cat && prev.sub === next.sub && !opts.force) return;
  state.settingsStack = state.settingsStack || [];
  if (!opts.back && !opts.replace) state.settingsStack.push(prev);
  state.settingsCat = next.cat;
  state.settingsSub = next.sub;
  state.settingsFocus = opts.focus || null;
  if (!opts.noUrl) setSettingsUrl(next.cat, next.sub, !!opts.replace);
  renderView('settings', { slide: opts.back ? 'back' : 'forward', noUrl: true });
  if (_preserveScroll) {
    try {
      const navPane = document.querySelector('.settings-pane-nav');
      const body = document.querySelector('.view-body');
      if (navPane && _preserveScroll.nav != null) navPane.scrollTop = _preserveScroll.nav;
      if (body && _preserveScroll.body != null) body.scrollTop = _preserveScroll.body;
    } catch (e) {}
  }
}
function settingsBack() {
  const restoreRowFocus = (cat) => {
    try {
      const el = document.querySelector('.settings-pane-nav [data-cat="' + cat + '"], .settings-main [data-cat="' + cat + '"]');
      if (el) el.focus({ preventScroll: true });
    } catch (e) {}
  };
  const stack = state.settingsStack || [];
  if (stack.length) {
    const prev = stack.pop();
    state.settingsCat = prev.cat; state.settingsSub = prev.sub;
    setSettingsUrl(prev.cat, prev.sub, true);
    renderView('settings', { slide: 'back', noUrl: true });
    restoreRowFocus(prev.cat);
    return;
  }
  const cat = state.settingsCat || 'main';
  const sub = state.settingsSub || null;
  if (sub) { settingsNavigate(cat, null, { back: true, replace: true }); restoreRowFocus(cat); return; }
  if (cat !== 'main') { settingsNavigate('main', null, { back: true, replace: true }); restoreRowFocus('general'); return; }
  switchNav('chats');
}
window.addEventListener('popstate', () => {
  try {
    if (state.nav !== 'settings') return;
    const p = new URLSearchParams(location.search);
    if (p.get('view') === 'settings') {
      const cat = resolveCat(p.get('cat') || 'main');
      const sub = p.get('sub') || null;
      /* Already showing this page? Nothing to do — rebuilding here reset the
         scroll position and re-ran the entrance animation on every Back. */
      if (cat === (state.settingsCat || 'main') && sub === (state.settingsSub || null) && document.querySelector('.view-body .settings-sub')) return;
      state.settingsCat = cat;
      state.settingsSub = sub;
      state.settingsStack = [];
      renderView('settings', { slide: 'back', noUrl: true });
    } else {
      state.settingsCat = 'main'; state.settingsSub = null; state.settingsStack = [];
    }
  } catch(e) {}
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.nav === 'settings' && window.innerWidth < 1280) {
    e.preventDefault(); settingsBack();
  }
}, true);

/* ── Search ── */
function setNorm(s) {
  return String(s == null ? '' : s)
    .replace(/[\u200c\u200d\u200e\u200f\ufe0f]/g, '')
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase().trim();
}
function buildSetSearchIndex() {
  return [
    { cat: 'profile-edit', title: 'ویرایش پروفایل', sub2: 'حساب', kw: 'profile edit نام آواتار پروفایل' },
    { cat: 'profile-edit', title: 'نام نمایشی', sub2: 'حساب', kw: 'display name نام', focus: '#pe-name' },
    { cat: 'profile-edit', title: 'نام کاربری', sub2: 'حساب', kw: 'username @ یوزرنیم', focus: '#pe-username' },
    { cat: 'profile-edit', title: 'شماره تلفن', sub2: 'حساب', kw: 'phone شماره موبایل', focus: '#pe-phone' },
    { cat: 'profile-edit', title: 'بیوگرافی', sub2: 'حساب', kw: 'bio بیو درباره', focus: '#pe-bio' },
    { cat: 'profile-edit', title: 'وضعیت', sub2: 'حساب', kw: 'status emoji وضعیت ایموجی', focus: '#pe-status' },
    { cat: 'profile-edit', title: 'تاریخ تولد', sub2: 'حساب', kw: 'birthday تولد', focus: '#pe-birthday' },
    { cat: 'general', title: 'ارسال با Enter', sub2: 'تنظیمات کلی', kw: 'enter send ارسال اینتر', focus: '#gen-enter' },
    { cat: 'general', title: 'اندازه متن', sub2: 'تنظیمات کلی', kw: 'text size font اندازه متن', focus: '#gen-textscale' },
    { cat: 'general', title: 'پس‌زمینه چت', sub2: 'تنظیمات کلی', kw: 'wallpaper background پس زمینه', focus: '#gen-wallpaper' },
    { cat: 'general', title: 'زبان', sub2: 'تنظیمات کلی', kw: 'language زبان', focus: '#gen-lang' },
    { cat: 'general', title: 'انیمیشن‌ها', sub2: 'تنظیمات کلی', kw: 'animation انیمیشن', focus: '#gen-anim' },
    { cat: 'skins', title: 'اسکین‌ها و تم‌ها', sub2: 'تنظیمات کلی', kw: 'skin theme تم اسکین پوسته' },
    { cat: 'notifications', title: 'اعلان‌های خصوصی', sub2: 'اعلان‌ها', kw: 'private خصوصی' },
    { cat: 'notifications', title: 'اعلان‌های گروه', sub2: 'اعلان‌ها', kw: 'group گروه' },
    { cat: 'notifications', title: 'اعلان‌های کانال', sub2: 'اعلان‌ها', kw: 'channel کانال' },
    { cat: 'notifications', title: 'پیش‌نمایش پیام', sub2: 'اعلان‌ها', kw: 'preview پیش نمایش' },
    { cat: 'notifications', title: 'صدا', sub2: 'اعلان‌ها', kw: 'sound صدا' },
    { cat: 'notifications', title: 'اعلان دسکتاپ', sub2: 'اعلان‌ها', kw: 'desktop دسکتاپ' },
    { cat: 'notifications', title: 'نشان خوانده‌نشده', sub2: 'اعلان‌ها', kw: 'badge شمارنده نشان' },
    { cat: 'notifications', title: 'استثناها', sub2: 'اعلان‌ها', kw: 'exception استثنا' },
    { cat: 'privacy', sub: 'lastSeen', title: 'آخرین بازدید و آنلاین', sub2: 'حریم خصوصی', kw: 'last seen online آخرین بازدید آنلاین' },
    { cat: 'privacy', sub: 'profilePhoto', title: 'عکس پروفایل', sub2: 'حریم خصوصی', kw: 'photo avatar عکس' },
    { cat: 'privacy', sub: 'phone', title: 'شماره تلفن', sub2: 'حریم خصوصی', kw: 'phone شماره' },
    { cat: 'privacy', sub: 'bio', title: 'بیوگرافی', sub2: 'حریم خصوصی', kw: 'bio بیو' },
    { cat: 'privacy', sub: 'birthday', title: 'تاریخ تولد', sub2: 'حریم خصوصی', kw: 'birthday تولد' },
    { cat: 'privacy', sub: 'forwards', title: 'پیام‌های هدایت‌شده', sub2: 'حریم خصوصی', kw: 'forward فوروارد هدایت' },
    { cat: 'privacy', sub: 'calls', title: 'تماس‌ها', sub2: 'حریم خصوصی', kw: 'calls تماس' },
    { cat: 'privacy', sub: 'voiceMessages', title: 'پیام‌های صوتی', sub2: 'حریم خصوصی', kw: 'voice صوتی ویس' },
    { cat: 'privacy', sub: 'addToGroups', title: 'دعوت به گروه و کانال', sub2: 'حریم خصوصی', kw: 'groups invite گروه دعوت' },
    { cat: 'privacy', sub: 'messages', title: 'چه کسی می‌تواند پیام دهد', sub2: 'حریم خصوصی', kw: 'messages پیام' },
    { cat: 'privacy', sub: 'blocked', title: 'کاربران مسدود', sub2: 'حریم خصوصی', kw: 'blocked مسدود بلاک' },
    { cat: 'privacy', sub: 'devices', title: 'دستگاه‌ها و نشست‌ها', sub2: 'حریم خصوصی', kw: 'devices sessions دستگاه نشست' },
    { cat: 'privacy', sub: 'readReceipts', title: 'رسید خواندن', sub2: 'حریم خصوصی', kw: 'read receipts تیک' },
    { cat: 'privacy', sub: 'presence', title: 'وضعیت آنلاین', sub2: 'حریم خصوصی', kw: 'online presence آنلاین' },
    { cat: 'privacy', sub: 'typing', title: 'نمایش در حال تایپ', sub2: 'حریم خصوصی', kw: 'typing تایپ' },
    { cat: 'privacy', sub: 'password', title: 'رمز عبور', sub2: 'حریم خصوصی', kw: 'password رمز پسورد 2fa' },
    { cat: 'data', title: 'دانلود خودکار', sub2: 'داده و حافظه', kw: 'auto download دانلود' },
    { cat: 'data', title: 'مصرف حافظه و کش', sub2: 'داده و حافظه', kw: 'cache storage کش پاکسازی' },
    { cat: 'data', title: 'صرفه‌جویی در باتری', sub2: 'داده و حافظه', kw: 'battery power باتری' },
    { cat: 'folders', title: 'پوشه‌های گفتگو', sub2: 'پوشه‌ها', kw: 'folder پوشه' },
    { cat: 'appearance', title: 'رنگ تأکید', sub2: 'ظاهر', kw: 'accent رنگ' },
    { cat: 'appearance', title: 'گردی حباب', sub2: 'ظاهر', kw: 'bubble radius حباب گردی' },
    { cat: 'appearance', title: 'کیفیت شیشه', sub2: 'ظاهر', kw: 'glass شیشه' },
    { cat: 'appearance', title: 'چگالی لیست', sub2: 'ظاهر', kw: 'density چگالی' },
    { cat: 'ai', title: 'URIDOX AI', sub2: 'هوش مصنوعی', kw: 'ai هوش مصنوعی' },
    { cat: 'help', title: 'پرسش‌های رایج', sub2: 'کمک', kw: 'faq سوال' },
    { cat: 'help', title: 'حریم خصوصی', sub2: 'کمک', kw: 'privacy حریم خصوصی' },
    { cat: 'help', title: 'شرایط استفاده', sub2: 'کمک', kw: 'terms شرایط' },
    { cat: 'help', title: 'نسخه', sub2: 'کمک', kw: 'version نسخه' },
    { cat: 'logout', title: 'خروج از حساب', sub2: 'نشست', kw: 'logout خروج', action: 'logout' },
  ];
}
let SET_SEARCH_INDEX = buildSetSearchIndex();
function setSearch(query) {
  const q = setNorm(query);
  if (!q) return [];
  return buildSetSearchIndex().filter((e) => setNorm((e.title||'') + ' ' + (e.sub2||'') + ' ' + (e.kw||'')).indexOf(q) >= 0);
}

/* ── UI helpers ── */
function setSectionTitle(t) { return '<div class="set-grp"><span>' + esc(t) + '</span></div>'; }
function setHint(text) { return '<div class="set-hint">' + text + '</div>'; }
function setNavRow(opts) {
  const icon = opts.icon ? '<span class="set-cat-ic" aria-hidden="true">' + ic(opts.icon) + '</span>' : '';
  const val = (opts.value != null && opts.value !== '') ? '<small class="set-row-val">' + esc(String(opts.value)) + '</small>' : '<small class="set-row-val"></small>';
  const chevron = opts.noChevron ? '' : '<i data-lucide="chevron-left" class="icon set-cat-go" aria-hidden="true"></i>';
  const cls = 'set-cat set-nav-row' + (opts.danger ? ' danger' : '') + (opts.active ? ' active' : '');
  const attrs = (opts.id ? ' id="' + escAttr(opts.id) + '"' : '') + (opts.cat ? ' data-cat="' + escAttr(opts.cat) + '"' : '') + (opts.sub ? ' data-sub="' + escAttr(opts.sub) + '"' : '') + (opts.action ? ' data-action="' + escAttr(opts.action) + '"' : '');
  return '<button type="button" class="' + cls + '"' + attrs + '>' + icon + '<span class="set-cat-txt"><b>' + esc(opts.title) + '</b>' + val + '</span>' + chevron + '</button>';
}

function setCatRow(k, activeCat) {
  const v = SETCATS[k]; if (!v) return '';
  const danger = !!(v.action === 'logout' || v.danger);
  const active = !danger && activeCat && activeCat === k;
  const sub = getCatSubtitle(k);
  return '<button type="button" class="set-cat' + (danger ? ' danger' : '') + (active ? ' active' : '') + '" data-cat="' + k + '"'
    + (v.action ? ' data-action="' + v.action + '"' : '')
    + (active ? ' aria-current="true"' : '')
    + ' aria-label="' + escAttr(v.title) + '">'
    + '<span class="set-cat-ic" aria-hidden="true">' + ic(v.icon) + '</span>'
    + '<span class="set-cat-txt"><b>' + esc(v.title) + '</b><small class="set-row-val">' + esc(sub) + '</small></span>'
    + (danger ? '' : '<i data-lucide="chevron-left" class="icon set-cat-go" aria-hidden="true"></i>')
    + '</button>';
}

function renderSettingsMain(wrap, activeCat) {
  const me = state.me || {};
  const body = document.createElement('div');
  body.className = 'settings-main';
  let h = '<div class="set-search"><i data-lucide="search" class="icon" aria-hidden="true"></i>'
    + '<input id="set-search" type="search" placeholder="جستجو در تنظیمات…" aria-label="جستجو در تنظیمات" autocomplete="off"></div>'
    + '<div id="set-search-results" class="set-search-results" hidden></div>'
    + '<div class="set-search-empty" id="set-search-empty" hidden>نتیجه‌ای پیدا نشد</div>'
    + '<div id="set-default">';

  // Profile card — one compact row: avatar, name + handle, chevron.
  const heroActive = activeCat === 'profile-edit';
  h += '<section class="set-profile-card set-profile-hero' + (heroActive ? ' active' : '') + '" role="button" tabindex="0" aria-label="پروفایل — ویرایش"' + (heroActive ? ' aria-current="true"' : '') + '>'
    + '<button type="button" class="set-hero-av set-hero-av-btn" id="set-hero-avatar" aria-label="تغییر عکس پروفایل" aria-haspopup="menu">' + avatarEl(me, 'lg', { noFlags: true }).outerHTML + '</button>'
    + '<div class="set-hero-meta">'
    + '<div class="set-hero-name">' + esc(me.displayName || me.username || '') + '</div>'
    + (me.phone ? '<div class="set-hero-sub" dir="ltr">' + esc(me.phone) + '</div>' : '')
    + '<div class="set-hero-sub" dir="ltr">@' + esc(me.username || '') + '</div>'
    + '</div>'
    + '<i data-lucide="chevron-left" class="icon set-cat-go set-hero-go" aria-hidden="true"></i>'
    + '</section>';

  SETGRP_ORDER.forEach((g) => {
    /* The profile card above is the edit-profile entry point (as in Telegram);
       a second "ویرایش پروفایل" row duplicated it and clipped its subtitle. */
    const keys = Object.keys(SETCATS).filter((k) => SETCATS[k].grp === g && k !== 'profile-edit');
    if (!keys.length) return;
    h += '<div class="set-grp"><span>' + esc(g) + '</span></div><div class="set-rows">' + keys.map(function(k){ return setCatRow(k, activeCat); }).join('') + '</div>';
  });
  h += '</div>';
  body.innerHTML = h;
  wrap.appendChild(body);

  // Bind clicks
  body.querySelectorAll('[data-cat]').forEach((c) => {
    c.onclick = (e) => {
      if (c.dataset.action === 'logout') { logout(); return; }
      try { c.blur(); } catch(err) {}
      settingsNavigate(c.dataset.cat, null);
    };
  });
  body.querySelectorAll('[data-sub]').forEach((c) => {
    c.onclick = () => { try { c.blur(); } catch(err) {} settingsNavigate(state.settingsCat || 'privacy', c.dataset.sub); };
  });
  const hero = body.querySelector('.set-profile-hero');
  if (hero) hero.addEventListener('click', (e) => {
    if (e.target.closest('[data-cat],[data-action]')) return;
    if (e.target.closest('#set-hero-avatar')) return; // avatar button handles its own menu
    settingsNavigate('profile-edit', null);
  });
  if (hero) hero.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('#set-hero-avatar')) return;
    e.preventDefault();
    settingsNavigate('profile-edit', null);
  });
  const heroAv = body.querySelector('#set-hero-avatar');
  if (heroAv) heroAv.onclick = (e) => {
    e.stopPropagation();
    if (!state.me || !state.me.avatar) { settingsNavigate('profile-edit', null); return; }
    openAvatarMenu(heroAv, () => { try { renderSettingsMain(wrap, activeCat); } catch (er) {} });
  };

  // Search
  const sInput = body.querySelector('#set-search');
  const sResults = body.querySelector('#set-search-results');
  const sEmpty = body.querySelector('#set-search-empty');
  const sDefault = body.querySelector('#set-default');
  const runSearch = () => {
    const q = setNorm(sInput.value);
    if (!q) { sResults.hidden = true; sEmpty.hidden = true; sDefault.hidden = false; sResults.innerHTML = ''; return; }
    const hits = setSearch(sInput.value);
    sDefault.hidden = true; sResults.hidden = false; sEmpty.hidden = hits.length > 0;
    sResults.innerHTML = hits.map((e, i) => {
      const meta = SETCATS[e.cat] || { icon: 'settings' };
      return '<button type="button" class="set-hit" data-hit="' + i + '">'
        + '<span class="set-cat-ic" aria-hidden="true">' + ic(meta.icon || 'settings') + '</span>'
        + '<span class="set-cat-txt"><b>' + esc(e.title) + '</b><small>' + esc(e.sub2 || '') + '</small></span>'
        + '<i data-lucide="chevron-left" class="icon set-cat-go" aria-hidden="true"></i></button>';
    }).join('');
    sResults.querySelectorAll('.set-hit').forEach((b) => {
      b.onclick = () => {
        const e = hits[Number(b.dataset.hit)]; if (!e) return;
        if (e.action === 'logout') { logout(); return; }
        settingsNavigate(e.cat, e.sub || null, { focus: e.focus || null });
      };
    });
    luc(sResults);
  };
  if (sInput) {
    sInput.addEventListener('input', runSearch);
    sInput.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { sInput.value = ''; runSearch(); } });
  }
  luc(body);
}


/* ── Page router ── */
function renderSettingsPage(cat, sub, wrap) {
  Array.from(wrap.querySelectorAll('.settings-sub')).forEach((b) => b.remove());
  const body = document.createElement('div'); body.className = 'settings-sub';
  const c = resolveCat(cat);
  try {
    if (sub) {
      renderSettingsSubPage(c, sub, body);
    } else {
      if (c === 'profile-edit') renderProfileEditPage(body);
      else if (c === 'general') renderGeneralPage(body);
      else if (c === 'notifications') renderNotificationsPage(body);
      else if (c === 'privacy') renderPrivacyMainPage(body);
      else if (c === 'data') renderDataPage(body);
      else if (c === 'folders') renderFoldersPage(body);
      else if (c === 'premium') renderPremiumPage(body);
      else if (c === 'skins') renderSkinsSub(body); // LOCKED
      else if (c === 'appearance') renderAppearancePage(body);
      else if (c === 'ai') renderAiPage(body);
      else if (c === 'help') renderHelpPage(body);
      else if (c === 'logout') { logout(); return; }
      else body.innerHTML = '<div class="placeholder">این بخش در دسترس نیست.</div>';
    }
  } catch (e) {
    console.error('settings render error', c, sub, e);
    body.innerHTML = '<div class="placeholder">خطا در نمایش این صفحه.</div>';
  }
  wrap.appendChild(body);
  luc(body);
  const focusSel = state.settingsFocus; state.settingsFocus = null;
  if (focusSel) {
    requestAnimationFrame(() => {
      const el = body.querySelector(focusSel);
      if (!el) return;
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch(e) { el.scrollIntoView(); }
      const row = el.closest('.settings-row, .settings-sec, .chip-row, .set-radio-row, .set-nav-row') || el;
      if (row) { row.classList.add('set-hit-flash'); setTimeout(() => row.classList.remove('set-hit-flash'), 1600); }
      if (typeof el.focus === 'function' && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { try { el.focus({ preventScroll: true }); } catch(e) {} }
    });
  }
}

function renderSettingsSubPage(cat, sub, body) {
  if (cat === 'privacy') {
    if (sub === 'blocked') return renderBlockedUsersPage(body);
    if (sub === 'devices') return renderDevicesPage(body);
    if (sub === 'password') return renderPasswordPage(body);
    if (sub && sub.indexOf('ex:') === 0) {
      const parts = sub.split(':'); // ex:alwaysShare:parentSub
      return renderExceptionPickerPage(body, parts[1] || 'alwaysShare', parts[2] || '');
    }
    if (['readReceipts','presence','typing'].includes(sub)) return renderPrivacyTogglePage(sub, body);
    if (['lastSeen','profilePhoto','phone','bio','birthday','forwards','calls','voiceMessages','addToGroups','groups','messages'].includes(sub)) return renderPrivacyRadioPage(sub, body);
  }
  if (cat === 'notifications') {
    if (['private','group','channel'].includes(sub)) return renderNotifTypePage(sub, body);
    if (sub === 'exceptions') return renderNotifExceptionsPage(body);
  }
  if (cat === 'general') {
    if (sub === 'wallpaper') return renderWallpaperPage(body);
  }
  body.innerHTML = '<div class="placeholder">این زیربخش یافت نشد.</div>';
}

function renderSettingsSub(cat, wrap) {
  // compat: old callers may pass cat only
  const c = resolveCat(cat);
  if (state.settingsCat !== c) state.settingsCat = c;
  renderSettingsPage(c, state.settingsSub || null, wrap);
}

/* ═══════════════════════════════════════════════════════════════
   Shared UI building blocks
   ═══════════════════════════════════════════════════════════════ */

function setSwitchRow(id, label, checked, hint, icon) {
  const ic2 = icon ? ic(icon) : '';
  const hintHtml = hint ? '<small class="set-row-hint">' + esc(hint) + '</small>' : '';
  return '<label class="settings-row set-toggle-row" ' + (id ? 'id="row-'+escAttr(id)+'"' : '') + '>'
    + (ic2 ? '<span class="set-row-ic" aria-hidden="true">' + ic2 + '</span>' : '')
    + '<span class="set-row-label"><span>' + esc(label) + '</span>' + hintHtml + '</span>'
    + '<label class="switch" aria-label="' + escAttr(label) + '"><input type="checkbox" id="' + escAttr(id) + '"' + (checked ? ' checked' : '') + '><span class="slider"></span></label>'
    + '</label>';
}
function setChipRow(attr, list, active, labelFn) {
  const chips = list.map((x) => '<button type="button" class="chip' + (x === active ? ' on' : '') + '" data-' + attr + '="' + escAttr(x) + '" aria-pressed="' + (x === active ? 'true' : 'false') + '">' + esc(labelFn ? labelFn(x) : x) + '</button>').join('');
  return '<div class="chip-row" role="group">' + chips + '</div>';
}
function setSelectRow(id, label, opts, value, icon) {
  const ic2 = icon ? ic(icon) : '';
  const options = opts.map((o) => {
    const v = typeof o === 'string' ? o : o.value;
    const l = typeof o === 'string' ? o : o.label;
    return '<option value="' + escAttr(v) + '"' + (v === value ? ' selected' : '') + '>' + esc(l) + '</option>';
  }).join('');
  return '<div class="settings-row"' + (id ? ' id="row-'+escAttr(id)+'"' : '') + '>'
    + (ic2 ? '<span class="set-row-ic" aria-hidden="true">' + ic2 + '</span>' : '')
    + '<span class="set-row-label"><span>' + esc(label) + '</span></span>'
    + '<select id="' + escAttr(id) + '" class="inp" aria-label="' + escAttr(label) + '">' + options + '</select></div>';
}

function privacyTierLabel(v) {
  return ({ everybody: 'همه', contacts: 'مخاطبین من', nobody: 'هیچ‌کس' })[v] || v || 'همه';
}
function privacyTierSubtitle(key) {
  try {
    const v = VXSettings.get('privacy.' + key) || 'everybody';
    const al = (Array.isArray(VXSettings.get('privacy.alwaysShare')) ? VXSettings.get('privacy.alwaysShare') : []).length;
    const nv = (Array.isArray(VXSettings.get('privacy.neverShare')) ? VXSettings.get('privacy.neverShare') : []).length;
    // Note: exceptions are global in current schema; show count
    return privacyTierLabel(v);
  } catch(e) { return ''; }
}

async function getMyChatsAndContacts() {
  // Build a searchable list of known users/chats for exception pickers
  const list = [];
  const seen = new Set();
  const me = (state.me && state.me.username) || '';
  const addUser = (u) => {
    if (!u) return;
    const username = u.username || u;
    if (!username || username === me || seen.has('u:' + username)) return;
    seen.add('u:' + username);
    list.push({ kind: 'user', id: username, title: u.displayName || username, subtitle: '@' + username, avatar: u.avatar || null, username });
  };
  try {
    if (Array.isArray(state.users)) state.users.forEach(addUser);
  } catch(e) {}
  try {
    const groups = state.groups || [];
    groups.forEach(g => {
      const gid = 'group:' + (g.id || g);
      if (seen.has(gid)) return;
      seen.add(gid);
      list.push({ kind: 'group', id: gid, title: g.name || g.title || 'گروه', subtitle: (g.members ? g.members.length + ' عضو' : 'گروه'), avatar: g.avatar || null, username: null });
    });
  } catch(e) {}
  // Also try to fetch contacts-like users from search/common rooms
  try {
    if (state.rooms && typeof state.rooms === 'object') {
      Object.keys(state.rooms).forEach(rid => {
        if (rid.startsWith('dm:')) {
          const other = rid.slice(3).split('|').find(p => p !== me);
          if (other && !seen.has('u:' + other)) addUser({ username: other, displayName: other });
        }
      });
    }
  } catch(e) {}
  // Try server search for broader list (best effort)
  try {
    const res = await fetch('/api/users/search?q=a', { headers: { 'Authorization': 'Bearer ' + (state.token||localStorage.getItem('vx_token')||'') } });
    if (res.ok) { const d = await res.json(); (d.users||[]).forEach(addUser); }
  } catch(e) {}
  return list;
}




/* ═══════════════════════════════════════════════════════════════
   PRIVACY PAGES (Phase 1-b)
   ═══════════════════════════════════════════════════════════════ */

const PRIVACY_TIER_ITEMS = {
  lastSeen:      { title: 'آخرین بازدید و آنلاین', hint: 'مشخص می‌کند چه کسی زمان آخرین بازدید و وضعیت آنلاین شما را ببیند.', tiers: ['everybody','contacts','nobody'], key: 'lastSeen' },
  profilePhoto:  { title: 'عکس پروفایل', hint: 'چه کسی می‌تواند عکس پروفایل شما را ببیند.', tiers: ['everybody','contacts','nobody'], key: 'profilePhoto' },
  phone:         { title: 'شماره تلفن', hint: 'چه کسی می‌تواند شماره تلفن شما را ببیند.', tiers: ['everybody','contacts','nobody'], key: 'phone' },
  bio:           { title: 'بیوگرافی', hint: 'چه کسی می‌تواند بیوگرافی شما را ببیند.', tiers: ['everybody','contacts','nobody'], key: 'bio' },
  birthday:      { title: 'تاریخ تولد', hint: 'چه کسی می‌تواند تاریخ تولد شما را ببیند.', tiers: ['everybody','contacts','nobody'], key: 'birthday' },
  forwards:      { title: 'پیام‌های هدایت‌شده', hint: 'چه کسی می‌تواند با هدایت پیام‌های شما، به حساب شما پیوند بزند.', tiers: ['everybody','contacts','nobody'], key: 'forwards' },
  calls:         { title: 'تماس‌ها', hint: 'چه کسی می‌تواند با شما تماس بگیرد.', tiers: ['everybody','contacts','nobody'], key: 'calls' },
  voiceMessages: { title: 'پیام‌های صوتی', hint: 'چه کسی می‌تواند برای شما پیام صوتی بفرستد.', tiers: ['everybody','contacts','nobody'], key: 'voiceMessages' },
  addToGroups:   { title: 'دعوت به گروه و کانال', hint: 'چه کسی می‌تواند شما را به گروه‌ها و کانال‌ها اضافه کند.', tiers: ['everybody','contacts','nobody'], key: 'addToGroups' },
  messages:      { title: 'چه کسی می‌تواند پیام دهد', hint: 'محدود کردن کسانی که می‌توانند به شما پیام مستقیم بدهند.', tiers: ['everybody','contacts','nobody'], key: 'messages' },
};

function renderPrivacyMainPage(body) {
  const S = VXSettings;
  const tier = (k) => privacyTierLabel(S.get('privacy.' + k) || (PRIVACY_TIER_ITEMS[k] && SETTINGS_DEFAULTS_FALLBACK(k)) || 'everybody');
  const exCount = () => {
    const al = Array.isArray(S.get('privacy.alwaysShare')) ? S.get('privacy.alwaysShare').length : 0;
    const nv = Array.isArray(S.get('privacy.neverShare')) ? S.get('privacy.neverShare').length : 0;
    const n = al + nv; return n ? n + ' استثنا' : '';
  };
  let h = '';
  h += setSectionTitle('چه کسی می‌تواند ببیند/انجام دهد');
  h += '<div class="set-rows">';
  [['lastSeen','eye'],['profilePhoto','image'],['phone','phone'],['bio','text'],['birthday','cake'],['forwards','forward'],['calls','phone-call'],['voiceMessages','mic'],['addToGroups','users'],['messages','message-circle']].forEach(([k,icon]) => {
    if (!PRIVACY_TIER_ITEMS[k]) return;
    const val = tier(k) + (exCount() ? ' · ' + exCount() : '');
    h += setNavRow({ icon, title: PRIVACY_TIER_ITEMS[k].title, value: tier(k), sub: 'p-' + k, id: 'priv-row-' + k });
  });
  h += '</div>';

  h += setSectionTitle('سایر تنظیمات حریم خصوصی');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'check-check', title: 'رسید خواندن', value: S.get('privacy.readReceipts') !== false ? 'فعال' : 'غیرفعال', sub: 'readReceipts', id: 'priv-row-read' });
  h += setNavRow({ icon: 'radio', title: 'وضعیت آنلاین', value: S.get('privacy.presence') !== false ? 'فعال' : 'غیرفعال', sub: 'presence', id: 'priv-row-presence' });
  h += setNavRow({ icon: 'keyboard', title: 'نمایش در حال تایپ', value: S.get('privacy.typing') !== false ? 'فعال' : 'غیرفعال', sub: 'typing', id: 'priv-row-typing' });
  h += '</div>';

  h += setSectionTitle('کاربران و نشست‌ها');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'ban', title: 'کاربران مسدود', value: '', sub: 'blocked', id: 'priv-row-blocked' });
  h += setNavRow({ icon: 'monitor-smartphone', title: 'دستگاه‌ها و نشست‌های فعال', value: '', sub: 'devices', id: 'priv-row-devices' });
  h += '</div>';

  h += setSectionTitle('امنیت');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'key-round', title: 'رمز عبور', value: '', sub: 'password', id: 'priv-row-password' });
  h += '</div>';

  body.innerHTML = h;

  // Bind sub navigation - rows with data-sub like 'p-lastSeen' map to radio pages
  body.querySelectorAll('[data-sub]').forEach(btn => {
    btn.onclick = () => {
      let sub = btn.dataset.sub;
      if (sub && sub.startsWith('p-')) sub = sub.slice(2);
      settingsNavigate('privacy', sub);
    };
  });
  luc(body);
}

function SETTINGS_DEFAULTS_FALLBACK(key) {
  const map = { lastSeen:'everybody', profilePhoto:'everybody', bio:'everybody', birthday:'contacts', phone:'nobody', addToGroups:'everybody', calls:'everybody', forwards:'everybody', groups:'everybody', voiceMessages:'everybody', messages:'everybody' };
  return map[key] || 'everybody';
}

function renderPrivacyRadioPage(key, body) {
  const item = PRIVACY_TIER_ITEMS[key];
  if (!item) { body.innerHTML = '<div class="placeholder">یافت نشد.</div>'; return; }
  const S = VXSettings;
  const cur = S.get('privacy.' + key) || SETTINGS_DEFAULTS_FALLBACK(key);
  const al = Array.isArray(S.get('privacy.alwaysShare')) ? S.get('privacy.alwaysShare') : [];
  const nv = Array.isArray(S.get('privacy.neverShare')) ? S.get('privacy.neverShare') : [];

  const tiers = [
    { v: 'everybody', label: 'همه' },
    { v: 'contacts', label: 'مخاطبین من' },
    { v: 'nobody', label: 'هیچ‌کس' },
  ];

  let h = '';
  h += '<div class="settings-sec"><h3>' + esc(item.title) + '</h3>';
  h += '<div class="set-radio-group" role="radiogroup" aria-label="' + escAttr(item.title) + '">';
  tiers.forEach(t => {
    const checked = cur === t.v ? ' checked' : '';
    h += '<label class="settings-row set-radio-row"><span class="set-row-label"><span>' + esc(t.label) + '</span></span>'
      + '<input type="radio" name="priv-tier-' + escAttr(key) + '" value="' + escAttr(t.v) + '"' + checked + '></label>';
  });
  h += '</div>';
  h += setHint(item.hint);
  h += '</div>';

  h += setSectionTitle('استثناها');
  h += '<div class="set-rows">';
  h += '<button type="button" class="set-cat set-nav-row" id="ex-always"><span class="set-cat-ic" aria-hidden="true">' + ic('user-plus') + '</span><span class="set-cat-txt"><b>همیشه مجاز</b><small class="set-row-val">' + al.length + ' کاربر</small></span><i data-lucide="chevron-left" class="icon set-cat-go"></i></button>';
  h += '<button type="button" class="set-cat set-nav-row" id="ex-never"><span class="set-cat-ic" aria-hidden="true">' + ic('user-minus') + '</span><span class="set-cat-txt"><b>هرگز مجاز</b><small class="set-row-val">' + nv.length + ' کاربر</small></span><i data-lucide="chevron-left" class="icon set-cat-go"></i></button>';
  h += '</div>';
  h += setHint('کاربران «هرگز مجاز» حتی اگر در دسته مجاز باشند، دسترسی ندارند. «همیشه مجاز» اولویت دارد مگر در «هرگز مجاز» باشند.');

  // Special handling for lastSeen: also sync presence conceptually
  if (key === 'lastSeen') {
    h += setHint('این تنظیم، دیدن آخرین بازدید و وضعیت آنلاین شما را کنترل می‌کند.');
  }

  body.innerHTML = h;

  body.querySelectorAll('input[name="priv-tier-' + key + '"]').forEach(r => {
    r.onchange = () => {
      if (!r.checked) return;
      S.set('privacy.' + key, r.value);
      // For lastSeen, also adjust presence bool for backward compat (nobody => presence false)
      if (key === 'lastSeen') {
        S.set('privacy.presence', r.value !== 'nobody');
      }
      // calls/voiceMessages/messages/addToGroups use same keys
      S.flush();
      toast('ذخیره شد');
    };
  });

  // Exception pickers open as sub-sub pages
  const exA = body.querySelector('#ex-always');
  const exN = body.querySelector('#ex-never');
  if (exA) exA.onclick = () => renderExceptionPicker(body, 'همیشه مجاز', 'alwaysShare', key);
  if (exN) exN.onclick = () => renderExceptionPicker(body, 'هرگز مجاز', 'neverShare', key);

  luc(body);
}

// Exception picker rendered inline as a sub-view in same page context via stack
function renderExceptionPicker(bodyParent, title, listKey, parentSub) {
  settingsNavigate('privacy', 'ex:' + listKey + ':' + (parentSub || ''), { });
}
// Actual rendering happens in router for ex: pages
function renderExceptionPickerPage(body, listKey, parentSub) {
  const S = VXSettings;
  const getList = () => Array.isArray(S.get('privacy.' + listKey)) ? S.get('privacy.' + listKey).slice() : [];
  let selected = new Set(getList());
  let allItems = [];
  let q = '';

  const draw = () => {
    const filtered = q ? allItems.filter(it => setNorm((it.title||'') + ' ' + (it.subtitle||'') + ' ' + (it.username||'')).indexOf(setNorm(q)) >= 0) : allItems;
    let h = '<div class="settings-sec"><h3>' + esc(listKey === 'alwaysShare' ? 'همیشه مجاز' : 'هرگز مجاز') + '</h3>';
    h += '<div class="set-search" style="margin:8px 0"><i data-lucide="search" class="icon"></i>'
      + '<input id="ex-search" type="search" placeholder="جستجوی کاربر یا گفتگو…" value="' + escAttr(q) + '" autocomplete="off"></div>';
    h += '<div class="set-hint" id="ex-count">' + selected.size + ' مورد انتخاب شده</div>';
    if (!filtered.length) {
      h += '<div class="placeholder">موردی برای نمایش نیست.</div>';
    } else {
      h += '<div class="set-picker-list">';
      filtered.forEach(it => {
        const key = it.username || it.id;
        const on = selected.has(key);
        h += '<label class="settings-row set-picker-row" data-pkey="' + escAttr(key) + '">'
          + '<span class="set-picker-av">' + avatarEl({ username: key, displayName: it.title, avatar: it.avatar }, 'sm').outerHTML + '</span>'
          + '<span class="set-row-label"><span>' + esc(it.title) + '</span><small class="set-row-hint">' + esc(it.subtitle || '') + '</small></span>'
          + '<input type="checkbox" class="ex-pick-cb" data-key="' + escAttr(key) + '"' + (on ? ' checked' : '') + '>'
          + '</label>';
      });
      h += '</div>';
    }
    h += '<div style="margin-top:12px;display:flex;gap:8px"><button class="btn primary" id="ex-save">ذخیره</button><button class="btn" id="ex-cancel">انصراف</button></div></div>';
    body.innerHTML = h;
    const sinp = body.querySelector('#ex-search');
    if (sinp) {
      sinp.oninput = () => { q = sinp.value; const start = sinp.selectionStart; draw(); const s2 = body.querySelector('#ex-search'); if (s2) { s2.focus(); try { s2.setSelectionRange(start,start); } catch(e){} } };
    }
    body.querySelectorAll('.ex-pick-cb').forEach(cb => {
      cb.onchange = () => {
        if (cb.checked) selected.add(cb.dataset.key); else selected.delete(cb.dataset.key);
        const c = body.querySelector('#ex-count'); if (c) c.textContent = selected.size + ' مورد انتخاب شده';
      };
    });
    const saveBtn = body.querySelector('#ex-save');
    if (saveBtn) saveBtn.onclick = async () => {
      S.set('privacy.' + listKey, Array.from(selected));
      try { await S.flush(); } catch(e) {}
      toast('ذخیره شد');
      settingsBack();
    };
    const cancelBtn = body.querySelector('#ex-cancel');
    if (cancelBtn) cancelBtn.onclick = () => settingsBack();
    luc(body);
  };

  body.innerHTML = '<div class="settings-sec"><div class="placeholder">در حال بارگذاری…</div></div>';
  getMyChatsAndContacts().then(items => { allItems = items || []; draw(); }).catch(() => { allItems = []; draw(); });
}

function renderPrivacyTogglePage(key, body) {
  const titles = { readReceipts: 'رسید خواندن', presence: 'وضعیت آنلاین', typing: 'نمایش در حال تایپ' };
  const hints = {
    readReceipts: 'اگر رسید خواندن غیرفعال باشد، نه رسید پیام‌هایتان را می‌دهید و نه رسید خواندن دیگران را می‌بینید.',
    presence: 'اگر وضعیت آنلاین غیرفعال باشد، دیگران وضعیت آنلاین شما را نمی‌بینند.',
    typing: 'اگر غیرفعال باشد، وضعیت «در حال نوشتن» شما برای دیگران نمایش داده نمی‌شود.'
  };
  const S = VXSettings;
  const val = S.get('privacy.' + key) !== false;
  let h = '<div class="settings-sec">';
  h += setSwitchRow('priv-toggle-' + key, titles[key] || key, val, hints[key] || '');
  h += '</div>';
  body.innerHTML = h;
  const inp = body.querySelector('#priv-toggle-' + key);
  if (inp) inp.onchange = () => { S.set('privacy.' + key, inp.checked); S.flush(); toast('ذخیره شد'); };
  luc(body);
}

async function renderBlockedUsersPage(body) {
  body.innerHTML = '<div class="settings-sec"><div class="placeholder">در حال بارگذاری…</div></div>';
  let blocked = [];
  let err = null;
  try {
    const r = await api('/api/blocked');
    const d = await r.json().catch(() => ({}));
    if (r.ok) blocked = d.users || d.blocked || [];
    else err = d.error || 'خطا در دریافت لیست';
  } catch(e) { err = 'خطا در ارتباط'; }

  const draw = () => {
    let h = '<div class="settings-sec"><h3>کاربران مسدود</h3>';
    h += '<div class="set-rows"><button type="button" class="set-cat set-nav-row" id="blk-add"><span class="set-cat-ic">' + ic('user-plus') + '</span><span class="set-cat-txt"><b>افزودن کاربر</b><small class="set-row-val">از گفتگوها</small></span></button></div>';
    if (err) { h += '<div class="placeholder">' + esc(err) + '</div>'; }
    else if (!blocked.length) { h += '<div class="placeholder">کاربر مسدودی ندارید.</div>'; }
    else {
      h += '<div class="set-rows" id="blk-list">';
      blocked.forEach(u => {
        const uname = u.username || u;
        const dname = u.displayName || uname;
        h += '<div class="settings-row set-blocked-row" data-u="' + escAttr(uname) + '">'
          + '<span class="set-picker-av">' + avatarEl({ username: uname, displayName: dname, avatar: u.avatar }, 'sm').outerHTML + '</span>'
          + '<span class="set-row-label"><span>' + esc(dname) + '</span><small class="set-row-hint">@' + esc(uname) + '</small></span>'
          + '<button class="btn sm" data-unblock="' + escAttr(uname) + '">رفع مسدودیت</button></div>';
      });
      h += '</div>';
    }
    h += '</div>';
    body.innerHTML = h;
    const addBtn = body.querySelector('#blk-add');
    if (addBtn) addBtn.onclick = () => openBlockedAddPicker(blocked, () => renderBlockedUsersPage(body));
    body.querySelectorAll('[data-unblock]').forEach(btn => {
      btn.onclick = async () => {
        if (!await uConfirm('رفع مسدودیت این کاربر؟')) return;
        try {
          const r = await api('/api/unblock', { method: 'POST', body: JSON.stringify({ username: btn.dataset.unblock }) });
          if (!r.ok) { const d = await r.json().catch(()=>({})); toast(d.error || 'خطا'); return; }
          toast('رفع شد');
          renderBlockedUsersPage(body);
        } catch(e) { toast('خطا در ارتباط'); }
      };
    });
    luc(body);
  };
  draw();
}

function openBlockedAddPicker(already, onDone) {
  getMyChatsAndContacts().then(items => {
    const blockedSet = new Set((already||[]).map(u => (u.username||u)));
    const candidates = items.filter(it => it.username && !blockedSet.has(it.username));
    if (!candidates.length) { toast('کاربری برای افزودن یافت نشد'); return; }
    // Render as sub-page
    const wrap = document.querySelector('.settings-pane-content') || document.querySelector('.view-body');
    // simpler: prompt-like overlay using settings navigation style
    const modal = document.createElement('div');
    modal.className = 'set-inline-picker';
    modal.innerHTML = '<div class="settings-sec"><h3>انتخاب کاربر برای مسدود کردن</h3><div class="set-search" style="margin:8px 0"><i data-lucide="search" class="icon"></i><input id="blk-search" type="search" placeholder="جستجو…"></div><div id="blk-candidates"></div><div style="margin-top:8px"><button class="btn" id="blk-cancel">انصراف</button></div></div>';
    // insert at top of current body
    const container = document.querySelector('.settings-sub') || document.querySelector('.view-body');
    if (!container) { toast('خطا'); return; }
    container.innerHTML = '';
    container.appendChild(modal);
    let q = '';
    const drawC = () => {
      const filtered = q ? candidates.filter(it => setNorm(it.title+' '+it.subtitle).indexOf(setNorm(q)) >= 0) : candidates;
      const list = modal.querySelector('#blk-candidates');
      if (!filtered.length) { list.innerHTML = '<div class="placeholder">موردی نیست.</div>'; }
      else {
        list.innerHTML = '<div class="set-rows">' + filtered.map(it => '<button type="button" class="set-cat set-nav-row" data-bu="' + escAttr(it.username) + '"><span class="set-picker-av">' + avatarEl({ username: it.username, displayName: it.title, avatar: it.avatar }, 'sm').outerHTML + '</span><span class="set-cat-txt"><b>' + esc(it.title) + '</b><small class="set-row-val">@' + esc(it.username) + '</small></span></button>').join('') + '</div>';
      }
      list.querySelectorAll('[data-bu]').forEach(b => b.onclick = async () => {
        if (!await uConfirm('این کاربر مسدود شود؟')) return;
        try {
          const r = await api('/api/block', { method: 'POST', body: JSON.stringify({ username: b.dataset.bu }) });
          if (!r.ok) { const d = await r.json().catch(()=>({})); toast(d.error || 'خطا'); return; }
          toast('مسدود شد');
          if (onDone) onDone();
        } catch(e) { toast('خطا در ارتباط'); }
      });
      luc(modal);
    };
    modal.querySelector('#blk-search').oninput = (e) => { q = e.target.value; drawC(); };
    modal.querySelector('#blk-cancel').onclick = () => { if (onDone) onDone(); };
    drawC();
    luc(modal);
  });
}

async function renderDevicesPage(body) {
  body.innerHTML = '<div class="settings-sec"><div class="placeholder">در حال بارگذاری نشست‌ها…</div></div>';
  let devices = [];
  let err = null;
  try {
    const r = await api('/api/profile/devices');
    const d = await r.json().catch(() => ({}));
    if (r.ok) devices = d.devices || d.sessions || [];
    else err = d.error || 'خطا در دریافت نشست‌ها';
  } catch(e) { err = 'خطا در ارتباط'; }

  const draw = () => {
    let h = '<div class="settings-sec"><h3>دستگاه‌ها و نشست‌های فعال</h3>';
    if (err) {
      h += '<div class="placeholder">' + esc(err) + '</div>';
    } else if (!devices.length) {
      h += '<div class="placeholder">نشست فعالی یافت نشد.</div>';
    } else {
      h += '<div class="set-rows" id="dev-list">';
      devices.forEach((d, i) => {
        const name = d.device || d.name || d.platform || d.userAgent || 'دستگاه';
        const sub = [d.ip, d.lastActive ? new Date(d.lastActive).toLocaleString('fa-IR') : '', d.current ? 'این دستگاه' : ''].filter(Boolean).join(' · ');
        h += '<div class="settings-row dev-row" data-idx="' + i + '">'
          + '<span class="dev-ic">' + ic('smartphone') + '</span>'
          + '<span class="set-row-label"><span>' + esc(String(name).slice(0,80)) + '</span><small class="set-row-hint">' + esc(sub) + '</small></span>'
          + (d.current ? '<span class="chip on">فعلی</span>' : '<button class="btn sm" data-revoke="' + i + '">خروج</button>')
          + '</div>';
      });
      h += '</div>';
      if (devices.some(d => !d.current)) {
        h += '<div style="margin-top:10px"><button class="btn" id="dev-revoke-others">خروج از سایر نشست‌ها</button></div>';
      }
    }
    h += '</div>';
    body.innerHTML = h;
    body.querySelectorAll('[data-revoke]').forEach(btn => {
      btn.onclick = async () => {
        const idx = parseInt(btn.dataset.revoke, 10);
        const dev = devices[idx];
        if (!dev) return;
        if (!await uConfirm('خروج از این نشست؟')) return;
        try {
          const r = await api('/api/profile/devices/revoke', { method: 'POST', body: JSON.stringify({ id: dev.id || dev.token || dev.deviceId || idx }) });
          if (!r.ok) { const d = await r.json().catch(()=>({})); toast(d.error || 'خطا'); return; }
          toast('نشست خاتمه یافت');
          renderDevicesPage(body);
        } catch(e) { toast('خطا در ارتباط'); }
      };
    });
    const revOthers = body.querySelector('#dev-revoke-others');
    if (revOthers) revOthers.onclick = async () => {
      if (!await uConfirm('خروج از همه نشست‌های دیگر؟')) return;
      try {
        const r = await api('/api/profile/devices/revoke-others', { method: 'POST', body: JSON.stringify({}) });
        if (!r.ok) { const d = await r.json().catch(()=>({})); toast(d.error || 'خطا'); return; }
        toast('سایر نشست‌ها خاتمه یافت');
        renderDevicesPage(body);
      } catch(e) { toast('خطا در ارتباط'); }
    };
    luc(body);
  };
  draw();
}

async function renderPasswordPage(body) {
  const me = state.me || {};
  const hasPass = !!me.hasPassword;
  let h = '<div class="settings-sec"><h3>رمز عبور</h3>';
  h += '<div class="set-hint">تغییر رمز عبور حساب.</div>';
  h += '<div class="settings-row" style="flex-direction:column;align-items:stretch;gap:8px">';
  if (hasPass) h += '<input type="password" id="pw-current" class="inp" placeholder="رمز فعلی" autocomplete="current-password">';
  h += '<input type="password" id="pw-new" class="inp" placeholder="رمز جدید" autocomplete="new-password">';
  h += '<input type="password" id="pw-new2" class="inp" placeholder="تکرار رمز جدید" autocomplete="new-password">';
  h += '<button class="btn primary" id="pw-save">' + (hasPass ? 'تغییر رمز' : 'تنظیم رمز') + '</button>';
  h += '</div></div>';

  h += '<div class="settings-sec"><h3>تأیید دومرحله‌ای</h3>';
  h += '<div class="placeholder">این قابلیت در حال حاضر در سمت سرور پشتیبانی کامل ندارد و به‌زودی فعال می‌شود.</div>';
  h += '</div>';

  h += '<div class="settings-sec"><h3>حذف خودکار</h3>';
  h += setSelectRow('sec-inactive', 'حذف حساب در صورت غیرفعال بودن', [
    { value: 'off', label: 'خاموش' }, { value: '1m', label: '۱ ماه' }, { value: '3m', label: '۳ ماه' }, { value: '6m', label: '۶ ماه' }, { value: '1y', label: '۱ سال' }
  ], VXSettings.get('security.inactiveDelete') || 'off');
  h += setHint('در صورت عدم فعالیت در بازه انتخابی، حساب ممکن است طبق سیاست سرور حذف شود.');
  h += '</div>';

  body.innerHTML = h;

  const save = body.querySelector('#pw-save');
  if (save) save.onclick = async () => {
    const cur = body.querySelector('#pw-current') ? body.querySelector('#pw-current').value : '';
    const nw = (body.querySelector('#pw-new') || {}).value || '';
    const nw2 = (body.querySelector('#pw-new2') || {}).value || '';
    if (nw.length < 6) { toast('رمز جدید حداقل ۶ کاراکتر'); return; }
    if (nw !== nw2) { toast('تکرار رمز مطابقت ندارد'); return; }
    try {
      const r = await api('/api/password-change', { method: 'POST', body: JSON.stringify({ current: cur, password: nw }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast(d.error || 'خطا'); return; }
      if (d.me) state.me = d.me;
      toast('رمز به‌روزرسانی شد');
      renderPasswordPage(body);
    } catch(e) { toast('خطا در ارتباط'); }
  };

  const inactive = body.querySelector('#sec-inactive');
  if (inactive) inactive.onchange = () => { VXSettings.set('security.inactiveDelete', inactive.value); VXSettings.flush(); toast('ذخیره شد'); };

  luc(body);
}


/* ═══════════════════════════════════════════════════════════════
   PROFILE PHOTO — unified avatar interaction (menu / sheet / crop / viewer)
   Inspired by modern messengers' structure; all markup, icons and behavior
   are our own. No Telegram code or assets are used.
   ═══════════════════════════════════════════════════════════════ */

let _avLastFocus = null;
let _avKeyHandler = null;
let _avAfterChange = null; // optional callback to refresh the calling view
function _avOpen() { return !!(window.VXMenu && VXMenu.isOpen && VXMenu.isOpen('avatar')); }
function closeAvatarMenu(opts) {
  opts = opts || {};
  try { if (window.VXMenu && VXMenu.isOpen && VXMenu.isOpen('avatar')) VXMenu.close(opts.immediate ? 'avatar-immediate' : 'avatar'); } catch (e) {}
  _avLastFocus = opts.noFocusReturn ? null : _avLastFocus;
}
function openAvatarMenu(anchor, afterChange) {
  _avLastFocus = anchor || document.activeElement;
  _avAfterChange = typeof afterChange === 'function' ? afterChange : null;
  const me = state.me || {};
  const hasPhoto = !!me.avatar;
  const items = [{ id: 'new', icon: 'upload', label: 'انتخاب عکس جدید', onSelect: avPickFile }];
  if (hasPhoto) {
    items.push({ id: 'view', icon: 'eye', label: 'مشاهده عکس', onSelect: avViewPhoto });
    items.push({ id: 'remove', icon: 'trash-2', label: 'حذف عکس', danger: true, onSelect: avConfirmRemove });
  }
  items.push({ id: 'cancel', label: 'انصراف', cancel: true });
  VXMenu.open({ id: 'avatar', anchor: anchor || null, ariaLabel: 'عکس پروفایل', items: items });
}
function avPickFile() {
  const inp = $('avatar-input');
  if (!inp) { toast('امکان انتخاب عکس در دسترس نیست'); return; }
  inp.value = '';
  // We own this input globally; ensure a single handler that routes to crop+upload.
  inp.onchange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    e.target.value = '';
    if (!/^image\/(jpeg|png|webp)$/.test((f.type || '').toLowerCase())) { toast('فقط عکس jpg/png/webp مجاز است', 'error'); return; }
    if (f.size > 5 * 1024 * 1024) { toast('حجم عکس باید کمتر از ۵ مگابایت باشد', 'error'); return; }
    openAvatarCrop(f, (blob, name) => avUploadAvatar(blob, name));
  };
  inp.click();
}
function avRefreshAll() {
  try { renderNav(); renderDock && renderDock(); } catch (e) {}
  try { scheduleChatListRefresh(0); buildChatList && buildChatList(); } catch (e) {}
  try { if (state.room) renderRoomHeader(); } catch (e) {}
  try {
    const pv = document.querySelector('#view-host .profile-view');
    if (pv && pv.dataset && pv.dataset.uid === (state.me && state.me.username)) renderProfile(state.me.username);
  } catch (e) {}
  // Re-render whichever profile surface is on screen so the new photo appears at once.
  try {
    const peBtn = $('pe-avatar-btn');
    if (peBtn && peBtn.isConnected) {
      const sub = peBtn.closest('.settings-sub');
      if (sub) renderProfileEditPage(sub);
    }
  } catch (e) {}
  if (_avAfterChange) { const cb = _avAfterChange; _avAfterChange = null; try { cb(); } catch (e) {} }
}
function avSetProgress(pct) {
  const ring = $('av-ring'); if (!ring) return;
  const circ = ring.querySelector('circle.av-ring-fill'); if (!circ) return;
  if (pct == null) { ring.classList.add('hidden'); return; }
  const btn = $('pe-avatar-btn');
  if (btn) {
    const r = btn.getBoundingClientRect();
    ring.style.left = (r.left + r.width / 2) + 'px';
    ring.style.top = (r.top + r.height / 2) + 'px';
    btn.classList.add('uploading');
  }
  ring.classList.remove('hidden');
  const C = 2 * Math.PI * 44;
  circ.style.strokeDasharray = String(C);
  circ.style.strokeDashoffset = String(C * (1 - Math.max(0, Math.min(1, pct / 100))));
}
async function avUploadAvatar(blob, name) {
  const me = state.me || {};
  const previous = me.avatar || null;
  avSetProgress(0);
  try {
    const fd = new FormData(); fd.append('file', blob, name || 'avatar.png');
    const data = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/profile/avatar');
      if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
      xhr.upload.onprogress = (p) => { if (p.lengthComputable) avSetProgress(p.loaded / p.total * 100); };
      xhr.onload = () => { let d = {}; try { d = JSON.parse(xhr.responseText || '{}'); } catch (e) {} if (xhr.status >= 200 && xhr.status < 300 && d.me) resolve(d); else reject(new Error(d.error || 'آپلود ناموفق بود')); };
      xhr.onerror = () => reject(new Error('خطای شبکه در آپلود'));
      xhr.send(fd);
    });
    avSetProgress(null);
    state.me = Object.assign({}, state.me, data.me);
    toast('عکس پروفایل بهروز شد');
    avRefreshAll();
    const btn = $('pe-avatar-btn'); if (btn) btn.classList.remove('uploading');
  } catch (e) {
    avSetProgress(null);
    const btn = $('pe-avatar-btn'); if (btn) btn.classList.remove('uploading');
    // Restore previously shown photo on failure (we never mutated state.me on failure).
    if (previous) state.me = Object.assign({}, state.me, { avatar: previous });
    toast((e && e.message) ? e.message : 'آپلود عکس ناموفق بود. لطفاً دوباره تلاش کنید.', 'error');
    avRefreshAll();
  }
}
function avViewPhoto() {
  const me = state.me || {}; if (!me.avatar) return;
  // Reuse the unified media viewer in "profile" mode: gold ring, ambient glow, name/username.
  const items = [{ url: me.avatar, src: me.avatar, name: me.displayName || me.username, kind: 'image', date: '', isProfile: true }];
  const v = openLightbox(items, 0, { sender: me.displayName || me.username, date: me.username ? '@' + me.username : '', profileMode: true });
  if (v) v.classList.add('lightbox-profile');
}
function avConfirmRemove() {
  const ov = document.createElement('div'); ov.className = 'av-dialog-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'حذف عکس پروفایل');
  ov.innerHTML = '<div class="av-dialog"><div class="av-dialog-ic">' + ic('trash-2') + '</div>'
    + '<h3>حذف عکس پروفایل؟</h3>'
    + '<p>عکس فعلی از حساب شما حذف می‌شود. می‌توانید دوباره عکس دیگری انتخاب کنید.</p>'
    + '<div class="av-dialog-actions"><button type="button" class="btn" data-act="cancel">لغو</button><button type="button" class="btn danger" data-act="remove">حذف عکس</button></div></div>';
  document.body.appendChild(ov); applyIcons(ov);
  const close = () => { document.removeEventListener('keydown', esc); ov.remove(); };
  const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', esc);
  ov.querySelector('[data-act="cancel"]').onclick = close;
  ov.onclick = (e) => { if (e.target === ov) close(); };
  const rb = ov.querySelector('[data-act="remove"]');
  rb.onclick = async () => {
    rb.disabled = true;
    try {
      const r = await api('/api/profile/avatar', { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'حذف عکس ناموفق بود');
      state.me = Object.assign({}, state.me, d.me || { avatar: null });
      close(); toast('عکس پروفایل حذف شد'); avRefreshAll();
    } catch (e) { rb.disabled = false; toast((e && e.message) || 'خطا در حذف عکس', 'error'); }
  };
  try { ov.querySelector('[data-act="cancel"]').focus(); } catch (e) {}
}
function avHandleIncomingFile(f) {
  if (!f) return;
  if (!/^image\/(jpeg|png|webp)$/.test((f.type || '').toLowerCase())) { toast('فقط عکس jpg/png/webp مجاز است', 'error'); return; }
  if (f.size > 5 * 1024 * 1024) { toast('حجم عکس باید کمتر از ۵ مگابایت باشد', 'error'); return; }
  openAvatarCrop(f, (blob, name) => avUploadAvatar(blob, name));
}
function bindAvatarDropPaste(el) {
  if (!el) return;
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('drag-over'); });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('drag-over'); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) avHandleIncomingFile(f); });
}

// avatar menu: paste-on-avatar and close-on-resize only — the menu itself is
// VXMenu, which owns outside click, Esc and focus.
(function initAvatarMenuWiring(){
  window.addEventListener('resize', () => { if (_avOpen()) closeAvatarMenu({ immediate: true, noFocusReturn: true }); });
  // Paste an image directly onto the profile editor avatar (when it is visible).
  document.addEventListener('paste', (e) => {
    const btn = $('pe-avatar-btn');
    if (!btn || !btn.isConnected) return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.type && it.type.indexOf('image/') === 0) {
        const f = it.getAsFile();
        if (f) { e.preventDefault(); avHandleIncomingFile(f); return; }
      }
    }
  });
})();

/* ═══════════════════════════════════════════════════════════════
   PROFILE EDIT PAGE (Phase 1-a)
   ═══════════════════════════════════════════════════════════════ */

function renderProfileEditPage(body) {
  if (body && body.classList) body.classList.add('pe-page');
  const me = state.me || {};
  const bio = String(me.bio || '');
  const bioMax = Number(me.entitlements && me.entitlements.bioMax) || 70;
  const birthday = String(me.birthday || '');
  const emojiStatus = String(me.emojiStatus || '');
  const originalBio = bio;
  const originalUsername = String(me.username || '');
  const originalBirthday = birthday;
  const originalStatus = emojiStatus;

  let h = '';
  h += '<div class="vx-form-page" data-vx-form>';
  // Avatar hero — single centered control, no card / title / extra buttons.
  h += '<div class="pe-hero">'
    + '<button type="button" class="pe-avatar-btn" id="pe-avatar-btn" aria-label="تغییر عکس پروفایل" aria-haspopup="menu" aria-expanded="false">'
    + '<span class="pe-avatar-media">' + avatarEl(me, 'xxl', { noFlags: true }).outerHTML + '</span>'
    + '<span class="pe-avatar-hover" aria-hidden="true">' + ic('camera') + '<span>تغییر عکس</span></span>'
    + '<span class="pe-avatar-cam" aria-hidden="true">' + ic('camera') + '</span>'
    + '</button>'
    + '<div class="pe-hero-meta"><div class="pe-hero-name">' + esc(me.displayName || me.username || '') + '</div>'
    + '<div class="pe-hero-line" dir="ltr">@' + esc(me.username || '') + '</div></div>'
    + '</div>';

  h += '<div class="vx-form-sec">اطلاعات شخصی</div>';
  h += '<div class="vx-form-group">';
  // Name — clean single field, saved from the 56px toolbar.
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-name">نام نمایشی</label>'
    + '<div class="vx-fi-wrap"><input type="text" id="pe-name" class="vx-fi" value="' + escAttr(me.displayName || '') + '" placeholder="نام نمایشی" maxlength="25" autocomplete="off"><button type="button" id="pe-name-save" class="vx-form-inline-save" aria-label="ذخیره نام" title="ذخیره نام" hidden>' + ic('check') + '</button></div>'
    + '<div class="vx-form-help">برای ذخیره Enter و برای لغو Esc را فشار دهید.</div>'
    + '</div>';
  // Bio with counter
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-bio">بیوگرافی</label>'
    + '<div class="vx-fi-wrap is-area"><textarea id="pe-bio" class="vx-fta" rows="2" maxlength="' + bioMax + '" placeholder="درباره خودتان بنویسید…">' + esc(bio) + '</textarea><small id="pe-bio-count" class="vx-form-counter">' + bio.length + '/' + bioMax + '</small></div>'
    + '<button class="btn primary sm" id="pe-bio-save" hidden>ذخیره بیو</button>'
    + '</div>';
  // Username with live availability
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-username">نام کاربری</label>'
    + '<div class="vx-fi-wrap"><span class="vx-form-prefix">@</span><input type="text" id="pe-username" class="vx-fi" value="' + escAttr(me.username || '') + '" placeholder="username" dir="ltr" maxlength="32" autocomplete="off"><button class="btn primary sm" id="pe-username-save" hidden>ذخیره نام کاربری</button></div>'
    + '<div id="pe-username-status" class="vx-form-help">نام کاربری یکتای شما</div>'
    + '<div class="vx-form-help" id="pe-username-link" dir="ltr"></div>'
    + '</div>';
  h += '</div>';

  h += '<div class="vx-form-sec">تماس و تولد</div>';
  h += '<div class="vx-form-group">';
  // Phone with verification code
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-phone">شماره تلفن</label>'
    + '<div class="vx-fi-wrap"><input type="tel" id="pe-phone" class="vx-fi" value="' + escAttr(me.phone || '') + '" placeholder="09xxxxxxxxx" dir="ltr"></div>'
    + '<div id="pe-phone-step2" style="display:none;flex-direction:column;gap:8px;margin-block-start:8px">'
    + '<div class="vx-fi-wrap"><input type="text" id="pe-phone-code" class="vx-fi" placeholder="کد تأیید" dir="ltr" inputmode="numeric" maxlength="6"><span class="vx-form-counter">0/6</span></div>'
    + '<button class="btn primary sm" id="pe-phone-verify">تأیید کد</button>'
    + '</div>'
    + '<div style="display:flex;gap:8px;margin-block-start:8px"><button class="btn sm" id="pe-phone-send">ارسال کد تأیید</button></div>'
    + '<div id="pe-phone-status" class="vx-form-help"></div>'
    + '</div>';
  // Birthday with "who can see" link
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-birthday">تاریخ تولد</label>'
    + '<div class="vx-fi-wrap"><input type="text" id="pe-birthday" class="vx-fi" value="' + escAttr(birthday) + '" placeholder="مثال: ۱۳۸۰/۰۱/۱۵" dir="ltr"></div>'
    + '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-block-start:8px"><button class="btn primary sm" id="pe-birthday-save" hidden>ذخیره تاریخ تولد</button>'
    + '<button type="button" class="btn sm" id="pe-birthday-privacy">چه کسی می‌بیند؟</button></div>'
    + '</div>';
  h += '</div>';

  h += '<div class="vx-form-sec">وضعیت</div>';
  h += '<div class="vx-form-group">';
  h += '<div class="vx-form-field">'
    + '<label class="vx-form-label" for="pe-status">ایموجی وضعیت</label>'
    + '<div class="vx-fi-wrap"><input type="text" id="pe-status" class="vx-fi" value="' + escAttr(emojiStatus) + '" placeholder="مثلاً 😊" maxlength="8"><span class="vx-form-counter">0/8</span></div>'
    + '<div style="display:flex;gap:8px;margin-block-start:8px"><button class="btn primary sm" id="pe-status-save" hidden>ذخیره وضعیت</button><button class="btn sm" id="pe-status-clear">حذف</button></div>'
    + '<div class="vx-form-help">وضعیت ایموجی کوتاه کنار نام شما نمایش داده می‌شود.</div>'
    + '</div>';
  h += '</div>';
  h += '<div class="vx-form-error" id="pe-error" role="alert"></div>';
  h += '</div>';

  body.innerHTML = h;

  // Avatar — one button; no photo opens the file picker directly, otherwise the menu.
  const avBtn = body.querySelector('#pe-avatar-btn');
  if (avBtn) {
    avBtn.setAttribute('aria-expanded', 'false');
    avBtn.onclick = () => {
      if (!state.me || !state.me.avatar) { avPickFile(); return; }
      const wasOpen = _avOpen();
      openAvatarMenu(avBtn, () => renderProfileEditPage(body));
      avBtn.setAttribute('aria-expanded', wasOpen ? 'false' : 'true');
    };
    bindAvatarDropPaste(avBtn);
  }

  // Name — save control only appears when the value actually changed; Enter/Esc.
  const nameInp = body.querySelector('#pe-name');
  const nameSave = body.querySelector('#pe-name-save');
  const originalName = String(me.displayName || '');
  const toggleNameSave = () => { if (nameSave) nameSave.hidden = !nameInp || nameInp.value.trim() === originalName || !nameInp.value.trim(); };
  if (nameInp) {
    nameInp.addEventListener('input', toggleNameSave);
    nameInp.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (nameSave && !nameSave.hidden) nameSave.click(); }
      else if (e.key === 'Escape') { e.preventDefault(); nameInp.value = originalName; toggleNameSave(); nameInp.blur(); }
    });
  }
  const saveName = async () => {
    const v = (nameInp ? nameInp.value : '').trim().slice(0, 25);
    if (!v) { toast('نام نمی‌تواند خالی باشد'); return; }
    if (v === originalName) { if (nameSave) nameSave.hidden = true; return; }
    if (nameSave) nameSave.disabled = true;
    try {
      /* /api/rename تنها مسیر معتبر تغییر نام است: ادمین فوری اعمال می‌کند و
         کاربر عادی درخواستش ثبت می‌شود و باید منتظر تأیید ادمین بماند. */
      const r2 = await api('/api/rename', { method: 'POST', body: JSON.stringify({ displayName: v }) });
      const d2 = await r2.json().catch(()=>({}));
      if (r2.ok && d2.applied) {
        if (d2.me) Object.assign(state.me, d2.me); else state.me.displayName = v;
        toast('نام ذخیره شد'); avRefreshAll();
        if (nameSave) nameSave.hidden = true;
        if (nameInp) nameInp.value = v;
      } else if (r2.ok && d2.applied === false) {
        // Non-admin display-name changes need approval: be honest, keep the old name.
        toast('درخواست تغییر نام ارسال شد و پس از تأیید ادمین اعمال می‌شود');
        if (nameInp) nameInp.value = originalName;
        if (nameSave) nameSave.hidden = true;
      } else {
        toast((d2 && d2.error) || 'خطا در ذخیره نام');
        if (nameInp) nameInp.value = originalName;
        if (nameSave) nameSave.hidden = true;
      }
    } catch(e) { toast('خطا در ارتباط'); }
    if (nameSave) nameSave.disabled = false;
  };
  if (nameSave) nameSave.onclick = saveName;

  // Bio with counter
  const bioInp = body.querySelector('#pe-bio');
  const bioCount = body.querySelector('#pe-bio-count');
  if (bioInp && bioCount) bioInp.oninput = () => { bioCount.textContent = bioInp.value.length + '/' + bioMax; };
  const bioSave = body.querySelector('#pe-bio-save');
  const saveBio = async () => {
    const v = (bioInp ? bioInp.value : '').trim().slice(0, bioMax);
    bioSave.disabled = true;
    try {
      const r = await api('/api/profile/bio', { method: 'POST', body: JSON.stringify({ bio: v }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'خطا'); }
      else { if (d.me) state.me = d.me; else state.me.bio = v; toast('بیو ذخیره شد'); }
    } catch(e) { toast('خطا در ارتباط'); }
    bioSave.disabled = false;
  };
  if (bioSave) bioSave.onclick = saveBio;

  // Username live availability
  const unInp = body.querySelector('#pe-username');
  const unStatus = body.querySelector('#pe-username-status');
  const unLink = body.querySelector('#pe-username-link');
  const unSave = body.querySelector('#pe-username-save');
  let unTimer = null;
  const updateUnLink = () => { const v = (unInp.value||'').trim().replace(/^@/, ''); if (unLink) unLink.textContent = v ? (location.origin + '/@' + v) : ''; };
  updateUnLink();
  if (unInp) unInp.oninput = () => {
    updateUnLink();
    clearTimeout(unTimer);
    const v = unInp.value.trim().replace(/^@/, '');
    if (!v || v === (state.me && state.me.username)) { unStatus.textContent = 'نام کاربری فعلی'; unStatus.style.color = ''; return; }
    unStatus.textContent = 'در حال بررسی…'; unStatus.style.color = '';
    unTimer = setTimeout(async () => {
      try {
        const r = await api('/api/profile/username-available?username=' + encodeURIComponent(v));
        const d = await r.json().catch(()=>({}));
        if (d.available) { unStatus.textContent = 'این نام کاربری آزاد است'; unStatus.style.color = 'var(--success, #2ecc71)'; }
        else { unStatus.textContent = d.error || 'این نام کاربری در دسترس نیست'; unStatus.style.color = 'var(--danger, #e74c3c)'; }
      } catch(e) { unStatus.textContent = 'خطا در بررسی'; unStatus.style.color = ''; }
    }, 400);
  };
  const saveUsername = async () => {
    const v = (unInp.value||'').trim().replace(/^@/, '');
    if (!v) { toast('نام کاربری نمی‌تواند خالی باشد'); return; }
    unSave.disabled = true;
    try {
      const r = await api('/api/profile/username', { method: 'POST', body: JSON.stringify({ username: v }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'خطا در ذخیره نام کاربری'); }
      else { if (d.me) state.me = d.me; else state.me.username = v; toast('نام کاربری ذخیره شد'); updateUnLink(); try { renderNav(); } catch(e){} }
    } catch(e) { toast('خطا در ارتباط'); }
    unSave.disabled = false;
  };
  if (unSave) unSave.onclick = saveUsername;

  // Phone with code verification
  const phInp = body.querySelector('#pe-phone');
  const phSend = body.querySelector('#pe-phone-send');
  const phStep2 = body.querySelector('#pe-phone-step2');
  const phCode = body.querySelector('#pe-phone-code');
  const phVerify = body.querySelector('#pe-phone-verify');
  const phStatus = body.querySelector('#pe-phone-status');
  if (phSend) phSend.onclick = async () => {
    const phone = (phInp.value||'').trim();
    if (!phone) { toast('شماره را وارد کنید'); return; }
    phSend.disabled = true;
    try {
      const r = await api('/api/profile/phone/send-code', { method: 'POST', body: JSON.stringify({ phone }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'خطا در ارسال کد'); phStatus.textContent = d.error || 'خطا'; }
      else {
        phStep2.style.display = 'flex';
        if (d.devCode) {
          // حالت تست: کد روی همان صفحه نمایش داده و پر می‌شود (پیامکی ارسال نمی‌شود).
          phCode.value = d.devCode;
          phStatus.textContent = 'کد تأیید در همین صفحه نمایش داده شد: ' + d.devCode;
          toast('کد تأیید در همین صفحه نمایش داده شد');
        } else { phStatus.textContent = 'کد تأیید ارسال شد'; toast('کد ارسال شد'); }
      }
    } catch(e) { toast('خطا در ارتباط'); }
    phSend.disabled = false;
  };
  if (phVerify) phVerify.onclick = async () => {
    const phone = (phInp.value||'').trim();
    const code = (phCode.value||'').trim();
    if (!code) { toast('کد را وارد کنید'); return; }
    phVerify.disabled = true;
    try {
      const r = await api('/api/profile/phone', { method: 'POST', body: JSON.stringify({ phone, code }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'کد نامعتبر'); }
      else { if (d.me) state.me = d.me; else state.me.phone = phone; toast('شماره ذخیره شد'); phStep2.style.display = 'none'; phStatus.textContent = 'شماره تأیید شد'; }
    } catch(e) { toast('خطا در ارتباط'); }
    phVerify.disabled = false;
  };

  // Birthday
  const bdInp = body.querySelector('#pe-birthday');
  const bdSave = body.querySelector('#pe-birthday-save');
  const bdPriv = body.querySelector('#pe-birthday-privacy');
  const saveBirthday = async () => {
    const v = (bdInp.value||'').trim();
    bdSave.disabled = true;
    try {
      const r = await api('/api/profile/birthday', { method: 'POST', body: JSON.stringify({ birthday: v }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'خطا'); }
      else { if (d.me) state.me = d.me; else state.me.birthday = v; toast('تاریخ تولد ذخیره شد'); }
    } catch(e) { toast('خطا در ارتباط'); }
    bdSave.disabled = false;
  };
  if (bdSave) bdSave.onclick = saveBirthday;
  if (bdPriv) bdPriv.onclick = () => settingsNavigate('privacy', 'birthday');

  // Emoji status
  const stInp = body.querySelector('#pe-status');
  const stSave = body.querySelector('#pe-status-save');
  const stClear = body.querySelector('#pe-status-clear');
  const saveStatus = async () => {
    const v = (stInp.value||'').trim();
    stSave.disabled = true;
    try {
      const r = await api('/api/profile/emoji-status', { method: 'POST', body: JSON.stringify({ emoji: v }) });
      const d = await r.json().catch(()=>({}));
      if (!r.ok) { toast(d.error || 'خطا'); }
      else { if (d.me) state.me = d.me; else state.me.emojiStatus = v; toast('وضعیت ذخیره شد'); }
    } catch(e) { toast('خطا در ارتباط'); }
    stSave.disabled = false;
  };
  if (stSave) stSave.onclick = saveStatus;
  if (stClear) stClear.onclick = async () => {
    stInp.value = '';
    await saveStatus();
  };

  /* One toolbar Save for the whole page: each section keeps its own endpoint,
     so only dirty sections are written, in order. */
  window.__peSave = async () => {
    const btn = document.getElementById('pe-head-save');
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    try {
      let saved = 0;
      if (nameInp && nameInp.value.trim() !== originalName.trim()) { await saveName(); saved++; }
      if (bioInp && bioInp.value.trim().slice(0, bioMax) !== originalBio.trim()) { await saveBio(); saved++; }
      if (unInp && unInp.value.trim().replace(/^@/, '') !== originalUsername) { await saveUsername(); saved++; }
      if (bdInp && bdInp.value.trim() !== originalBirthday.trim()) { await saveBirthday(); saved++; }
      if (stInp && stInp.value.trim() !== originalStatus.trim()) { await saveStatus(); saved++; }
      if (!saved) toast('تغییری برای ذخیره نیست');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  luc(body);
}


/* ═══════════════════════════════════════════════════════════════
   GENERAL, DATA, FOLDERS, APPEARANCE, AI, HELP PAGES
   ═══════════════════════════════════════════════════════════════ */

function renderGeneralPage(body) {
  const S = VXSettings;
  const D = (window.VXDesign && VXDesign.settings) ? VXDesign.settings : { textScale: 100, animations: true, wallpaper: 'none', wallBlur: 0, wallBright: 1, wallMotion: false };
  const lang = S.get('language.code') || 'fa';
  const textScale = D.textScale || 100;

  let h = '';
  h += setSectionTitle('گفتگو');
  h += '<div class="settings-sec">';
  h += setSwitchRow('gen-enter', 'ارسال با Enter', S.get('chat.enterToSend') !== false, 'با Enter پیام ارسال شود', 'corner-down-left');
  h += '</div>';

  h += setSectionTitle('اندازه متن');
  h += '<div class="settings-sec"><div class="settings-row" id="gen-textscale"><span class="set-row-label"><span>' + ic('type') + ' اندازه متن</span></span><div style="display:flex;align-items:center;gap:8px"><button class="btn sm" id="gen-text-dec">−</button><b id="gen-text-val">' + textScale + '%</b><button class="btn sm" id="gen-text-inc">+</button></div></div></div>';

  h += setSectionTitle('پس‌زمینه چت');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'image', title: 'پس‌زمینه چت', value: getWallpaperLabel(D.wallpaper || 'none'), sub: null, id: 'gen-wallpaper' });
  h += '</div>';

  h += setSectionTitle('زبان');
  h += '<div class="settings-sec">';
  h += setSelectRow('gen-lang', 'زبان برنامه', [{ value: 'fa', label: 'فارسی' }, { value: 'en', label: 'English' }], lang, 'languages');
  h += '</div>';

  h += setSectionTitle('تم و ظاهر');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'paintbrush', title: 'اسکین‌ها و تم‌ها', value: getCatSubtitle('skins'), cat: 'skins', id: 'gen-skins-link' });
  h += '</div>';

  h += setSectionTitle('انیمیشن');
  h += '<div class="settings-sec">';
  h += setSwitchRow('gen-anim', 'انیمیشن‌ها', D.animations !== false, 'جلوه‌های حرکتی رابط', 'sparkles');
  h += '</div>';

  body.innerHTML = h;

  const enter = body.querySelector('#gen-enter');
  if (enter) enter.onchange = () => { S.set('chat.enterToSend', enter.checked); S.flush(); toast('ذخیره شد'); };

  const dec = body.querySelector('#gen-text-dec');
  const inc = body.querySelector('#gen-text-inc');
  const tval = body.querySelector('#gen-text-val');
  const applyText = (v) => {
    v = Math.max(80, Math.min(140, v));
    if (tval) tval.textContent = v + '%';
    if (window.VXDesign && typeof VXDesign.set === 'function') { VXDesign.set('textScale', v); }
    try { document.documentElement.style.setProperty('--text-scale', String(v/100)); } catch(e){}
  };
  if (dec) dec.onclick = () => { const v = (window.VXDesign && VXDesign.settings && VXDesign.settings.textScale) || 100; applyText(v - 5); S.set('appearance.textScale', String(Math.max(80,Math.min(140,v-5)))); };
  if (inc) inc.onclick = () => { const v = (window.VXDesign && VXDesign.settings && VXDesign.settings.textScale) || 100; applyText(v + 5); S.set('appearance.textScale', String(Math.max(80,Math.min(140,v+5)))); };

  const wpBtn = body.querySelector('#gen-wallpaper');
  if (wpBtn) wpBtn.onclick = () => settingsNavigate('general', 'wallpaper');

  const langSel = body.querySelector('#gen-lang');
  if (langSel) langSel.onchange = () => { S.set('language.code', langSel.value); S.flush(); toast('ذخیره شد'); };

  const skinsLink = body.querySelector('#gen-skins-link');
  if (skinsLink) skinsLink.onclick = () => settingsNavigate('skins', null);

  const anim = body.querySelector('#gen-anim');
  if (anim) anim.onchange = () => {
    if (window.VXDesign) {
      if (typeof VXDesign.setAnimations === 'function') VXDesign.setAnimations(anim.checked);
      else if (typeof VXDesign.set === 'function') VXDesign.set('animations', anim.checked);
    }
    S.set('appearance.animations', anim.checked); S.flush(); toast('ذخیره شد');
  };

  luc(body);
}

function getWallpaperLabel(v) {
  const map = { none: 'پیش‌فرض', 'grad-ocean': 'اقیانوس', 'grad-sunset': 'غروب', 'grad-aurora': 'شفق', 'grad-forest': 'جنگل', 'pattern-dots': 'نقطه‌ای', 'pattern-grid': 'شبکه‌ای', 'pattern-bubbles': 'حبابی' };
  return map[v] || v || 'پیش‌فرض';
}

function renderWallpaperPage(body) {
  const D = (window.VXDesign && VXDesign.settings) ? VXDesign.settings : {};
  const opts = ['none','grad-ocean','grad-sunset','grad-aurora','grad-forest','pattern-dots','pattern-grid','pattern-bubbles'];
  let h = '<div class="settings-sec"><h3>پس‌زمینه چت</h3>';
  h += '<div class="chip-row" id="wp-chips" role="radiogroup">';
  opts.forEach(o => { h += '<button type="button" class="chip' + ((D.wallpaper||'none')===o?' on':'') + '" data-wp="' + escAttr(o) + '">' + esc(getWallpaperLabel(o)) + '</button>'; });
  h += '</div></div>';
  h += '<div class="settings-sec"><h3>تنظیمات پس‌زمینه</h3>';
  h += '<div class="settings-row"><span>تاری پس‌زمینه</span><input type="range" id="wp-blur" min="0" max="40" step="1" value="' + (D.wallBlur||0) + '"></div>';
  h += '<div class="settings-row"><span>روشنایی پس‌زمینه</span><input type="range" id="wp-bright" min="0.2" max="1.5" step="0.05" value="' + (D.wallBright==null?1:D.wallBright) + '"></div>';
  h += setSwitchRow('wp-motion', 'حرکت پس‌زمینه', D.wallMotion !== false);
  h += '</div>';
  body.innerHTML = h;
  body.querySelectorAll('[data-wp]').forEach(ch => ch.onclick = () => {
    body.querySelectorAll('[data-wp]').forEach(x => x.classList.remove('on'));
    ch.classList.add('on');
    if (window.VXDesign && VXDesign.set) VXDesign.set('wallpaper', ch.dataset.wp);
    VXSettings.set('appearance.wallpaper', ch.dataset.wp);
  });
  const blur = body.querySelector('#wp-blur');
  if (blur) blur.oninput = () => { if (window.VXDesign && VXDesign.set) VXDesign.set('wallBlur', Number(blur.value)); VXSettings.set('appearance.wallBlur', Number(blur.value)); };
  const bright = body.querySelector('#wp-bright');
  if (bright) bright.oninput = () => { if (window.VXDesign && VXDesign.set) VXDesign.set('wallBright', Number(bright.value)); VXSettings.set('appearance.wallBright', Number(bright.value)); };
  const motion = body.querySelector('#wp-motion');
  if (motion) motion.onchange = () => { if (window.VXDesign && VXDesign.set) VXDesign.set('wallMotion', motion.checked); VXSettings.set('appearance.wallMotion', motion.checked); };
  luc(body);
}

function renderDataPage(body) {
  const S = VXSettings;
  let h = '';
  h += setSectionTitle('دانلود خودکار');
  h += '<div class="settings-sec" id="data-autodl">';
  h += setSwitchRow('data-photos', 'دانلود خودکار عکس‌ها', S.get('data.autoDownloadPhotos') !== false, '', 'image');
  h += setSwitchRow('data-videos', 'دانلود خودکار ویدئوها', !!S.get('data.autoDownloadVideos'), '', 'video');
  h += setSwitchRow('data-wifi', 'دانلود خودکار با Wi-Fi', S.get('data.autoDownloadOnWifi') !== false, '', 'wifi');
  h += setSwitchRow('data-mobile', 'دانلود خودکار با اینترنت موبایل', !!S.get('data.autoDownloadOnMobile'), '', 'smartphone');
  h += setSelectRow('data-maxsize', 'حداکثر حجم دانلود خودکار (MB)', [{value:5,label:'5'},{value:10,label:'10'},{value:20,label:'20'},{value:50,label:'50'},{value:100,label:'100'}].map(x=>({value:String(x.value),label:x.label})), String(S.get('data.maxSizeMB') || 20));
  h += setHint('تنظیمات دانلود خودکار ذخیره می‌شوند و در دستگاه‌های دیگر همگام می‌شوند. اعمال کامل تفکیک شبکه/نوع بسته به پیاده‌سازی کلاینت است.');
  h += '</div>';

  h += setSectionTitle('مصرف حافظه و کش');
  h += '<div class="settings-sec" id="data-cache">';
  h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('database') + ' رسانه‌های ذخیره‌شده محلی</span></span><b id="data-usage-val">…</b></div>';
  h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('messages-square') + ' گفتگوهای کش‌شده</span></span><b id="data-rooms-val">…</b></div>';
  h += '<div style="margin-top:8px"><button class="btn" id="data-clear-cache">' + ic('trash-2') + ' پاک‌سازی کش رسانه</button></div>';
  h += '</div>';

  h += setSectionTitle('صرفه‌جویی در باتری و داده');
  h += '<div class="settings-sec" id="data-power">';
  h += setSwitchRow('data-saver', 'صرفه‌جویی در مصرف داده', !!S.get('data.saveData'), '', 'gauge');
  h += setSelectRow('data-power-mode', 'حالت مصرف باتری', [{value:'auto',label:'خودکار'},{value:'full',label:'کامل'},{value:'saver',label:'صرفه‌جویی'}], S.get('appearance.power') || 'auto', 'battery');
  h += setSwitchRow('data-anim', 'انیمیشن‌ها', S.get('appearance.animations') !== false, '', 'sparkles');
  h += '</div>';

  body.innerHTML = h;

  [['data-photos','data.autoDownloadPhotos'],['data-videos','data.autoDownloadVideos'],['data-wifi','data.autoDownloadOnWifi'],['data-mobile','data.autoDownloadOnMobile'],['data-saver','data.saveData'],['data-anim','appearance.animations']].forEach(([id,key]) => {
    const el = body.querySelector('#'+id);
    if (el) el.onchange = () => { S.set(key, el.checked); S.flush(); toast('ذخیره شد'); };
  });
  const maxSz = body.querySelector('#data-maxsize');
  if (maxSz) maxSz.onchange = () => { S.set('data.maxSizeMB', parseInt(maxSz.value,10)||20); S.flush(); toast('ذخیره شد'); };
  const pm = body.querySelector('#data-power-mode');
  if (pm) pm.onchange = () => { S.set('appearance.power', pm.value); if (window.VXDesign && VXDesign.set) VXDesign.set('power', pm.value); S.flush(); toast('ذخیره شد'); };

  // Usage stats (local)
  try {
    if (typeof getMediaCacheUsage === 'function') {
      getMediaCacheUsage().then(u => { const el = body.querySelector('#data-usage-val'); if (el) el.textContent = u || '۰'; }).catch(()=>{});
    } else {
      const el = body.querySelector('#data-usage-val'); if (el) el.textContent = 'نامشخص';
    }
  } catch(e) {}
  try {
    const rooms = state.rooms ? Object.keys(state.rooms).length : 0;
    const el = body.querySelector('#data-rooms-val'); if (el) el.textContent = String(rooms);
  } catch(e) {}

  const clearBtn = body.querySelector('#data-clear-cache');
  if (clearBtn) clearBtn.onclick = async () => {
    if (!await uConfirm('کش رسانه پاک شود؟')) return;
    try {
      if (typeof clearMediaCache === 'function') await clearMediaCache();
      else if ('caches' in window) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
      toast('کش پاک شد');
    } catch(e) { toast('خطا در پاک‌سازی کش'); }
  };

  luc(body);
}

function renderPremiumPage(body) {
  /* صفحهٔ «پرمیوم» فقط عددهای واقعیِ همان حساب را نشان می‌دهد که سرور اعمال
     می‌کند؛ هیچ قابلیتِ وعده‌داده‌شده‌ی بی‌پیاده‌سازی و هیچ دکمهٔ خریدی اینجا نیست. */
  const me = state.me || {};
  const e = me.entitlements || {};
  const full = me.premiumForAll !== false;
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const rows = [
    ['upload', 'حداکثر حجم هر فایل', num(e.uploadMB, 30) + ' مگابایت'],
    ['user-pen', 'طول بیوگرافی', num(e.bioMax, 70) + ' کاراکتر'],
    ['messages-square', 'طول هر پیام', num(e.msgMax, 700) + ' کاراکتر'],
    ['users', 'گروه/کانال قابل ساخت', num(e.ownedGroupsMax, 2) + ' عدد'],
    ['pin', 'چت‌های سنجاق‌شده', full ? num(e.pinnedChatsMax, 10) + ' عدد' : 'بدون سقف (حالت قدیمی)'],
    ['folder', 'پوشه‌های گفتگو', full ? num(e.foldersMax, 10) + ' عدد' : 'بدون سقف (حالت قدیمی)'],
    ['smile', 'واکنش هم‌زمان روی یک پیام', num(e.reactionsPerMsg, 1) + ' عدد'],
    ['sparkles', 'سهمیهٔ روزانهٔ هوش مصنوعی', '×' + num(e.aiDailyBoost, 1)],
  ];
  let h = '';
  h += setSectionTitle(full ? 'سطح کامل — فعال برای همه' : (me.isPremium ? 'سطح کامل (حساب پرمیوم قدیمی)' : 'سطح رایگان (حالت قدیمی اپراتور)'));
  h += '<div class="settings-sec" id="premium-limits">';
  rows.forEach(([icon, label, value]) => {
    h += '<div class="settings-row"><span class="set-row-label"><span>' + ic(icon) + ' ' + label + '</span></span><b>' + value + '</b></div>';
  });
  h += '</div>';
  h += setSectionTitle('راستی‌آزمایی');
  h += '<div class="settings-sec">';
  h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('palette') + ' همهٔ اسکین‌های پولی</span></span><b>' + (e.allSkinsUnlocked ? 'باز' : 'فقط اسکین‌های پایه') + '</b></div>';
  h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('sparkles') + ' وضعیت ایموجی در پروفایل</span></span><b>' + (e.emojiStatus ? 'فعال' : 'فعال (بدون محدودیت)' ) + '</b></div>';
  h += setHint(full
    ? 'این اعداد همان سقف‌هایی هستند که سرور واقعاً اعمال می‌کند. در این نسخه چیزی فروخته نمی‌شود؛ اشتراکی وجود ندارد که بخواهی بخری یا تمدید کنی.'
    : 'اپراتور این نصب «پرمیوم برای همه» را خاموش کرده است؛ اعداد بالا سقف‌های همین حساب در حالت قدیمی‌اند. سقف تازه‌ای برای سنجاق و پوشه در این حالت اعمال نمی‌شود.');
  h += '</div>';
  body.innerHTML = h;
  luc(body);
}

function renderFoldersPage(body) {
  // Reuse existing folder manager UI/logic
  body.innerHTML = '';
  try {
    if (typeof renderFoldersSub === 'function' && renderFoldersSub !== renderFoldersPage) {
      // should not happen in new impl
    }
  } catch(e) {}
  // Inline implementation
  const render = () => {
    const list = (typeof userFolders === 'function') ? userFolders() : [];
    let h = '<div class="settings-sec"><h3>' + ic('folder') + ' پوشه‌های گفتگو</h3>';
    h += '<div class="set-hint">گفتگوها را در پوشه‌ها دسته‌بندی کنید.</div>';
    if (!list.length) h += '<div class="placeholder">هنوز پوشه‌ای ندارید.</div>';
    else {
      h += '<div class="set-rows">';
      list.forEach((f, i) => {
        h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('folder') + ' ' + esc(f.name || f.title || ('پوشه ' + (i+1))) + '</span></span>'
          + '<div style="display:flex;gap:6px"><button class="btn sm" data-edit-folder="' + i + '">ویرایش</button><button class="btn sm" data-del-folder="' + i + '">حذف</button></div></div>';
      });
      h += '</div>';
    }
    h += '<div style="margin-top:10px"><button class="btn primary" id="folder-add">' + ic('plus') + ' پوشه جدید</button></div>';
    h += '</div>';
    body.innerHTML = h;
    const addBtn = body.querySelector('#folder-add');
    if (addBtn) addBtn.onclick = () => { if (typeof openFolderManager === 'function') { openFolderManager(); setTimeout(render, 300); } else toast('مدیریت پوشه در دسترس نیست'); };
    body.querySelectorAll('[data-edit-folder]').forEach(b => b.onclick = () => { if (typeof openFolderManager === 'function') openFolderManager(parseInt(b.dataset.editFolder,10)); });
    body.querySelectorAll('[data-del-folder]').forEach(b => b.onclick = async () => {
      if (!await uConfirm('این پوشه حذف شود؟')) return;
      try {
        const idx = parseInt(b.dataset.delFolder,10);
        const folders = userFolders();
        folders.splice(idx,1);
        if (typeof saveFolders === 'function') saveFolders(folders);
        else { try { localStorage.setItem('vx_folders', JSON.stringify(folders)); } catch(e){} }
        render();
      } catch(e) { toast('خطا'); }
    });
    luc(body);
  };
  render();
}

function renderAppearancePage(body) {
  const S = VXSettings;
  const D = (window.VXDesign && VXDesign.settings) ? VXDesign.settings : {};
  let h = '';
  h += setSectionTitle('اسکین‌ها و تم‌ها');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'paintbrush', title: 'اسکین‌ها و تم‌ها', value: getCatSubtitle('skins'), cat: 'skins' });
  h += '</div>';

  h += setSectionTitle('حالت تم');
  h += '<div class="settings-sec">';
  const modeLocked = skinLocksMode();
  const prefNow = (window.VXDesign && window.VXDesign.pref) || D.pref || 'system';
  let themeRow = setChipRow('themepref', ['system', 'light', 'dark', 'schedule'], prefNow, x => ({ system: 'سیستم', light: 'روشن', dark: 'تیره', schedule: 'زمانبندی' }[x] || x));
  if (modeLocked) themeRow = themeRow.replace(/<button/g, '<button disabled aria-disabled="true" title="این اسکین حالت ثابت دارد"');
  h += '<div class="settings-row"><span>حالت نمایش</span>' + themeRow + '</div>';
  h += setHint(modeLocked
    ? 'این اسکین حالت ثابت دارد و چیپهای حالت غیرفعالاند. برای انتخاب آزاد حالت، اسکین «پیشفرض» را اعمال کنید.'
    : 'انتخاب صریح محلی بر مقدار سرور مقدم است؛ اسکین پولی فقط با مالکیت سرور اعمال میشود.');
  h += '</div>';

  h += setSectionTitle('رنگ و شکل');
  h += '<div class="settings-sec">';
  h += '<div class="settings-row"><span>رنگ تأکید</span><div class="chip-row" id="app-accents">';
  ['blue','purple','cyan','rose','green','amber'].forEach(a => {
    h += '<button type="button" class="chip' + ((D.accent||S.get('appearance.accent')||'blue')===a?' on':'') + '" data-accent="' + a + '">' + esc(a) + '</button>';
  });
  h += '</div></div>';
  h += '<div class="settings-row"><span>گردی حباب</span>' + setChipRow('bradius', ['sharp','round','pill'], D.bubbleRadius || S.get('appearance.bubbleRadius') || 'round', x => ({sharp:'تیز',round:'گرد',pill:'کپسولی'}[x]||x)) + '</div>';
  h += setSwitchRow('app-reduce-glass', 'کاهش شفافیت شیشه‌ای', !!(D.reduceGlass || S.get('appearance.reduceGlass')), 'برای عملکرد بهتر', 'sparkles');
  h += '<div class="settings-row"><span>چگالی لیست</span>' + setChipRow('density', ['comfortable','compact'], D.density || S.get('appearance.density') || 'comfortable', x => ({comfortable:'راحت',compact:'فشرده'}[x]||x)) + '</div>';
  h += '</div>';

  body.innerHTML = h;

  body.querySelectorAll('[data-cat="skins"]').forEach(b => b.onclick = () => settingsNavigate('skins', null));
  body.querySelectorAll('[data-themepref]').forEach(b => b.onclick = () => {
    body.querySelectorAll('[data-themepref]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    const D2 = window.VXDesign;
    if (D2 && typeof D2.setPref === 'function') D2.setPref(b.dataset.themepref);
    try { localStorage.setItem('vx_theme_pref', b.dataset.themepref); } catch (e) {}
    S.set('appearance.theme', (D2 && D2.theme) || b.dataset.themepref); S.flush();
  });
  body.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => {
    body.querySelectorAll('[data-accent]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    if (window.VXDesign && VXDesign.set) VXDesign.set('accent', b.dataset.accent);
    S.set('appearance.accent', b.dataset.accent); S.flush();
  });
  body.querySelectorAll('[data-bradius]').forEach(b => b.onclick = () => {
    body.querySelectorAll('[data-bradius]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    if (window.VXDesign && VXDesign.set) VXDesign.set('bubbleRadius', b.dataset.bradius);
    S.set('appearance.bubbleRadius', b.dataset.bradius); S.flush();
  });
  const rg = body.querySelector('#app-reduce-glass');
  if (rg) rg.onchange = () => { if (window.VXDesign && VXDesign.set) VXDesign.set('reduceGlass', rg.checked); S.set('appearance.reduceGlass', rg.checked); S.flush(); };
  body.querySelectorAll('[data-density]').forEach(b => b.onclick = () => {
    body.querySelectorAll('[data-density]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    if (window.VXDesign && VXDesign.set) VXDesign.set('density', b.dataset.density);
    S.set('appearance.density', b.dataset.density); S.flush();
  });

  luc(body);
}

function renderAiPage(body) {
  const S = VXSettings;
  let h = '<div class="settings-sec"><h3>' + ic('sparkles') + ' URIDOX AI</h3>';
  h += setSwitchRow('ai-enabled', 'فعال‌سازی دستیار هوشمند', S.get('ai.enabled') !== false, 'امکان استفاده از ویژگی‌های هوشمند در گفتگوها');
  h += '</div>';
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'languages', title: 'ترجمه و زبان', value: '', cat: 'general' });
  h += '</div>';
  body.innerHTML = h;
  const en = body.querySelector('#ai-enabled');
  if (en) en.onchange = () => { S.set('ai.enabled', en.checked); S.flush(); toast('ذخیره شد'); };
  body.querySelectorAll('[data-cat="general"]').forEach(b => b.onclick = () => settingsNavigate('general', null));
  luc(body);
}

function renderHelpPage(body) {
  let h = '<div class="settings-sec"><h3>درباره URIDOX Messenger</h3>';
  h += '<div class="settings-row"><span>نسخه</span><b id="help-version">…</b></div>';
  h += '<div class="settings-row"><span>کامیت سرور</span><b id="help-commit" dir="ltr">…</b></div>';
  h += '<div class="settings-row"><span>زمان ساخت</span><b id="help-built">…</b></div>';
  h += '<div class="settings-row"><span>نسخه Service Worker</span><b id="help-sw" dir="ltr">…</b></div>';
  h += '</div>';
  h += '<div class="set-rows">';
  h += '<a class="set-cat set-nav-row" href="/privacy.html" target="_blank" rel="noopener"><span class="set-cat-ic">' + ic('shield') + '</span><span class="set-cat-txt"><b>حریم خصوصی</b><small class="set-row-val">سیاست حریم خصوصی</small></span><i data-lucide="external-link" class="icon set-cat-go"></i></a>';
  h += '<a class="set-cat set-nav-row" href="/terms.html" target="_blank" rel="noopener"><span class="set-cat-ic">' + ic('file-text') + '</span><span class="set-cat-txt"><b>شرایط استفاده</b><small class="set-row-val">قوانین و مقررات</small></span><i data-lucide="external-link" class="icon set-cat-go"></i></a>';
  h += '</div>';
  h += '<div class="settings-sec"><h3>پرسش‌های رایج</h3>';
  h += '<div class="set-faq">';
  h += '<details class="set-faq-item"><summary>چگونه تم را تغییر دهم؟</summary><div>از بخش «اسکین‌ها و تم‌ها» یا «تنظیمات کلی» می‌توانید ظاهر برنامه را تغییر دهید.</div></details>';
  h += '<details class="set-faq-item"><summary>چگونه حریم خصوصی خود را تنظیم کنم؟</summary><div>در بخش «حریم خصوصی و امنیت» می‌توانید مشخص کنید چه کسانی اطلاعات شما را ببینند.</div></details>';
  h += '<details class="set-faq-item"><summary>اعلان‌ها کار نمی‌کنند؟</summary><div>در بخش «اعلان‌ها و صداها» وضعیت اعلان و مجوز مرورگر را بررسی کنید.</div></details>';
  h += '</div></div>';
  body.innerHTML = h;
  try {
    fetch('/api/version').then(r=>r.json()).then(d=>{
      const set=(id,v)=>{ const el=body.querySelector(id); if(el) el.textContent = v || '—'; };
      set('#help-version', d.version); set('#help-commit', d.commit); set('#help-built', d.builtAt ? new Date(d.builtAt).toLocaleString('fa-IR') : '—'); set('#help-sw', d.swVersion);
    }).catch(()=>{ ['#help-version','#help-commit','#help-built','#help-sw'].forEach(id=>{ const el=body.querySelector(id); if(el) el.textContent='—'; }); });
  } catch(e){}
  luc(body);
}


/* ═══════════════════════════════════════════════════════════════
   NOTIFICATION PAGES (Phase 1-c)
   ═══════════════════════════════════════════════════════════════ */

const NOTIF_SOUND_OPTIONS = [
  { value: 'default', label: 'پیش‌فرض' },
  { value: 'note', label: 'نت' },
  { value: 'pop', label: 'پاپ' },
  { value: 'chime', label: 'زنگ' },
  { value: 'bubble', label: 'حباب' },
  { value: 'ping', label: 'پینگ' },
  { value: 'none', label: 'بی‌صدا' },
];

function playNotifPreviewSound(name) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = playNotifPreviewSound._ctx || (playNotifPreviewSound._ctx = new AC());
    if (ctx.state === 'suspended') ctx.resume();
    if (!name || name === 'none') return;
    const patterns = {
      default: [[660,0,0.08],[880,0.1,0.08]],
      note: [[523,0,0.1],[659,0.12,0.12]],
      pop: [[440,0,0.06],[660,0.07,0.06]],
      chime: [[784,0,0.12],[988,0.14,0.14],[1175,0.3,0.16]],
      bubble: [[520,0,0.05],[620,0.06,0.05],[720,0.12,0.06]],
      ping: [[1200,0,0.09]],
    };
    const seq = patterns[name] || patterns.default;
    seq.forEach(([freq, t, dur]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = name === 'chime' ? 'sine' : 'triangle';
      o.frequency.value = freq;
      g.gain.value = 0.05;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + dur);
    });
  } catch(e) {}
}

function renderNotificationsPage(body) {
  const S = VXSettings;
  const n = (path, def) => { const v = S.get(path); return v === undefined ? def : v; };
  let h = '';

  h += setSectionTitle('اعلان بر اساس نوع گفتگو');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'user', title: 'چت‌های خصوصی', value: (n('notifications.private.show', n('notifications.privateMessages', true)) ? 'فعال' : 'غیرفعال'), sub: 'private' });
  h += setNavRow({ icon: 'users', title: 'گروه‌ها', value: (n('notifications.group.show', n('notifications.groupMessages', true)) ? 'فعال' : 'غیرفعال'), sub: 'group' });
  h += setNavRow({ icon: 'megaphone', title: 'کانال‌ها', value: (n('notifications.channel.show', n('notifications.channelMessages', true)) ? 'فعال' : 'غیرفعال'), sub: 'channel' });
  h += '</div>';

  h += setSectionTitle('تنظیمات سراسری');
  h += '<div class="settings-sec">';
  h += setSwitchRow('n-global-enabled', 'اعلان‌ها', n('notifications.enabled', true), 'فعال/غیرفعال کردن همه اعلان‌ها');
  h += setSwitchRow('n-inapp-sound', 'صداهای داخل برنامه', n('notifications.inAppSound', true));
  h += setSelectRow('n-badge-mode', 'نشان تعداد خوانده‌نشده', [{value:'chats',label:'شمارش گفتگوها'},{value:'messages',label:'شمارش پیام‌ها'}], n('notifications.badgeMode', 'chats') || 'chats');
  h += setSwitchRow('n-reactions', 'اعلان واکنش‌ها', n('notifications.reactions', true));
  h += setSwitchRow('n-calls', 'اعلان تماس', n('notifications.calls', true));
  h += '</div>';

  h += '<div class="settings-sec"><h3>اعلان دسکتاپ</h3>';
  const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
  const permLabel = perm === 'granted' ? 'مجاز' : perm === 'denied' ? 'مسدود شده' : perm === 'default' ? 'درخواست نشده' : 'پشتیبانی نمی‌شود';
  h += '<div class="settings-row"><span class="set-row-label"><span>' + ic('monitor') + ' وضعیت مجوز مرورگر</span></span><b id="n-perm-status">' + esc(permLabel) + '</b></div>';
  h += '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm" id="n-req-perm">درخواست مجوز</button></div>';
  h += setSwitchRow('n-desktop', 'نمایش اعلان دسکتاپ', n('notifications.desktop', true));
  h += '</div>';

  h += setSectionTitle('مدیریت');
  h += '<div class="set-rows">';
  h += setNavRow({ icon: 'bell-off', title: 'گفتگوهای بی‌صدا و استثناها', value: '', sub: 'exceptions' });
  h += '</div>';

  body.innerHTML = h;

  body.querySelectorAll('[data-sub]').forEach(btn => btn.onclick = () => settingsNavigate('notifications', btn.dataset.sub));

  const ge = body.querySelector('#n-global-enabled');
  if (ge) ge.onchange = () => { S.set('notifications.enabled', ge.checked); S.flush(); toast('ذخیره شد'); };
  const ins = body.querySelector('#n-inapp-sound');
  if (ins) ins.onchange = () => { S.set('notifications.inAppSound', ins.checked); S.flush(); toast('ذخیره شد'); };
  const bm = body.querySelector('#n-badge-mode');
  if (bm) bm.onchange = () => { S.set('notifications.badgeMode', bm.value); S.flush(); toast('ذخیره شد'); try{ if(typeof syncPillBadge==='function') syncPillBadge(typeof totalUnread==='function'?totalUnread():0); }catch(e){} };
  const rc = body.querySelector('#n-reactions');
  if (rc) rc.onchange = () => { S.set('notifications.reactions', rc.checked); S.flush(); toast('ذخیره شد'); };
  const calls = body.querySelector('#n-calls');
  if (calls) calls.onchange = () => { S.set('notifications.calls', calls.checked); S.flush(); toast('ذخیره شد'); };
  const desk = body.querySelector('#n-desktop');
  if (desk) desk.onchange = () => { S.set('notifications.desktop', desk.checked); S.flush(); toast('ذخیره شد'); };
  const rp = body.querySelector('#n-req-perm');
  if (rp) rp.onclick = async () => {
    if (!('Notification' in window)) { toast('مرورگر از اعلان پشتیبانی نمی‌کند'); return; }
    const p = await Notification.requestPermission();
    const st = body.querySelector('#n-perm-status');
    const label = p === 'granted' ? 'مجاز' : p === 'denied' ? 'مسدود شده' : 'درخواست نشده';
    if (st) st.textContent = label;
    toast(p === 'granted' ? 'مجوز اعطا شد' : 'مجوز اعطا نشد');
  };

  luc(body);
}

function renderNotifTypePage(type, body) {
  const S = VXSettings;
  const titles = { private: 'چت‌های خصوصی', group: 'گروه‌ها', channel: 'کانال‌ها' };
  const icons = { private: 'user', group: 'users', channel: 'megaphone' };
  const legacyKey = { private: 'notifications.privateMessages', group: 'notifications.groupMessages', channel: 'notifications.channelMessages' }[type];
  const base = 'notifications.' + type;
  const show = S.get(base + '.show'); const showVal = (show === undefined ? S.get(legacyKey) : show) !== false;
  const preview = S.get(base + '.preview'); const previewVal = preview !== false;
  const sound = S.get(base + '.sound') || 'default';

  let h = '<div class="settings-sec"><h3>' + ic(icons[type]) + ' ' + esc(titles[type] || type) + '</h3>';
  h += setSwitchRow('nt-show', 'نمایش اعلان', showVal);
  h += setSwitchRow('nt-preview', 'نمایش پیش‌نمایش پیام', previewVal);
  h += '</div>';

  h += '<div class="settings-sec"><h3>صدا</h3>';
  h += '<div class="set-radio-group" role="radiogroup" aria-label="انتخاب صدا">';
  NOTIF_SOUND_OPTIONS.forEach(o => {
    h += '<div class="settings-row set-sound-row"><label style="display:flex;align-items:center;gap:10px;flex:1;cursor:pointer">'
      + '<input type="radio" name="nt-sound" value="' + escAttr(o.value) + '"' + (sound === o.value ? ' checked' : '') + '>'
      + '<span>' + esc(o.label) + '</span></label>'
      + '<button type="button" class="btn sm nt-play" data-sound="' + escAttr(o.value) + '" aria-label="پخش نمونه">' + ic('play') + '</button></div>';
  });
  h += '</div></div>';

  h += setHint('تنظیمات این بخش برای همه ' + (titles[type] || '') + ' اعمال می‌شود مگر در «استثناها» تغییر داده شود.');

  body.innerHTML = h;

  const showEl = body.querySelector('#nt-show');
  if (showEl) showEl.onchange = () => { S.set(base + '.show', showEl.checked); S.set(legacyKey, showEl.checked); S.flush(); toast('ذخیره شد'); };
  const prevEl = body.querySelector('#nt-preview');
  if (prevEl) prevEl.onchange = () => { S.set(base + '.preview', prevEl.checked); S.flush(); toast('ذخیره شد'); };
  body.querySelectorAll('input[name="nt-sound"]').forEach(r => r.onchange = () => { if (r.checked) { S.set(base + '.sound', r.value); S.flush(); } });
  body.querySelectorAll('.nt-play').forEach(b => b.onclick = () => playNotifPreviewSound(b.dataset.sound));
  luc(body);
}

function renderNotifExceptionsPage(body) {
  // Show per-chat muted/exception states and allow editing mute for known chats
  const S = VXSettings;
  const rooms = state.rooms || {};
  const chatState = state.chatState || {};
  const me = (state.me && state.me.username) || '';
  const items = [];

  Object.keys(rooms).forEach(rid => {
    const flags = chatState[rid] || {};
    const mutedUntil = flags.mutedUntil;
    const isMuted = isChatMutedNow(flags);
    const hasCustom = flags.notify && typeof flags.notify === 'object';
    if (isMuted || hasCustom) {
      const r = rooms[rid] || {};
      let title = rid;
      if (rid.startsWith('dm:')) {
        const other = rid.slice(3).split('|').find(p => p !== me) || rid;
        const u = (state.users||[]).find(x=>x.username===other);
        title = (u && (u.displayName||u.username)) || other;
      } else if (rid.startsWith('group:')) {
        const gid = rid.slice(6);
        const g = (state.groups||[]).find(x=>String(x.id)===gid);
        title = (g && (g.name||g.title)) || 'گروه';
      }
      items.push({ rid, title, muted: isMuted, mutedUntil, hasCustom, flags });
    }
  });

  // Also allow picking any chat to mute/configure
  let h = '<div class="settings-sec"><h3>گفتگوهای بی‌صدا و استثناها</h3>';
  h += '<div class="set-rows"><button type="button" class="set-cat set-nav-row" id="ex-pick-chat"><span class="set-cat-ic">' + ic('bell-off') + '</span><span class="set-cat-txt"><b>افزودن گفتگو</b><small class="set-row-val">تنظیم بی‌صدا یا استثنا</small></span></button></div>';
  if (!items.length) {
    h += '<div class="placeholder">گفتگوی بی‌صدا یا با تنظیم اختصاصی ندارید.</div>';
  } else {
    h += '<div class="set-rows" id="mute-list">';
    items.forEach(it => {
      let sub = '';
      if (it.muted) sub = 'بی‌صدا' + (it.mutedUntil && it.mutedUntil !== 'forever' ? ' تا ' + formatMuteUntil(it.mutedUntil) : ' (همیشه)');
      if (it.hasCustom) sub += (sub ? ' · ' : '') + 'تنظیم اختصاصی';
      h += '<button type="button" class="set-cat set-nav-row" data-rid="' + escAttr(it.rid) + '">'
        + '<span class="set-cat-ic">' + ic('message-circle') + '</span>'
        + '<span class="set-cat-txt"><b>' + esc(it.title) + '</b><small class="set-row-val">' + esc(sub) + '</small></span>'
        + '<i data-lucide="chevron-left" class="icon set-cat-go"></i></button>';
    });
    h += '</div>';
  }
  h += '</div>';
  body.innerHTML = h;

  const pick = body.querySelector('#ex-pick-chat');
  if (pick) pick.onclick = () => openChatMutePicker(body);

  body.querySelectorAll('[data-rid]').forEach(btn => {
    btn.onclick = () => openChatMuteSheet(btn.dataset.rid, () => renderNotifExceptionsPage(body));
  });
  luc(body);
}

function isChatMutedNow(flags) {
  if (!flags) return false;
  const mu = flags.mutedUntil;
  if (mu === 'forever') return true;
  if (typeof mu === 'number' && mu > Date.now()) return true;
  // legacy boolean
  if (!mu && flags.muted === true) return true;
  return false;
}

function formatMuteUntil(mu) {
  try {
    if (mu === 'forever') return 'همیشه';
    if (typeof mu === 'number') return new Date(mu).toLocaleString('fa-IR');
  } catch(e) {}
  return '';
}

function openChatMutePicker(parentBody) {
  const me = (state.me && state.me.username) || '';
  const rooms = state.rooms || {};
  const list = Object.keys(rooms).map(rid => {
    let title = rid;
    if (rid.startsWith('dm:')) {
      const other = rid.slice(3).split('|').find(p => p !== me) || rid;
      const u = (state.users||[]).find(x=>x.username===other);
      title = (u && (u.displayName||u.username)) || other;
    } else if (rid.startsWith('group:')) {
      const gid = rid.slice(6);
      const g = (state.groups||[]).find(x=>String(x.id)===gid);
      title = (g && (g.name||g.title)) || 'گروه';
    }
    return { rid, title };
  }).slice(0, 200);

  const body = parentBody;
  let q = '';
  const draw = () => {
    const filtered = q ? list.filter(it => setNorm(it.title).indexOf(setNorm(q)) >= 0) : list;
    let h = '<div class="settings-sec"><h3>انتخاب گفتگو</h3>';
    h += '<div class="set-search" style="margin:8px 0"><i data-lucide="search" class="icon"></i><input id="mp-search" type="search" placeholder="جستجو…" value="' + escAttr(q) + '"></div>';
    if (!filtered.length) h += '<div class="placeholder">گفتگویی یافت نشد.</div>';
    else {
      h += '<div class="set-rows">';
      filtered.forEach(it => {
        h += '<button type="button" class="set-cat set-nav-row" data-rid="' + escAttr(it.rid) + '"><span class="set-cat-ic">' + ic('message-circle') + '</span><span class="set-cat-txt"><b>' + esc(it.title) + '</b></span></button>';
      });
      h += '</div>';
    }
    h += '<div style="margin-top:8px"><button class="btn" id="mp-back">بازگشت</button></div></div>';
    body.innerHTML = h;
    const sinp = body.querySelector('#mp-search');
    if (sinp) sinp.oninput = () => { q = sinp.value; const p = sinp.selectionStart; draw(); const s2 = body.querySelector('#mp-search'); if(s2){s2.focus(); try{s2.setSelectionRange(p,p);}catch(e){}} };
    body.querySelectorAll('[data-rid]').forEach(b => b.onclick = () => openChatMuteSheet(b.dataset.rid, () => renderNotifExceptionsPage(body)));
    const back = body.querySelector('#mp-back');
    if (back) back.onclick = () => renderNotifExceptionsPage(body);
    luc(body);
  };
  draw();
}

function openChatMuteSheet(rid, onDone) {
  const flags = (state.chatState && state.chatState[rid]) || {};
  const muted = isChatMutedNow(flags);
  const body = document.querySelector('.settings-sub') || document.querySelector('.view-body');
  if (!body) return;
  let h = '<div class="settings-sec"><h3>تنظیم اعلان گفتگو</h3>';
  h += '<div class="set-hint">بی‌صدا کردن یا تنظیم اختصاصی اعلان برای این گفتگو.</div>';
  h += '<div class="set-rows">';
  h += '<button type="button" class="set-cat set-nav-row" data-mute="1h"><span class="set-cat-txt"><b>بی‌صدا برای ۱ ساعت</b></span></button>';
  h += '<button type="button" class="set-cat set-nav-row" data-mute="8h"><span class="set-cat-txt"><b>بی‌صدا برای ۸ ساعت</b></span></button>';
  h += '<button type="button" class="set-cat set-nav-row" data-mute="2d"><span class="set-cat-txt"><b>بی‌صدا برای ۲ روز</b></span></button>';
  h += '<button type="button" class="set-cat set-nav-row" data-mute="forever"><span class="set-cat-txt"><b>بی‌صدا برای همیشه</b></span></button>';
  h += '</div>';
  h += '<div class="settings-sec"><h3>تا تاریخ دلخواه</h3><div class="settings-row" style="flex-direction:column;align-items:stretch;gap:8px"><input type="datetime-local" id="mute-until-dt" class="inp"><button class="btn sm" id="mute-until-apply">بی‌صدا تا این زمان</button></div></div>';
  if (muted) h += '<div style="margin-top:8px"><button class="btn" id="mute-off">فعال‌سازی اعلان (لغو بی‌صدا)</button></div>';
  h += '<div style="margin-top:8px"><button class="btn" id="mute-back">بازگشت</button></div></div>';
  body.innerHTML = h;

  const applyMute = async (until) => {
    if (!state.chatState[rid]) state.chatState[rid] = {};
    if (until === null) { state.chatState[rid].muted = false; state.chatState[rid].mutedUntil = null; }
    else { state.chatState[rid].muted = true; state.chatState[rid].mutedUntil = until; }
    try {
      await api('/api/chats/state', { method: 'POST', body: JSON.stringify({ roomId: rid, muted: until !== null, mutedUntil: until }) });
    } catch(e) {}
    toast(until === null ? 'اعلان فعال شد' : 'گفتگو بی‌صدا شد');
    if (onDone) onDone();
  };

  body.querySelectorAll('[data-mute]').forEach(b => b.onclick = () => {
    const v = b.dataset.mute;
    let until = 'forever';
    if (v === '1h') until = Date.now() + 3600000;
    else if (v === '8h') until = Date.now() + 8*3600000;
    else if (v === '2d') until = Date.now() + 2*86400000;
    else until = 'forever';
    applyMute(until);
  });
  const dtBtn = body.querySelector('#mute-until-apply');
  if (dtBtn) dtBtn.onclick = () => {
    const inp = body.querySelector('#mute-until-dt');
    const v = inp && inp.value;
    if (!v) { toast('زمان را انتخاب کنید'); return; }
    const ts = new Date(v).getTime();
    if (!Number.isFinite(ts) || ts <= Date.now()) { toast('زمان باید در آینده باشد'); return; }
    applyMute(ts);
  };
  const off = body.querySelector('#mute-off');
  if (off) off.onclick = () => applyMute(null);
  const back = body.querySelector('#mute-back');
  if (back) back.onclick = () => { if (onDone) onDone(); };
  luc(body);
}


const SKINS = [
  { id: 'default', name: 'پیش‌فرض', price: 0, theme: 'night', accent: 'blue', mood: 'happy', desc: 'تم پیش‌فرض ورتیکس' },
  { id: 'dark-rose', name: 'میدنايت رز', price: 50000, theme: 'dark', accent: 'pink', mood: 'sad', desc: 'تم تاریک با آکسنت صورتی' },
  { id: 'matrix', name: 'متریکس', price: 120000, theme: 'dark', accent: 'green', mood: 'scary', desc: 'سبزهای کلاسیک متریکس' },
  { id: 'synth', name: 'سنتویو', price: 250000, theme: 'night', accent: 'purple', mood: 'happy', desc: 'نئونی رنگارنگ ۸۰‌ها' },
  { id: 'sunset', name: 'سنست', price: 400000, theme: 'night', accent: 'orange', mood: 'happy', desc: 'گرماهای غروب آفتاب' },
  { id: 'forest', name: 'جنگل', price: 600000, theme: 'night', accent: 'green', mood: 'calm', desc: 'سبزهای طبیعی و آرام‌بخش' },
  { id: 'light', name: 'نور', price: 800000, theme: 'day', accent: 'blue', mood: 'calm', desc: 'تم روشن و مینیمال' },
  { id: 'ios', name: 'آی‌او‌اس', price: 0, theme: 'day', accent: 'ios', mood: 'calm', desc: 'ظاهر مینیمال و تمیز آی‌او‌اس با شیشه‌مات' },
  { id: 'premium-black', name: 'ولولت', price: 1000000, theme: 'dark', accent: 'cyan', mood: 'scary', desc: 'فاخرترین تم — طلایی و سیاهی' }
];
/* Skin apply: VXDesign is the authoritative theme writer. Setting vx_theme in
   localStorage alone is ignored by its pref model, so call setTheme() explicitly.
   Free skins apply instantly; paid skins require server-side ownership. */
const PAID_SKIN_IDS = ['dark-rose', 'matrix', 'synth', 'sunset', 'forest', 'light', 'premium-black'];
function skinIsOwned(s) {
  if (state.me && state.me.entitlements && state.me.entitlements.allSkinsUnlocked) return true;
  return (s && s.price > 0 && PAID_SKIN_IDS.includes(s.id)) ? !!(state.me && Array.isArray(state.me.ownedSkins) && state.me.ownedSkins.includes(s.id)) : true;
}
function skinPayMessage(s) { return 'این اسکین برای این حساب فعال نیست.'; }
function activeSkin() { let id = 'default'; try { id = localStorage.getItem('vx_skin') || 'default'; } catch (e) {} return SKINS.find(x => x.id === id) || null; }
function skinLocksMode() { const s = activeSkin(); return !!(s && s.id !== 'default' && (s.theme === 'day' || s.theme === 'night' || s.theme === 'dark')); }
function applySkinSelection(s) {
  if (!s) return false;
  if (!skinIsOwned(s)) { toast(skinPayMessage(s)); return false; }
  try { localStorage.setItem('vx_mood', s.mood || ''); } catch (e) {}
  const D = window.VXDesign;
  if (s.id === 'default') {
    // بازگشت به پیشفرض: حالت (pref) قبلی کاربر احیا میشود.
    let prev = 'system'; try { prev = localStorage.getItem('vx_pref_before_skin') || 'system'; } catch (e) {}
    if (D && typeof D.setPref === 'function') D.setPref(prev);
    try { localStorage.removeItem('vx_pref_before_skin'); } catch (e) {}
    if (D && typeof D.setAccent === 'function') D.setAccent('blue', '');
  } else {
    // اسکین ذاتاً حالت خود را تعیین میکند؛ pref قبلی را یکبار ذخیره میکنیم.
    try {
      if (!localStorage.getItem('vx_pref_before_skin')) {
        const p = (D && D.pref) || localStorage.getItem('vx_theme_pref') || 'system';
        localStorage.setItem('vx_pref_before_skin', p);
      }
    } catch (e) {}
    if (D && typeof D.setTheme === 'function') D.setTheme(s.theme, { source: 'user', reveal: true });
    if (D && typeof D.setAccent === 'function') D.setAccent(s.accent, localStorage.getItem('vx_accent_custom') || '');
  }
  try { localStorage.setItem('vx_skin', s.id); } catch (e) {}
  applyAppearance();
  persistActiveSkin();
  if (state.me) state.me.activeSkin = s.id;
  return true;
}
const EFFECT_PALETTES = {
  red: '#ff3b5c', pink: '#ff5bd1', purple: '#a855f7', blue: '#3b82f6',
  cyan: '#22d3ee', green: '#22c55e', lime: '#a3e635', orange: '#fb923c',
  gold: '#f5c518', white: '#e8ecff', ice: '#8fd9ff', violet: '#7c3aed',
};
const EFFECT_FAMILIES = [
  { id: 'scary',  name: 'ترسناک',   desc: 'حاله و بال‌های تاریک با اخگرهای بالارونده', colors: ['red', 'purple', 'orange'] },
  { id: 'happy',  name: 'شاد',      desc: 'بال‌های پرجنب‌وجوش و ذرات رنگی جست‌وخیز', colors: ['pink', 'cyan', 'lime', 'gold'] },
  { id: 'sad',    name: 'غم‌انگیز', desc: 'حاله آبی ملایم با باران آرام', colors: ['blue', 'cyan', 'ice'] },
  { id: 'calm',   name: 'آرام',     desc: 'حاله نرم و ذرات شناور', colors: ['green', 'blue', 'white'] },
  { id: 'neon',   name: 'نئون',     desc: 'درخشش نئونی دیجیتال', colors: ['cyan', 'pink', 'green', 'purple'] },
  { id: 'fire',   name: 'آتش',      desc: 'شعله‌های گداخته و اخگر', colors: ['orange', 'red', 'gold'] },
  { id: 'ice',    name: 'یخ',       desc: 'بلورهای سرد و درخشش یخی', colors: ['ice', 'cyan', 'blue'] },
  { id: 'gold',   name: 'طلایی',    desc: 'جلال طلایی و حلقه براق', colors: ['gold', 'orange', 'white'] },
  { id: 'galaxy', name: 'کهکشان',   desc: 'ستاره‌های کیهانی و مه رنگی', colors: ['purple', 'blue', 'pink'] },
  { id: 'love',   name: 'عشق',      desc: 'قلب‌های صورتی و حاله گرم', colors: ['pink', 'red', 'gold'] },
  { id: 'nature', name: 'طبیعت',    desc: 'برگ‌های سبز و نسیم', colors: ['green', 'lime', 'cyan'] },
  { id: 'cyber',  name: 'سایبر',    desc: 'مدارهای دیجیتال و نور', colors: ['cyan', 'green', 'violet'] },
  { id: 'mystic', name: 'مرموز',    desc: 'جادوی بنفش و ذرات درخشان', colors: ['purple', 'pink', 'blue'] },
  { id: 'royal',  name: 'سلطنتی',   desc: 'بنفش شاهانه و زر', colors: ['purple', 'gold', 'red'] },
  { id: 'sunset', name: 'غروب',     desc: 'گرمای غروب و پرتوهای نارنجی', colors: ['orange', 'red', 'gold', 'pink'] },
  { id: 'aurora', name: 'شفق',      desc: 'شفق قطبی سبز و بنفش', colors: ['green', 'cyan', 'violet'] },
  { id: 'orbit',  name: 'مداری',    desc: 'ذرات در حال چرخش دور آواتار', colors: ['cyan', 'purple', 'gold', 'pink'] },
  { id: 'rings',  name: 'حلقه‌ها',  desc: 'امواج حلقوی از مرکز', colors: ['blue', 'cyan', 'pink', 'green'] },
  { id: 'flame',  name: 'شعله',     desc: 'شعله‌های رنگین از پایین', colors: ['orange', 'red', 'gold', 'pink'] },
  { id: 'sparkle',name: 'درخشش',    desc: 'ستاره‌های چشمک‌زن', colors: ['gold', 'cyan', 'pink', 'white'] },
  { id: 'pulse',  name: 'نبض',      desc: 'موج‌های نورانی از مرکز', colors: ['cyan', 'pink', 'green', 'purple'] },
  // Canvas-based premium effects
  { id: 'canvas-inferno',   name: 'اینفرنو',      desc: 'آتش واقعی + دود + جرقه + درخشش', colors: ['orange', 'red', 'gold'], canvas: true },
  { id: 'canvas-lightning', name: 'برق',           desc: 'الکتریسیته واقعی + فلاش نوری', colors: ['cyan', 'blue', 'white'], canvas: true },
  { id: 'canvas-frost',     name: 'یخ‌زدگی',       desc: 'بلورهای یخ + بخار سرد', colors: ['ice', 'cyan', 'blue'], canvas: true },
  { id: 'canvas-ghost',     name: 'روح',           desc: 'سایه نیمه‌شفاف از پشت آواتار', colors: ['purple', 'cyan', 'white'], canvas: true },
  { id: 'canvas-butterfly', name: 'پروانه',        desc: 'پروانه‌های رنگین دور آواتار', colors: ['pink', 'purple', 'cyan'], canvas: true },
  { id: 'canvas-petals',    name: 'گلبرگ',         desc: 'گلبرگ‌های شناور در باد', colors: ['pink', 'red', 'white'], canvas: true },
  { id: 'canvas-spider',    name: 'عنکبوت',        desc: 'عنکبوت روی قاب پروفایل', colors: ['red', 'purple', 'orange'], canvas: true },
  { id: 'canvas-void',      name: 'خلأ',           desc: 'ذرات فضایی + گرداب انرژی', colors: ['purple', 'blue', 'pink'], canvas: true },
  { id: 'canvas-smoke',     name: 'دود',           desc: 'دود حجیم از پایین', colors: ['gray', 'blue', 'cyan'], canvas: true },
  { id: 'canvas-hellstorm', name: 'جهنم',          desc: 'آتش + برق + دود با هم', colors: ['red', 'orange', 'gold'], canvas: true },
  { id: 'canvas-shadow-beast', name: 'سایه هیولا', desc: 'موجود تاریک از اعماق', colors: ['red', 'purple', 'black'], canvas: true },
];
const EFFECTS = {};
EFFECT_FAMILIES.forEach((f) => {
  f.colors.forEach((ck) => {
    const id = f.canvas ? (f.id + '-' + ck) : (f.id + '-' + ck);
    EFFECTS[id] = {
      id, family: f.canvas ? f.id : f.id, name: f.name, desc: f.desc,
      accent: ck, color: EFFECT_PALETTES[ck], canvas: !!f.canvas,
      colors: f.colors.map((c) => ({ key: c, hex: EFFECT_PALETTES[c] })),
    };
  });
});
function hexToRgb(h) { h = (h || '#3b82f6').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, p) { const [r, g, b] = hexToRgb(hex); const f = (c) => Math.max(0, Math.min(255, Math.round(c + (p / 100) * 255))); return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join(''); }
function glow(hex, a) { const [r, g, b] = hexToRgb(hex); return 'rgba(' + r + ',' + g + ',' + b + ',' + (a == null ? .35 : a) + ')'; }
function renderSkinsSub(body) {
  // مالکیت اسکینهای پولی را سرور تعیین میکند (state.me.ownedSkins)، نه localStorage.
  // اسکینهای رایگان همیشه مجازاند.
  const owned = (state.me && Array.isArray(state.me.ownedSkins)) ? state.me.ownedSkins.slice() : [];
  try { localStorage.setItem('vx_owned_skins', JSON.stringify(owned)); } catch (e) {}
  const ACCENT_HEX = {
    blue: '#3390EC', cyan: '#22D3EE', green: '#10B981', pink: '#EC4899', purple: '#8B5CF6',
    orange: '#F97316', red: '#EF4444', ios: '#0A84FF', teal: '#14B8A6', amber: '#F59E0B',
    rose: '#F43F5E', violet: '#8B5CF6', sky: '#0EA5E9', lime: '#84CC16', indigo: '#6366F1'
  };
  function skinPreviewHTML(s) {
    const accent = ACCENT_HEX[s.accent] || (s.accent === 'custom' ? '#3390EC' : '#3390EC');
    const isDay = s.theme === 'day';
    const isDark = s.theme === 'dark';
    const bg = isDay ? '#F4F5F7' : (isDark ? '#0A0A0A' : '#17212B');
    const head = isDay ? '#FFFFFF' : (isDark ? '#111111' : '#1F2C3A');
    const inBubble = isDay ? '#FFFFFF' : (isDark ? '#1A1A1A' : '#223040');
    const outBubble = accent;
    const compose = isDay ? '#FFFFFF' : (isDark ? '#141414' : '#1E2A36');
    const border = isDay ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)';
    const textMuted = isDay ? 'rgba(15,23,42,0.25)' : 'rgba(255,255,255,0.22)';
    return '<div class="skin-preview" style="background:' + bg + ';border-color:' + border + '">'
      + '<div class="skin-mini-preview" aria-hidden="true">'
      +   '<div class="smp-head" style="background:' + head + ';border-bottom-color:' + border + '">'
      +     '<span class="smp-dot" style="background:' + accent + '"></span>'
      +     '<span class="smp-line" style="background:' + textMuted + ';width:38%"></span>'
      +   '</div>'
      +   '<div class="smp-body">'
      +     '<span class="smp-bubble in" style="background:' + inBubble + ';border:1px solid ' + border + '"></span>'
      +     '<span class="smp-bubble out" style="background:linear-gradient(135deg,' + accent + ',' + outBubble + ');border:1px solid rgba(255,255,255,0.12)"></span>'
      +   '</div>'
      +   '<div class="smp-compose" style="background:' + compose + ';border-color:' + border + '"></div>'
      + '</div></div>';
  }
  let t = '<div class="settings-sec"><h3>' + ic('paintbrush') + ' فروشگاه اسکین</h3><div class="skins-grid">';
  SKINS.forEach((s) => {
    const isOwned = skinIsOwned(s);
    const isActive = isOwned && localStorage.getItem('vx_theme') === s.theme && localStorage.getItem('vx_accent') === s.accent;
    const actLabel = isActive ? 'فعال' : (isOwned ? 'اعمال' : 'قفل');
    t += '<div class="skin-card' + (isActive ? ' active' : '') + (isOwned ? ' owned' : '') + '" data-id="' + s.id + '">';
    t += '  <div class="skin-preview-frame">' + skinPreviewHTML(s) + '</div>';
    t += '  <div class="skin-info"><b>' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></div>';
    t += '  <div class="skin-footer">';
    if (isOwned) t += '<span class="skin-price free">رایگان</span>';
    else t += '<span class="skin-price">قفل</span>';
    t += '    <button type="button" class="btn sm ' + (isActive ? 'ghost' : 'primary') + ' skin-act" data-id="' + s.id + '"' + (isActive ? ' disabled' : '') + '>' + actLabel + '</button>';
    t += '  </div>';
    t += '</div>';
  });
  t += '</div></div>';
  body.innerHTML = t;
  body.querySelectorAll('.skin-card').forEach((card) => {
    card.onclick = () => { const s = SKINS.find((x) => x.id === card.dataset.id); if (s) openSkinPreview(s); };
  });
  body.querySelectorAll('.skin-act').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const s = SKINS.find((x) => x.id === btn.dataset.id);
      if (!s) return;
      if (!skinIsOwned(s)) { toast(skinPayMessage(s)); return; }
      if (applySkinSelection(s)) toast('اسکین اعمال شد');
      const cur = document.querySelector('.settings-sub');
      if (cur && cur.parentElement) renderSettingsSub('skins', cur.parentElement);
      else renderSkinsSub(body);
    };
  });
}
function openSkinPreview(s) {
  if (document.getElementById('skin-preview-modal')) return;
  const prevTheme = localStorage.getItem('vx_theme');
  const prevAccent = localStorage.getItem('vx_accent');
  const prevSkin = localStorage.getItem('vx_skin');
  const D = window.VXDesign;
  if (D && typeof D.setTheme === 'function') D.setTheme(s.theme, { source: 'user', reveal: true });
  if (D && typeof D.setAccent === 'function') D.setAccent(s.accent, localStorage.getItem('vx_accent_custom') || '');
  applyAppearance();
  const moodLabel = { scary: 'ترسناک', happy: 'شاد', sad: 'غم‌انگیز', calm: 'آرام' }[s.mood] || s.mood;
  const m = document.createElement('div'); m.id = 'skin-preview-modal'; m.className = 'skin-preview-modal';
  m.innerHTML =
    '<div class="spm-backdrop"></div>' +
    '<div class="spm-card">' +
      '<div class="spm-head"><b>' + esc(s.name) + '</b>' + (skinIsOwned(s) ? '<span class="skin-price free">رایگان</span>' : '<span class="skin-price">قفل</span>') + '</div>' +
      '<div class="spm-desc">' + esc(s.desc) + '</div>' +
      '<div class="spm-opts">' +
        '<div class="spm-opt"><span class="spm-dot" style="background:var(--accent)"></span>رنگ آکسنت: ' + s.accent + '</div>' +
        '<div class="spm-opt">حاله: ' + moodLabel + '</div>' +
        '<div class="spm-opt">بنر و حلقه و بال متحرک فعال</div>' +
      '</div>' +
      '<div class="spm-hint">پیش‌نمایش زندهٔ تم در پس‌زمینه نمایش داده شد — همهٔ گزینه‌ها قابل مشاهده است.</div>' +
      '<div class="spm-actions">' +
        '<button class="btn sm ghost" id="spm-cancel">بازگشت</button>' +
        '<button class="btn sm primary" id="spm-apply">' + (!skinIsOwned(s) ? 'قفل' : (localStorage.getItem('vx_theme') === s.theme && localStorage.getItem('vx_accent') === s.accent ? 'فعال' : 'اعمال')) + '</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(m);
  const close = (apply) => {
    if (!apply) {
      if (D && typeof D.setTheme === 'function' && prevTheme) D.setTheme(prevTheme);
      if (D && typeof D.setAccent === 'function' && prevAccent) D.setAccent(prevAccent, localStorage.getItem('vx_accent_custom') || '');
      try { if (prevSkin) localStorage.setItem('vx_skin', prevSkin); else localStorage.removeItem('vx_skin'); } catch (e) {}
      applyAppearance();
    } else {
      if (!skinIsOwned(s)) { toast(skinPayMessage(s)); close(false); return; }
      if (applySkinSelection(s)) toast(s.name + ' اعمال شد');
    }
    m.remove();
    if (state.me) { const pv = document.querySelector('.view-body.settings-sub'); if (pv) renderSettingsSub('skins', pv.parentElement); }
  };
  m.querySelector('.spm-backdrop').onclick = () => close(false);
  m.querySelector('#spm-cancel').onclick = () => close(false);
  m.querySelector('#spm-apply').onclick = () => close(true);
}
function renderEffectsSub(body) {
  const cur = state.me.profileEffect || 'off';
  // Parse current effect — handle canvas- prefix
  let curFam = '', curCol = '';
  if (cur !== 'off') {
    if (cur.startsWith('canvas-')) {
      curFam = cur; // canvas effects use full ID as family
    } else {
      curFam = cur.split('-')[0];
      curCol = cur.split('-')[1] || '';
    }
  }
  let t = '<div class="settings-sec"><h3>' + ic('sparkles') + ' حاله و بال پروفایل</h3>';
  t += '<div class="eff-note">روی هر افکت بزن تا پالت رنگ‌هایش باز شود؛ رنگ دلخواهت رو انتخاب کن.</div>';
  t += '<div class="eff-grid">';
  t += '<div class="eff-card off' + (cur === 'off' ? ' active' : '') + '" data-off="1"><div class="eff-preview off"></div><div class="skin-info"><b>خاموش</b><span>بدون افکت</span></div></div>';
  EFFECT_FAMILIES.forEach((f) => {
    const isCanvas = f.canvas;
    const open = isCanvas ? (cur === f.id + '-' + (curCol || f.colors[0])) : (curFam === f.id);
    const c0 = EFFECT_PALETTES[f.colors[0]];
    const c1 = EFFECT_PALETTES[f.colors[1] || f.colors[0]];
    const canvasBadge = isCanvas ? ' <span class="badge" style="background:var(--info-muted);color:var(--info);font-size:9px">CANVAS</span>' : '';
    t += '<div class="eff-card fam' + (open ? ' active' : '') + '" data-fam="' + f.id + '"' + (isCanvas ? ' data-canvas="1"' : '') + '">';
    t += '<div class="eff-preview" style="background:linear-gradient(135deg,' + c0 + ',' + c1 + ')"></div>';
    t += '<div class="skin-info"><b>' + esc(f.name) + canvasBadge + '</b><span>' + esc(f.desc) + '</span></div>';
    t += '<div class="eff-colors' + (open ? ' open' : '') + '">';
    f.colors.forEach((ck) => {
      const effId = isCanvas ? (f.id + '-' + ck) : (f.id + '-' + ck);
      const on = isCanvas ? (cur === effId) : (open && curCol === ck);
      t += '<button class="eff-swatch' + (on ? ' on' : '') + '" data-eff="' + effId + '" data-color="' + EFFECT_PALETTES[ck] + '" style="background:' + EFFECT_PALETTES[ck] + '" title="' + ck + '"></button>';
    });
    t += '</div></div>';
  });
  t += '</div></div>';
  body.innerHTML = t;
  body.querySelector('[data-off]').onclick = () => applyEffect('off', null);
  body.querySelectorAll('.eff-card.fam').forEach((c) => {
    c.addEventListener('click', (e) => {
      if (e.target.classList.contains('eff-swatch')) return;
      const wasOpen = c.classList.contains('active');
      body.querySelectorAll('.eff-card.fam').forEach((x) => { x.classList.remove('active'); x.querySelector('.eff-colors').classList.remove('open'); });
      if (!wasOpen) { c.classList.add('active'); c.querySelector('.eff-colors').classList.add('open'); }
    });
  });
  body.querySelectorAll('.eff-swatch').forEach((s) => {
    s.onclick = (e) => { e.stopPropagation(); applyEffect(s.dataset.eff, s.dataset.color); };
  });
}
function applyEffect(eff, color) {
  state.me.profileEffect = eff;
  if (color) state.me.profileEffectColor = color;
  localStorage.setItem('vx_profile_effect', eff);
  if (color) localStorage.setItem('vx_profile_effect_color', color);
  api('/api/profile-effect', { method: 'POST', body: JSON.stringify({ effect: eff, color: color || null }) })
    .then((r) => r.json()).then((d) => { if (d.me) state.me = d.me; }).catch(() => {});
  toast(eff === 'off' ? 'افکت خاموش شد' : (EFFECTS[eff] ? EFFECTS[eff].name : 'افکت') + ' اعمال شد');
  const effWrap = document.querySelector('.view-body.settings-sub');
  if (effWrap && effWrap.parentElement) { renderSettingsSub('effects', effWrap.parentElement); }
}

/* INIT */
function closeAllOverlays() {
  if (window.VXMenu && VXMenu.isOpen && VXMenu.isOpen()) { VXMenu.close('overlay'); return true; }
  if ($('emoji-pop') && !$('emoji-pop').classList.contains('hidden')) { $('emoji-pop').classList.add('hidden'); return true; }
  return false;
}
window.addEventListener('keydown', (e) => {
  if (_selectMode) {
    if (e.key === 'Escape') { exitSelectMode(); e.preventDefault(); e.stopPropagation(); return; }
  }
  if (e.key === 'Escape') { if (closeAllOverlays()) { e.preventDefault(); e.stopPropagation(); } }
}, true);
document.addEventListener('contextmenu', (e) => {
  const chatItem = e.target.closest('.chat-item');
  const msgWrap = e.target.closest('.msg');
  if (chatItem) { e.preventDefault(); }
  else if (msgWrap) {
    e.preventDefault();
    if (_selectMode) { e.stopPropagation(); return; }
    var msgId = msgWrap.dataset.id;
    var m = (state.rooms[state.room] || {}).messages.find(x => x.id === msgId);
    if (m) openMsgCtx(m, msgWrap.querySelector('.bubble') || msgWrap, { x: e.clientX, y: e.clientY });
  }
  /* Any other target: VXMenu already closed itself on the preceding
     pointerdown, so nothing else has to happen here. */
});
/* Outside-click closing lives in VXMenu (pointerdown, anchor-aware): a click
   listener here would close the menu opened by that very click. */

/* ═══════════ BACK BUTTON / in-app navigation (Android & mobile browsers) ═══════════ */
const isCapacitor = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
let _pinScreen = false;
function _pinScreenOpen() { return !!$('pin-screen') && !$('pin-screen').classList.contains('hidden'); }
/* ---------- نشانی صفحه (URL) ----------
   هر چت یک نشانی واقعی و قابل رفرش/اشتراک دارد:
     /app?room=dm%3Aali%7Csara&uid=100005
   «uid» شناسهٔ عددی طرف مقابل است تا در نوار آدرس مرورگر هم قابل بررسی باشد،
   و «room» باعث می‌شود دکمهٔ برگشت مرورگر دقیقاً به چت قبلی برگردد. */
function urlRoom() {
  try { return new URLSearchParams(location.search).get('room') || null; } catch (e) { return null; }
}
function syncUrl(rid, opts) {
  opts = opts || {};
  if (state._restoringNav) return;
  try {
    const sp = new URLSearchParams();
    if (rid) sp.set('room', rid);
    const uid = rid ? (typeof roomUid === 'function' ? roomUid(rid) : 0) : 0;
    if (uid) sp.set('uid', String(uid));
    if (opts.view) sp.set('view', opts.view);
    if (opts.view === 'settings') {
      const cat = opts.cat || state.settingsCat || 'main';
      const sub = opts.sub || state.settingsSub || null;
      if (cat && cat !== 'main') sp.set('cat', cat);
      if (sub) sp.set('sub', sub);
    }
    const q = sp.toString();
    const url = location.pathname + (q ? '?' + q : '');
    const st = { vx: 1, nav: opts.view || 'chats', room: rid || null, view: opts.view || null, cat: opts.cat || state.settingsCat || null, sub: opts.sub || state.settingsSub || null };
    if (opts.replace) history.replaceState(st, '', url);
    else history.pushState(st, '', url);
  } catch (e) {}
}
function invalidateRoom(rid) {
  const r = state.rooms[rid];
  if (r) r.lastSync = 0;
}
/* بازگرداندن وضعیت از روی URL بعد از دکمهٔ برگشت/فوروارد مرورگر.
   برمی‌گردد به چت قبلی و همان چت از سرور دوباره بارگذاری می‌شود. */
function restoreFromUrl(rid) {
  const cur = state.room || null;
  const _view = (function () { try { return new URLSearchParams(location.search).get('view'); } catch (e) { return null; } })();
  /* A `?view=…` address belongs to the view router, not to the room: without
     this guard, leaving Settings/Contacts (which keep the background DM in
     state.room) ran the "no room in URL ⇒ chat list" branch below and threw the
     user out of the page they were reading. */
  if (_view && !rid) return false;
  state._restoringNav = true;
  try {
    /* لایهٔ اطلاعات چت با جابه‌جایی بین صفحه‌ها نباید باز بماند */
    const ri = document.querySelector('.ri-backdrop'); if (ri) ri.remove();
    if (rid) {
      /* هر بار که از تاریخچه به چتی می‌رسیم، کش آن چت نامعتبر می‌شود تا
         سرور تاریخچهٔ کامل را دوباره بفرستد (رفتار «برگشت + بروزرسانی») */
      invalidateRoom(rid);
      openRoom(rid, { fromHistory: true });
      return true;
    }
    if (!cur) return false;
    /* بدون room در URL ⇒ برگشت به لیست چت (/app) */
    state.room = null; state.nav = 'chats';
    if (viewHost && !viewHost.classList.contains('hidden')) { viewHost.innerHTML = ''; viewHost.dataset.view = ''; }
    setMode('chats');
    $('conversation').classList.remove('chat-open');
    $('chat-list-column').classList.add('m-open');
    showScrim(false); closeDrawers();
    buildChatList();
    document.querySelectorAll('.nav-item').forEach((e) => e.classList.toggle('active', e.dataset.nav === 'chats'));
    return true;
  } finally { state._restoringNav = false; }
}
/* یک entry در history برای نگه داشتن برنامه و رهگیری دکمه برگشت.
   در مرورگر، خودِ URL entry می‌سازد؛ در Capacitor در حافظه نگه می‌داریم. */
const _vxStack = [];
function vxPush(snap) {
  if (state._restoringNav) return;
  const s = snap || navSnapshot();
  if (isCapacitor) { _vxStack.push(s); return; }
  try {
    if (s.overlay) history.pushState({ vx: 1, overlay: 1, room: s.room || null, nav: s.nav || 'chats' }, '', location.href);
    else syncUrl(s.room || null, { view: s.view || null });
  } catch (e) {}
}
/* ---------- لایه‌های تمام‌صفحه (نمایش‌گر تصویر/ویدیو و ادیتورها) ----------
   هر لایه یک entry در history می‌گیرد تا دکمهٔ برگشت (مرورگر یا اندروید)
   اول همان لایه را ببندد و بعد به چت/صفحهٔ قبلی برگردد. */
function vxOverlayOpen() {
  if (state._restoringNav) return;
  if (isCapacitor) { _vxStack.push({ vx: 1, overlay: 1, room: state.room || null, nav: state.nav || 'chats' }); return; }
  try { history.pushState({ vx: 1, overlay: 1, room: state.room || null, nav: state.nav || 'chats' }, '', location.href); } catch (e) {}
}
function vxOverlayClose() {
  /* entry لایه را با وضعیت واقعی صفحه جایگزین می‌کنیم تا یک Back اضافه لازم نشود */
  try {
    if (isCapacitor) { if (_vxStack.length) _vxStack.pop(); return; }
    const vw = (viewHost && !viewHost.classList.contains('hidden')) ? viewHost.dataset.view : null;
    history.replaceState({ vx: 1, nav: state.nav || 'chats', room: state.room || null, view: vw || null }, '', location.href);
  } catch (e) {}
}
/* لایهٔ روییِ تمام‌صفحه که باید با دکمهٔ برگشت بسته شود */
function vxFullOverlay() {
  for (const k of VX_FULL_OVERLAYS) {
    const el = document.querySelector(k.sel);
    if (!el) continue;
    /* عنصر پنهان (hidden) باز نیست ⇒ نباید برگشت را مصرف کند */
    if (el.classList && el.classList.contains('hidden')) continue;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
    return el;
  }
  return null;
}
function vxCloseFullOverlay() {
  const ov = vxFullOverlay();
  if (!ov) return false;
  const kind = VX_FULL_OVERLAYS.find((k) => ov.matches(k.sel));
  /* اگر تابع بستنِ خودمان را دارد صدایش می‌زنیم (history هم درست می‌شود) */
  if (kind && kind.close && typeof ov[kind.close] === 'function') { try { ov[kind.close](); } catch (e) { ov.remove(); } }
  else if (typeof ov._vxClose === 'function') { try { ov._vxClose(); } catch (e) { ov.remove(); } }
  else ov.remove();
  /* بستن لایه یعنی کاربر دوباره دارد پیام‌ها را می‌بیند ⇒ سین ثبت شود */
  setTimeout(function () { if (typeof markRead === 'function') markRead(state.room); }, 250);
  return true;
}
/* کلاس‌های پوشش‌های تمام‌صفحه که دکمهٔ برگشت باید ببندد (نام کلاس + نام تابع بستن)
   فقط لایه‌هایی که واقعاً در DOM ساخته می‌شوند؛ عناصر دائمیِ hidden
   (مثل #attach-pop) نباید اینجا باشند وگرنه هر بارِ برگشت را می‌بلعند. */
const VX_FULL_OVERLAYS = [
  { sel: '.vxmp', close: 'close' },              /* انتخاب موقعیت روی نقشه */
  { sel: '.vxmap-sheet-wrap', close: 'close' },  /* باز کردن موقعیت در اپ نقشه */
  { sel: '.viewer', close: '_vxClose' },        /* نمایش‌گر تصویر/ویدیو */
  { sel: '.modal-ov', close: '_vxClose' },      /* ادیتور عکس و … */
  { sel: '.ve-pop', close: '_vxClose' },         /* ادیتور ویدیو و مبدل GIF */
  { sel: '.modal-overlay', close: '_vxClose' },  /* مودال‌های عمومی */
];
/* وضعیت فعلی صفحه برای ذخیره در history: کدام nav، کدام room و کدام صفحه */
function navSnapshot() {
  const v = viewHost && !viewHost.classList.contains('hidden') ? viewHost.dataset.view : null;
  return { vx: 1, nav: state.nav || 'chats', room: state.room || null, view: v || null };
}
/* بازگرداندن صفحه‌ای که کاربر قبل از این یکی باز کرده بود (چت قبلی، لیست چت یا /app) */
const _NAV_IDS = ['ai', 'cloud', 'tasks', 'calendar', 'contacts', 'settings', 'admin', 'profile'];
function restoreNav(s) {
  if (!s || s.vx !== 1) return false;
  /* لایه‌های رویی (اطلاعات چت، پروفایل، منوها) سطحبندی بستن خودشان را دارند */
  if (s.overlay) return false;
  const nav = s.nav || 'chats';
  const isChat = nav === 'chats';
  const isKnownView = !isChat && _NAV_IDS.indexOf(s.view || nav) !== -1;
  if (!isChat && !isKnownView) return false; /* entry ناشناخته → به vxBack بسپار */
  const cur = navSnapshot();
  if (cur.nav === nav && (cur.room || null) === (s.room || null) && (cur.view || null) === (s.view || null)) return true;
  state._restoringNav = true;
  try {
    if (isChat && s.room) { openRoom(s.room, { fromHistory: true }); return true; }
    if (isKnownView) {
      if (viewHost && !viewHost.classList.contains('hidden')) { viewHost.innerHTML = ''; viewHost.dataset.view = ''; }
      switchNav(nav);
      return true;
    }
    /* برگشت به لیست چت / صفحهٔ اصلی */
    if (viewHost && !viewHost.classList.contains('hidden')) { viewHost.innerHTML = ''; viewHost.dataset.view = ''; setMode('chats'); }
    state.room = null;
    state.nav = 'chats';
    $('conversation').classList.remove('chat-open');
    $('chat-list-column').classList.add('m-open');
    showScrim(false);
    buildChatList();
    document.querySelectorAll('.nav-item').forEach((e) => e.classList.toggle('active', e.dataset.nav === 'chats'));
    return true;
  } finally { state._restoringNav = false; }
}
/* فقط لایه‌های رویی (منوی کناری، اطلاعات چت، پروفایل/صفحه‌های داخلی) را می‌بندد.
   به چت دست نمی‌زند؛ بازگرداندن چت با restoreFromUrl انجام می‌شود. */
function closeTopOverlay() {
  /* پنل تنظیمات گروه/کانال (Telegram-style) */
  if (window.VXGroupSettings && window.VXGroupSettings.isOpen && window.VXGroupSettings.isOpen()) {
    window.VXGroupSettings.close();
    return true;
  }
  /* اول نمایش‌گر تصویر/ویدیو و ادیتورها (لایهٔ تمام‌صفحه) */
  if (vxCloseFullOverlay()) return true;
  const ri = document.querySelector('.ri-backdrop');
  if (ri) {
    ri.remove();
    if (viewHost && !viewHost.classList.contains('hidden') && viewHost.querySelector('.roominfo-view')) { viewHost.innerHTML = ''; setMode('chats'); }
    return true;
  }
  const ns = $('nav-sidebar');
  if (ns && ns.classList.contains('m-open')) { ns.classList.remove('m-open'); showScrim(false); return true; }
  if (viewHost && !viewHost.classList.contains('hidden')) {
    const back = viewHost.querySelector('[data-act="back"], #view-back');
    if (back) { back.click(); return true; }
    viewHost.innerHTML = ''; viewHost.dataset.view = '';
    setMode(state.room ? 'chats' : 'chats');
    return true;
  }
  return false;
}
/* سطحبندی بازگشت: سیستم، منوی موبایل، پروفایل/اطلاعات، چت، nav، ریشه */
function vxBack(allowExit) {
  if ($('auth-screen') && !$('auth-screen').classList.contains('hidden')) return false;
  if (_pinScreenOpen() && $('app').classList.contains('hidden')) return true;
  if (vxCloseFullOverlay()) return true;      /* نمایش‌گر تصویر/ویدیو و ادیتورها */
  const ri = document.querySelector('.ri-backdrop');
  if (ri) { ri.remove();
    if (viewHost && !viewHost.classList.contains('hidden') && viewHost.querySelector('.roominfo-view')) { viewHost.innerHTML = ''; setMode('chats'); } return true; }
  const ns = $('nav-sidebar');
  if (ns && ns.classList.contains('m-open')) { ns.classList.remove('m-open'); showScrim(false); return true; }
  if (viewHost && !viewHost.classList.contains('hidden')) {
    const back = viewHost.querySelector('[data-act="back"], #view-back');
    if (back) { back.click(); return true; }
    return true;
  }
  if (isMobile() && $('conversation').classList.contains('chat-open')) {
    if (state.room) { state.room = null; $('conversation').classList.remove('chat-open'); $('chat-list-column').classList.add('m-open'); buildChatList(); }
    return true;
  }
  if (state.nav !== 'chats') { switchNav('chats'); return true; }
  return allowExit === true; /* روی ریشه هستیم؛ فقط با اجازهی صریح خروج */
}
if (isCapacitor) {
  document.addEventListener('backbutton', (e) => {
    e.preventDefault();
    /* اول به صفحهٔ قبلی برمی‌گردیم (چت/صفحهٔ قبلی)، بعد منطق سطحبندی قدیمی */
    if (_vxStack.length) { const s = _vxStack.pop(); state._restoringNav = true; try { restoreNav(s); } finally { state._restoringNav = false; } return; }
    vxBack(false); /* در ریشه: بدون عمل (خروج با دکمهی خود اپ) */
  }, false);
  try {
    const Plugins = window.Capacitor.Plugins;
    if (Plugins && Plugins.StatusBar) {
      Plugins.StatusBar.setStyle({ style: 'DARK' });
      Plugins.StatusBar.setBackgroundColor({ color: '#031427' });
    }
  } catch (e) {}
} else {
  /* مرورگر (PWA): دکمهٔ برگشت مرورگر = popstate.
     نشانی صفحه مرجع است: به چت قبلی برمی‌گردیم و همان چت از سرور تازه می‌شود،
     و اگر صفحهٔ قبلی /app (لیست چت) بود، به لیست چت برمی‌گردیم. */
/* رویداد popstate فقط وقتی لایه‌ای را می‌بندد می‌تواند دوباره سین ثبت کند */
window.addEventListener('popstate', (e) => {
  if ($('auth-screen') && !$('auth-screen').classList.contains('hidden')) return;
  if (_pinScreenOpen()) return;
  if (vxCloseFullOverlay()) { setTimeout(() => markRead(state.room), 300); return; }
  const rid = urlRoom();
  const sp = new URLSearchParams(location.search);
  const targetView = sp.get('view');
  const st = e.state || null;
  /* Phase 6: one navigation model. A popstate whose target equals the screen
     already on display is an echo of our own pushState (or a duplicate entry);
     acting on it was what bounced users out of a DM and out of Settings. */
  const live = navSnapshot();
  const targetNav = targetView || (st && st.vx === 1 ? (st.nav || 'chats') : 'chats');
  if (live.nav === targetNav && (live.room || null) === (rid || null) && (live.view || null) === (targetView || null)) return;
  /* روی لیست چت: فقط لایهٔ رویی (منو/اطلاعات چت) بسته شود، نه خود چت */
  if (!rid && !sp.get('view')) { if (closeTopOverlay()) return; }
  if (restoreFromUrl(rid)) return;
  if (restoreNav(e.state)) return;
  if (closeTopOverlay()) return;
  /* چیزی برای بازگرداندن نیست ⇒ اجازهٔ رفتن به صفحهٔ قبلی مرورگر */
}, true);
}

// راستی‌آزمایی نشست در پس‌زمینه: اگر نشست واقعاً مرده (۴۰۱) خروج؛ اگر شبکه در دسترس نبود
// با کش ادامه می‌دهیم تا اپ حتی آفلاین هم باز شود.
async function refreshMeSession() {
  if (!state.token) return;
  try {
    const r = await fetch('/api/me', { headers: { Authorization: 'Bearer ' + state.token } });
    if (r.ok) {
      const d = await r.json().catch(() => ({}));
      if (!d.me) { showAuth(true); return; }
      if (JSON.stringify(d.me) !== JSON.stringify(state.me)) { state.me = d.me; cacheMeNow(); renderNav(); buildChatList(); }
      else cacheMeNow();
    } else if (r.status === 401) {
      // Session really expired / was wiped (e.g. redeploy): clear it and show
      // the login screen once — never re-enter the app with the dead token.
      showAuth(true);
    }
  } catch (e) { console.warn('آفلاین: /api/me در دسترس نیست — ادامه با کش محلی', e); }
}

/* ═══════════════════════════════════════════════════════════════
   VIDEO EDITOR + VIDEO→GIF ENGINE (GIF89a encoder, خانگی، بدون وابستگی)
   ═══════════════════════════════════════════════════════════════ */
const VE_FILTERS = {
  none:    { label: 'بدون فیلتر', css: 'none' },
  grayscale:{ label: 'سیاه‌سفید', css: 'grayscale(1)' },
  sepia:   { label: 'سپیا',       css: 'sepia(.85)' },
  invert:  { label: 'نگاتیو',     css: 'invert(1)' },
  vivid:   { label: 'زنده',       css: 'saturate(1.6) contrast(1.15)' },
  cool:    { label: 'سرد',        css: 'hue-rotate(-25deg) saturate(1.15)' },
  warm:    { label: 'گرم',        css: 'sepia(.35) hue-rotate(-12deg) saturate(1.3)' },
  vintage: { label: 'قدیمی',      css: 'sepia(.6) contrast(.95) brightness(1.05)' },
  neon:    { label: 'نئون',       css: 'saturate(2.2) hue-rotate(90deg) contrast(1.2)' },
};
const VE_FPS_PRESETS = [4, 6, 8, 10, 12, 15, 20];
const VE_W_PRESETS = [160, 240, 320, 480, 640];
const VE_MAX_SECONDS = 10; // محدودیت طول خروجی GIF برای جلوگیری از فایل‌های غول‌آسا

/* ---------- کمکی: فاصله ← زمان قابل خواندن ---------- */
function veFmtTime(s) {
  s = Math.max(0, Number(s) || 0);
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return m + ':' + String(ss).padStart(2, '0');
}

/* ---------- بارگذاری متادیتا ویدیو ---------- */
function veCreateVideo(src) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.src = src;
  return v;
}
function veLoadVideo(src) {
  return new Promise((resolve, reject) => {
    const v = veCreateVideo(src);
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error('video-load'));
  });
}

/* ---------- seek مطمئن (در چند مرورگر) ---------- */
function veSeekTo(v, t) {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; v.removeEventListener('seeked', fin); clearTimeout(timer); resolve(); } };
    const timer = setTimeout(fin, 350);
    v.addEventListener('seeked', fin);
    try { v.currentTime = t; } catch (e) { fin(); }
  });
}

/* ---------- برش (crop) ---------- */
/* opts.crop = {l,t,r,b} به‌صورت نسبی از ابعاد ویدیوی مبدأ (۰ تا ۱).
   برای «برش از کناره‌ها» استفاده می‌شود؛ اگر داده نشود یعنی بدون برش. */
function veCropRect(opts, srcW, srcH) {
  const c = (opts && opts.crop) || null;
  if (!c) return null;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  let l = num(c.l, 0), t = num(c.t, 0), r = num(c.r, 1), b = num(c.b, 1);
  l = Math.max(0, Math.min(1, l));
  t = Math.max(0, Math.min(1, t));
  r = Math.max(0, Math.min(1, r));
  b = Math.max(0, Math.min(1, b));
  if (r - l < 0.05 || b - t < 0.05) return null;
  if (l === 0 && t === 0 && r === 1 && b === 1) return null;
  return { x: l * srcW, y: t * srcH, w: (r - l) * srcW, h: (b - t) * srcH };
}

/* ابعاد خروجی بر پایه‌ی ناحیه‌ی برش‌خورده محاسبه می‌شود تا نسبت تصویر
   درست بماند (برش از کناره‌ها نباید تصویر را بکشد). */
function veOutSize(opts, srcW, srcH, width, minW, maxW) {
  const cr = veCropRect(opts, srcW, srcH);
  const cw = cr ? cr.w : srcW, ch = cr ? cr.h : srcH;
  const w = Math.max(minW, Math.min(Number(width) || 320, maxW));
  const h = Math.max(2, Math.round((ch * (w / Math.max(1, cw))) / 2) * 2);
  return { width: w, height: h, crop: cr };
}

/* ---------- استخراج فریم‌ها (با فیلتر و متن هم‌راستا با ادیتور) ---------- */
async function veExtractFrames(videoSrc, opts = {}, onProgress, shouldCancel) {
  const v = await veLoadVideo(videoSrc);
  const dur = v.duration || 0;
  const start = Math.max(0, Math.min(Number(opts.start) || 0, dur));
  const end = Math.min(Number(opts.end) || dur, dur);
  const fps = Math.max(1, Math.min(Number(opts.fps) || 10, 24));
  const srcW = v.videoWidth || 320, srcH = v.videoHeight || 320;
  const out = veOutSize(opts, srcW, srcH, opts.width, 64, 720);
  const width = out.width, height = out.height, crop = out.crop;
  const total = Math.max(1, Math.round((end - start) * fps));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const filterCss = (VE_FILTERS[opts.filter] || VE_FILTERS.none).css;

  v.currentTime = start;
  const frames = [];
  for (let i = 0; i < total; i++) {
    if (shouldCancel && shouldCancel()) return null;
    if (onProgress) onProgress(i / total, i, total);
    const t = Math.min(start + i / fps, Math.max(start, end - 0.001));
    await veSeekTo(v, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.filter = filterCss;
    if (crop) ctx.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
    else ctx.drawImage(v, 0, 0, width, height);
    ctx.filter = 'none';
    if (opts.text) {
      const fs = Math.max(12, Math.min(72, Number(opts.textSize) || 28));
      ctx.font = 'bold ' + fs + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const lines = String(opts.text).split('\n').map((l) => l.trim()).filter(Boolean);
      const lh = fs * 1.25;
      const startY = opts.textPos === 'top' ? 12 : height - lh * lines.length - 14;
      ctx.lineWidth = Math.max(4, fs / 4);
      ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round';
      lines.forEach((line, li) => {
        if (!line) return;
        const y = startY + li * lh;
        ctx.strokeText(line, width / 2, y);
        ctx.fillStyle = opts.textColor || '#ffffff';
        ctx.fillText(line, width / 2, y);
      });
    }
    let img = null;
    try { img = ctx.getImageData(0, 0, width, height); } catch (e) { img = null; }
    if (!img) { if (onProgress) onProgress(1, i, total); throw new Error('canvas-tainted'); }
    frames.push({ pixels: img.data, width, height, delayMs: (end - start) / total * 1000 });
  }
  return { frames, width, height, v };
}

/* ---------- [GIF] پالت با Median Cut ---------- */
function veColorRange(colors) {
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    if (c[0] < minR) minR = c[0]; if (c[0] > maxR) maxR = c[0];
    if (c[1] < minG) minG = c[1]; if (c[1] > maxG) maxG = c[1];
    if (c[2] < minB) minB = c[2]; if (c[2] > maxB) maxB = c[2];
  }
  return Math.max(maxR - minR, maxG - minG, maxB - minB);
}
function veMedianCut(colors, maxColors) {
  if (!colors.length) return [[0, 0, 0]];
  if (colors.length <= maxColors) {
    const uniq = [];
    const seen = new Set();
    for (const c of colors) {
      const k = (c[0] << 16) | (c[1] << 8) | c[2];
      if (!seen.has(k)) { seen.add(k); uniq.push([c[0], c[1], c[2]]); }
    }
    if (uniq.length <= maxColors) return uniq;
    colors = uniq;
  }
  let boxes = [colors];
  while (boxes.length < maxColors) {
    let li = -1, best = -1;
    for (let i = 0; i < boxes.length; i++) {
      const r = veColorRange(boxes[i]);
      if (r > best) { best = r; li = i; }
    }
    if (li < 0 || boxes[li].length < 2) break;
    const box = boxes[li];
    const rng = veColorRange(box);
    let chan = 0;
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
    for (const c of box) {
      if (c[0] < minR) minR = c[0]; if (c[0] > maxR) maxR = c[0];
      if (c[1] < minG) minG = c[1]; if (c[1] > maxG) maxG = c[1];
      if (c[2] < minB) minB = c[2]; if (c[2] > maxB) maxB = c[2];
    }
    chan = (maxR - minR >= rng - 1 && (maxR - minR) >= (maxG - minG) && (maxR - minR) >= (maxB - minB)) ? 0
      : ((maxG - minG) >= (maxB - minB) ? 1 : 2);
    box.sort((a, b) => a[chan] - b[chan]);
    const mid = box.length >> 1;
    if (mid === 0 || mid >= box.length) break;
    const a = box.slice(0, mid), b = box.slice(mid);
    if (!a.length || !b.length) break;
    boxes.splice(li, 1, a, b);
  }
  return boxes.map((box) => {
    let r = 0, g = 0, b = 0;
    for (const c of box) { r += c[0]; g += c[1]; b += c[2]; }
    const n = box.length || 1;
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}
function veBuildPalette(frames) {
  const samples = [];
  let n = 0, total = 0;
  for (const fr of frames) total += fr.pixels.length / 4;
  const step = Math.max(1, Math.floor(total / 40000));
  for (const fr of frames) {
    const d = fr.pixels;
    for (let i = 0; i < d.length; i += 16) {
      if ((n++ % step) === 0) samples.push([d[i], d[i + 1], d[i + 2]]);
    }
  }
  return veMedianCut(samples, 256);
}
/* نقشه‌ی رنگی ۳۲×۳۲×۳۲ برای تبدیل O(1) پیکسل → ایندکس پالت */
function veMakePalIndex(palette) {
  const cube = new Uint8Array(32 * 32 * 32);
  for (let r = 0; r < 32; r++) {
    const rr = (r << 3) + 4;
    for (let g = 0; g < 32; g++) {
      const gg = (g << 3) + 4;
      const base = (r * 32 + g) * 32;
      for (let b = 0; b < 32; b++) {
        const bb = (b << 3) + 4;
        let best = 0, bd = Infinity;
        for (let i = 0; i < palette.length; i++) {
          const dr = palette[i][0] - rr, dg = palette[i][1] - gg, db = palette[i][2] - bb;
          const d2 = dr * dr + dg * dg + db * db;
          if (d2 < bd) { bd = d2; best = i; }
        }
        cube[base + b] = best;
      }
    }
  }
  return cube;
}
function veQuantize(rgba, cube) {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0, o = 0; i < rgba.length; i += 4, o++) {
    const r = (rgba[i] >> 3) & 31, g = (rgba[i + 1] >> 3) & 31, b = (rgba[i + 2] >> 3) & 31;
    out[o] = cube[(r * 32 + g) * 32 + b];
  }
  return out;
}

/* ---------- [GIF] فشرده‌سازی LZW + ساخت فایل GIF89a ---------- */
function veLzwEncode(data, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out = [];
  let dict = new Map();
  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;
  let bitBuf = 0, bitCnt = 0;
  const emit = (code, nBits) => {
    bitBuf |= code << bitCnt;
    bitCnt += nBits;
    while (bitCnt >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>>= 8; bitCnt -= 8;
    }
  };
  const reset = () => {
    dict = new Map();
    nextCode = eoiCode + 1;
    codeSize = minCodeSize + 1;
    for (let i = 0; i < clearCode; i++) dict.set(String.fromCharCode(i), i);
  };
  reset();
  emit(clearCode, codeSize);
  if (data.length) {
    let cur = String.fromCharCode(data[0]);
    for (let i = 1; i < data.length; i++) {
      const k = data[i];
      const c = String.fromCharCode(k);
      const wkc = cur + c;
      if (dict.has(wkc)) {
        cur = wkc;
      } else {
        emit(dict.get(cur), codeSize);
        if (nextCode < 4096) {
          if (nextCode >= (1 << codeSize) && codeSize < 12) codeSize++;
          dict.set(wkc, nextCode++);
        } else {
          emit(clearCode, codeSize);
          reset();
        }
        cur = c;
      }
    }
    if (cur.length) emit(dict.get(cur), codeSize);
  }
  emit(eoiCode, codeSize);
  if (bitCnt > 0) out.push(bitBuf & 0xff);
  return out;
}
function veBuildGif(frames, width, height, palette, minCodeSize) {
  const bytes = [];
  const pu = (b) => bytes.push(b & 0xff);
  const pu16 = (n) => { pu(n & 0xff); pu((n >> 8) & 0xff); };
  const tableSize = 1 << minCodeSize;
  while (palette.length < tableSize) palette.push([0, 0, 0]);
  for (const c of 'GIF89a') pu(c.charCodeAt(0));
  pu16(width); pu16(height);
  const gctFlags = 0x80 | (0x70) | (minCodeSize - 1);
  pu(gctFlags);
  pu(0); pu(0);
  for (const [r, g, b] of palette) { pu(r); pu(g); pu(b); }
  for (const fr of frames) {
    const centi = Math.max(2, Math.round(fr.delayMs / 10));
    pu(0x21); pu(0xF9); pu(0x04); pu(0x04);
    pu(centi & 0xff); pu((centi >> 8) & 0xff); pu(0); pu(0);
    pu(0x2C); pu16(0); pu16(0); pu16(width); pu16(height); pu(0);
    const idx = veQuantize(fr.pixels, veBuildPaletteCube(palette, minCodeSize));
    const lzw = veLzwEncode(idx, minCodeSize);
    pu(minCodeSize);
    for (let i = 0; i < lzw.length; i += 255) {
      const chunk = lzw.slice(i, i + 255);
      pu(chunk.length);
      for (const b of chunk) pu(b);
    }
    pu(0);
  }
  pu(0x3B);
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}
let _vePalCubeCache = { palette: null, cube: null };
function veBuildPaletteCube(palette, minCodeSize) {
  if (_vePalCubeCache.palette === palette) return _vePalCubeCache.cube;
  const cube = veMakePalIndex(palette);
  _vePalCubeCache = { palette, cube };
  return cube;
}

/* ---------- تبدیل اصلی ویدیو → GIF ---------- */
async function videoToGif(videoSrc, opts, onProgress, shouldCancel) {
  const got = await veExtractFrames(videoSrc, opts, onProgress, shouldCancel);
  if (!got) return null;
  if (onProgress) onProgress(0.5, 0, 1);
  const palette = veBuildPalette(got.frames);
  const minCodeSize = Math.max(2, Math.min(8, Math.ceil(Math.log2(palette.length))));
  _vePalCubeCache = { palette: null, cube: null };
  const blob = veBuildGif(got.frames, got.width, got.height, palette, minCodeSize);
  got.v.removeAttribute('src');
  if (onProgress) onProgress(1, got.frames.length, got.frames.length);
  return blob;
}

/* ---------- خروجی ویدیو (WebM) با همین تنظیمات ادیتور ---------- */
async function videoToWebM(videoSrc, opts, onProgress, shouldCancel) {
  if (!window.MediaRecorder) throw new Error('media-recorder');
  const mb = new Promise((resolve, reject) => {
    veLoadVideo(videoSrc).then((v) => {
      const dur = v.duration || 0;
      const start = Math.max(0, Math.min(Number(opts.start) || 0, dur));
      const end = Math.min(Number(opts.end) || dur, dur);
      const srcW = v.videoWidth || 640, srcH = v.videoHeight || 640;
      const out = veOutSize(opts, srcW, srcH, opts.width, 64, 960);
      const width = out.width, height = out.height, crop = out.crop;
      /* بیت‌ریت پایین‌تر = حجم کمتر (ابزار «کاهش حجم»). */
      const bitrate = Math.max(120_000, Math.min(Number(opts.bitrate) || 3_000_000, 8_000_000));
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      const filterCss = (VE_FILTERS[opts.filter] || VE_FILTERS.none).css;
      const stream = canvas.captureStream(30);
      let rec = null;
      try { rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: bitrate }); }
      catch (e1) { try { rec = new MediaRecorder(stream, { mimeType: 'video/webm', videoBitsPerSecond: bitrate }); } catch (e2) { reject(new Error('media-recorder')); return; } }
      const parts = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
      rec.onerror = () => reject(new Error('recorder-error'));
      rec.onstop = () => resolve(new Blob(parts, { type: 'video/webm' }));
      let raf = 0, cancelled = false;
      const draw = () => {
        if (cancelled) return;
        if (v.currentTime >= end || (v.ended && !isFinite(end))) {
          try { rec.stop(); } catch (e) {}
          return;
        }
        if (onProgress) onProgress(Math.min(1, (v.currentTime - start) / Math.max(0.001, end - start)));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.filter = filterCss;
        if (crop) ctx.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
        else ctx.drawImage(v, 0, 0, width, height);
        ctx.filter = 'none';
        if (opts.text) {
          const fs = Math.max(12, Math.min(72, Number(opts.textSize) || 28));
          ctx.font = 'bold ' + fs + 'px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          const lines = String(opts.text).split('\n').map((l) => l.trim()).filter(Boolean);
          const lh = fs * 1.25;
          const startY = opts.textPos === 'top' ? 12 : height - lh * lines.length - 14;
          ctx.lineWidth = Math.max(4, fs / 4);
          ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineJoin = 'round';
          lines.forEach((line, li) => {
            if (!line) return;
            const y = startY + li * lh;
            ctx.strokeText(line, width / 2, y);
            ctx.fillStyle = opts.textColor || '#ffffff';
            ctx.fillText(line, width / 2, y);
          });
        }
        raf = requestAnimationFrame(draw);
      };
      v.currentTime = start;
      v.play().catch(() => {});
      const onSeeked = () => { raf = requestAnimationFrame(draw); };
      v.addEventListener('seeked', onSeeked);
      rec.start(250);
      setTimeout(onSeeked, 250);
      const canceller = () => { cancelled = true; cancelAnimationFrame(raf); try { rec.stop(); } catch (e) {} resolve(new Blob(parts, { type: 'video/webm' })); };
      if (shouldCancel) {
        const origCancel = shouldCancel;
        shouldCancel = () => { const r = origCancel(); if (r) canceller(); return r; };
      }
      const cw = () => { if (shouldCancel && shouldCancel()) return; };
      const ci = setInterval(cw, 150);
      rec.addEventListener('stop', () => { clearInterval(ci); v.pause(); v.removeAttribute('src'); }, { once: true });
    }).catch(reject);
  });
  return mb;
}

/* ---------- ذخیره در GIFهای من (IndexedDB) ---------- */
async function saveToMyGifs(blob, name) {
  if (!blob || !blob.size) return null;
  const id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const rec = { id, name: name || 'GIF ' + new Date().toLocaleString('fa'), blob, size: blob.size, createdAt: Date.now() };
  await myGifsPut(rec);
  return rec;
}
async function myGifsGet(id) {
  try {
    const db = await myGifsIdb();
    return await new Promise((res) => {
      const tx = db.transaction(MY_GIFS_STORE, 'readonly');
      const rq = tx.objectStore(MY_GIFS_STORE).get(id);
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => res(null);
    });
  } catch (e) { return null; }
}

/* ---------- UI مشترک ادیتور/مبدل ---------- */
function veOpenModal(title) {
  const pop = document.createElement('div');
  pop.className = 've-pop';
  pop.innerHTML = '<div class="ve-box">'
    + '<div class="ve-head"><button type="button" class="icon-btn" data-a="close" aria-label="بستن ویرایشگر">' + ic('x') + '</button><b>' + esc(title) + '</b></div>'
    + '<div class="ve-body"></div>'
    + '<div class="ve-foot"></div>'
    + '</div>';
  document.body.appendChild(pop);
  applyIcons(pop);
  /* دکمهٔ برگشت گوشی/مرورگر هم این پنجره را می‌بندد */
  const kill = () => { pop.remove(); vxOverlayClose(); };
  pop._vxClose = kill;
  pop.querySelector('[data-a="close"]').onclick = kill;
  pop.addEventListener('mousedown', (e) => { if (e.target === pop) kill(); });
  vxOverlayOpen();
  return pop;
}
function veSelect(options, val, label) {
  const w = document.createElement('div');
  w.className = 've-row ve-select-row';
  let optsHtml = '';
  for (const o of options) optsHtml += '<option value="' + o.val + '"' + (o.val === val ? ' selected' : '') + '>' + esc(o.label) + '</option>';
  w.innerHTML = '<label>' + label + '</label><select>' + optsHtml + '</select>';
  return w;
}
function veFilterChips(active, onChange) {
  const w = document.createElement('div');
  w.className = 've-row ve-chips';
  w.innerHTML = '<span class="ve-chip-label">فیلتر</span>';
  Object.keys(VE_FILTERS).forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 've-chip' + (k === active ? ' active' : '');
    b.textContent = VE_FILTERS[k].label;
    b.onclick = () => { onChange(k); };
    w.appendChild(b);
  });
  return w;
}

/* ---------- مبدل GIF (دکمه‌ی تبدیل به GIF در نمایش‌گر ویدیو) ---------- */
function openGifConverter(videoSrc) {
  const pop = veOpenModal('تبدیل به GIF');
  const body = pop.querySelector('.ve-body');
  const foot = pop.querySelector('.ve-foot');
  const preview = document.createElement('video');
  preview.muted = true; preview.playsInline = true; preview.controls = true;
  preview.src = videoSrc;
  preview.className = 've-preview';
  const timeEl = document.createElement('div'); timeEl.className = 've-timebar-label';
  let meta = null, start = 0, end = 0;
  preview.onloadedmetadata = () => {
    meta = { dur: preview.duration };
    start = 0; end = Math.min(preview.duration, VE_MAX_SECONDS);
    endEl.max = preview.duration;
    startEl.min = 0; endEl.min = 0;
    startEl.max = preview.duration;
    syncRanges();
  };
  const startEl = document.createElement('input');
  startEl.type = 'range'; startEl.min = 0; startEl.step = 0.05; startEl.value = start;
  const endEl = document.createElement('input');
  endEl.type = 'range'; endEl.min = 0; endEl.step = 0.05; endEl.value = end;
  const syncPreview = () => { try { preview.currentTime = Number((meta && ((end + start) / 2)) || 0); } catch (e) {} };
  const syncRanges = () => { if (!meta) return; timeEl.textContent = veFmtTime(start) + ' — ' + veFmtTime(end) + '  (' + (end - start).toFixed(1) + 'ث)'; };
  const onStart = () => { start = Number(startEl.value); if (start >= end - 0.1) { start = Math.max(0, end - 0.1); startEl.value = start; } syncRanges(); syncPreview(); };
  const onEnd = () => { end = Number(endEl.value); if (end <= start + 0.1) { end = Math.min(meta ? meta.dur : end, start + 0.1); endEl.value = end; } syncRanges(); syncPreview(); };
  startEl.addEventListener('input', onStart);
  endEl.addEventListener('input', onEnd);
  const startRow = veRange2(0, 1, 0, 'شروع'); startRow.replaceChild(startEl, startRow.querySelector('input'));
  const endRow = veRange2(0, 1, 1, 'پایان'); endRow.replaceChild(endEl, endRow.querySelector('input'));
  const fpsSel = veSelect(VE_FPS_PRESETS.map((v) => ({ val: v, label: v + ' فریم/ثانیه' })), 10, 'سرعت فریم');
  const wSel = veSelect(VE_W_PRESETS.map((v) => ({ val: v, label: v + 'px' })), 320, 'عرض خروجی');
  const cssSel = document.createElement('span'); cssSel.className = 've-css-hint';
  cssSel.textContent = 'پیش‌نمایش زنده تا چند لحظه پس از ویرایش به‌روز می‌شود';
  const status = document.createElement('div'); status.className = 've-status';
  const bar = document.createElement('div'); bar.className = 've-bar';
  bar.innerHTML = '<div class="ve-bar-fill"></div>';

  body.appendChild(preview);
  body.appendChild(timeEl);
  body.appendChild(startRow);
  body.appendChild(endRow);
  body.appendChild(fpsSel);
  body.appendChild(wSel);
  body.appendChild(cssSel);

  const convertBtn = document.createElement('button');
  convertBtn.className = 'btn primary';
  convertBtn.textContent = 'تبدیل به GIF';
  foot.appendChild(convertBtn);
  foot.appendChild(status);
  foot.appendChild(bar);
  status.classList.add('hidden');

  convertBtn.onclick = (async () => {
    const dur = meta ? meta.dur : preview.duration;
    end = Math.min(end, dur);
    const opts = {
      start: start, end: end,
      fps: Number(fpsSel.querySelector('select').value),
      width: Number(wSel.querySelector('select').value),
      filter: 'none', text: '',
    };
    if ((end - start) * opts.fps > 320) { toast('طول GIF به‌دلیل محدودیت، کوتاه شد'); }
    convertBtn.disabled = true;
    status.classList.remove('hidden');
    let cancelled = false;
    status.innerHTML = 'در حال تبدیل… <span class="ve-cancel">لغو</span>';
    const cancelBtn = status.querySelector('.ve-cancel');
    cancelBtn.onclick = () => { cancelled = true; };
    try {
      const blob = await videoToGif(videoSrc, opts, (p) => {
        bar.querySelector('.ve-bar-fill').style.width = Math.round(p * 100) + '%';
      }, () => cancelled);
      if (cancelled || !blob) { toast('لغو شد'); status.classList.add('hidden'); convertBtn.disabled = false; return; }
      const gifRec = await saveToMyGifs(blob, 'GIF ' + new Date().toLocaleString('fa'));
      if (!gifRec) { toast('خطا در ذخیره'); convertBtn.disabled = false; return; }
      const doneRow = document.createElement('div');
      doneRow.className = 've-done';
      doneRow.innerHTML = '<img src="' + URL.createObjectURL(blob) + '" alt="">'
        + '<div class="ve-done-actions">'
        + '<button type="button" class="btn sm" data-a="send">ارسال در همین چت</button>'
        + '<button type="button" class="btn sm ghost" data-a="saved">در GIFهای من ذخیره شد ✓</button>'
        + '</div>';
      body.appendChild(doneRow);
      doneRow.querySelector('[data-a="send"]').onclick = () => {
        const f = new File([blob], (gifRec.name || 'gif') + '.gif', { type: 'image/gif' });
        sendFileMessage(f, f.name);
        toast('در حال ارسال…');
        pop.remove();
      };
      doneRow.querySelector('[data-a="saved"]').onclick = () => { doneRow.remove(); };
      status.classList.add('hidden');
      bar.querySelector('.ve-bar-fill').style.width = '100%';
      convertBtn.disabled = false;
      if (typeof renderGifGrid === 'function') { const g = $('emoji-grid'); if (g && emojiPanelTab === 'gif') renderGifGrid(g); }
    } catch (e) {
      console.error('GIF conversion error', e);
      status.classList.add('hidden');
      toast('خطا در ساخت GIF — ' + (e.message === 'canvas-tainted' ? 'ویدیو قابل‌پردازش نیست' : 'امتحان دوباره'));
      convertBtn.disabled = false;
    }
  });
}

/* ---------- ادیتور ویدیو (برش + متن + فیلتر + خروجی GIF/WebM) ---------- */
function openVideoEditor(videoSrc) {
  const pop = veOpenModal('ویرایش ویدیو');
  const body = pop.querySelector('.ve-body');
  const foot = pop.querySelector('.ve-foot');

  const preview = document.createElement('video');
  preview.muted = true; preview.playsInline = true; preview.controls = true;
  preview.src = videoSrc;
  preview.className = 've-preview';
  const timeEl = document.createElement('div'); timeEl.className = 've-timebar-label';
  let meta = null, start = 0, end = 0;
  preview.onloadedmetadata = () => {
    meta = { dur: preview.duration };
    start = 0; end = preview.duration;
    endEl.max = preview.duration;
    startEl.max = preview.duration;
    syncRanges();
  };
  const startEl = document.createElement('input');
  startEl.type = 'range'; startEl.min = 0; startEl.step = 0.05; startEl.value = start;
  const endEl = document.createElement('input');
  endEl.type = 'range'; endEl.min = 0; endEl.step = 0.05; endEl.value = end;
  const syncRanges = () => { if (!meta) return; timeEl.textContent = veFmtTime(start) + ' — ' + veFmtTime(end) + '  (' + (end - start).toFixed(1) + 'ث)'; };
  const onStart = () => { start = Number(startEl.value); if (start >= end - 0.1) { start = Math.max(0, end - 0.1); startEl.value = start; } syncRanges(); try { preview.currentTime = start; } catch (e) {} };
  const onEnd = () => { end = Number(endEl.value); if (end <= start + 0.1) { end = Math.min(meta ? meta.dur : end, start + 0.1); endEl.value = end; } syncRanges(); };
  startEl.addEventListener('input', onStart);
  endEl.addEventListener('input', onEnd);
  const startRow = veRange2(0, 1, 0, 'شروع'); startRow.replaceChild(startEl, startRow.querySelector('input'));
  const endRow = veRange2(0, 1, 1, 'پایان'); endRow.replaceChild(endEl, endRow.querySelector('input'));

  const textRow = document.createElement('div');
  textRow.className = 've-row ve-text-row';
  textRow.innerHTML = '<label>متن روی ویدیو</label><input type="text" maxlength="120" data-a="text" placeholder="مثلاً: دورهمی شب جمعه"><div class="ve-text-ops"><input type="color" data-a="color" value="#ffffff"><input type="number" data-a="size" min="12" max="72" value="28" title="سایز متن"></div>';
  let activeFilter = 'none';
  const chipsWrap = veFilterChips(activeFilter, (k) => {
    activeFilter = k;
    chipsWrap.querySelectorAll('.ve-chip').forEach((b) => {
      const lbl = b.textContent;
      const found = Object.keys(VE_FILTERS).find((kk) => VE_FILTERS[kk].label === lbl);
      b.classList.toggle('active', found === k);
    });
  });
  const fpsSel = veSelect(VE_FPS_PRESETS.map((v) => ({ val: v, label: v + ' فریم/ثانیه' })), 10, 'سرعت فریم');
  const wSel = veSelect([640, 480, 320, 240, 160].map((v) => ({ val: v, label: v + 'px' })), 480, 'عرض ویدیو');

  const status = document.createElement('div'); status.className = 've-status';
  const bar = document.createElement('div'); bar.className = 've-bar';
  bar.innerHTML = '<div class="ve-bar-fill"></div>';

  body.appendChild(preview);
  body.appendChild(timeEl);
  body.appendChild(startRow);
  body.appendChild(endRow);
  body.appendChild(textRow);
  body.appendChild(chipsWrap);
  body.appendChild(fpsSel);
  body.appendChild(wSel);
  foot.appendChild(status);
  foot.appendChild(bar);
  status.classList.add('hidden');

  const gifBtn = document.createElement('button');
  gifBtn.className = 'btn primary';
  gifBtn.textContent = 'خروجی GIF';
  const wmBtn = document.createElement('button');
  wmBtn.className = 'btn';
  wmBtn.textContent = 'خروجی ویدیو (WebM)';
  const dlBtn2 = document.createElement('button');
  dlBtn2.className = 'btn ghost';
  dlBtn2.textContent = 'گرفتن عکس (PNG)';
  foot.appendChild(gifBtn);
  foot.appendChild(wmBtn);
  foot.appendChild(dlBtn2);

  const readOpts = (width) => ({
    start: start, end: Math.min(end, meta ? meta.dur : end),
    fps: Number(fpsSel.querySelector('select').value),
    width: width,
    filter: activeFilter || 'none',
    text: (textRow.querySelector('[data-a="text"]').value || '').trim(),
    textColor: textRow.querySelector('[data-a="color"]').value || '#ffffff',
    textSize: Number(textRow.querySelector('[data-a="size"]').value) || 28,
    textPos: 'bottom',
  });

  const runBusy = (busy) => {
    gifBtn.disabled = busy; wmBtn.disabled = busy; dlBtn2.disabled = busy;
    if (busy) { status.classList.remove('hidden'); bar.querySelector('.ve-bar-fill').style.width = '0%'; }
    else status.classList.add('hidden');
  };

  gifBtn.onclick = async () => {
    runBusy(true);
    status.innerHTML = 'در حال ساخت GIF…';
    try {
      const blob = await videoToGif(videoSrc, readOpts(320), (p) => { bar.querySelector('.ve-bar-fill').style.width = Math.round(p * 100) + '%'; });
      if (!blob) { toast('لغو شد'); runBusy(false); return; }
      const g = await saveToMyGifs(blob, 'GIF ' + new Date().toLocaleString('fa'));
      const d = document.createElement('div'); d.className = 've-done';
      d.innerHTML = '<img src="' + URL.createObjectURL(blob) + '" alt=""><div><button type="button" class="btn sm" data-a="send">ارسال در چت</button></div>';
      d.querySelector('[data-a="send"]').onclick = () => { const f = new File([blob], (g && g.name || 'gif') + '.gif', { type: 'image/gif' }); sendFileMessage(f, f.name); toast('در حال ارسال…'); pop.remove(); };
      runBusy(false);
      status.classList.add('hidden');
      body.appendChild(d);
      if (typeof renderGifGrid === 'function') { const gg = $('emoji-grid'); if (gg && emojiPanelTab === 'gif') renderGifGrid(gg); }
    } catch (e) { console.error(e); runBusy(false); toast('خطا در خروجی GIF'); }
  };

  wmBtn.onclick = async () => {
    runBusy(true);
    status.innerHTML = 'در حال ضبط ویدیو…';
    try {
      const blob = await videoToWebM(videoSrc, readOpts(640), (p) => { bar.querySelector('.ve-bar-fill').style.width = Math.round(p * 100) + '%'; });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'video-' + Date.now() + '.webm'; a.click();
      const d = document.createElement('div'); d.className = 've-done';
      d.innerHTML = '<video src="' + URL.createObjectURL(blob) + '" controls muted playsinline></video><div><button type="button" class="btn sm" data-a="send">ارسال در چت</button></div>';
      d.querySelector('[data-a="send"]').onclick = () => { const f = new File([blob], 'video-' + Date.now() + '.webm', { type: 'video/webm' }); sendFileMessage(f, f.name); toast('در حال ارسال…'); pop.remove(); };
      runBusy(false);
      body.appendChild(d);
    } catch (e) { console.error(e); runBusy(false); toast('ویدیو در این مرورگر قابل ضبط نیست'); }
  };

  dlBtn2.onclick = async () => {
    runBusy(true);
    status.innerHTML = 'در حال گرفتن عکس…';
    try {
      const got = await veExtractFrames(videoSrc, Object.assign(readOpts(480), { fps: 1, end: Math.min(end, start + 0.1) }), null, null);
      if (!got || !got.frames.length) { toast('خطا'); runBusy(false); return; }
      const fr = got.frames[0];
      const c = document.createElement('canvas'); c.width = fr.width; c.height = fr.height;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(fr.pixels), fr.width, fr.height), 0, 0);
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'snapshot-' + Date.now() + '.png'; a.click();
      runBusy(false);
      toast('عکس گرفته شد');
    } catch (e) { console.error(e); runBusy(false); toast('خطا در عکس'); }
  };
}

/* ---------- میان‌بر: ارسال مستقیم یک GIF ذخیره‌شده ---------- */
async function sendMyGif(gid) {
  const rec = await myGifsGet(gid);
  if (!rec) { toast('GIF یافت نشد'); return; }
  const f = new File([rec.blob], (rec.name || 'gif') + '.gif', { type: 'image/gif' });
  sendFileMessage(f, f.name);
}

/* ---------- ذخیرهٔ GIF دریافتی در «GIFهای من» ---------- */
/* گیرنده باید بتواند GIF طرف مقابل را هم برای خودش نگه دارد. اول از کش
   حافظه/IndexedDB استفاده می‌شود و اگر نبود با هدر احراز هویت دانلود می‌شود
   (چون /uploads با GET خالی ۴۰۱ می‌دهد). */
async function saveReceivedGif(url) {
  if (!url) return;
  toast('در حال ذخیره…');
  let blob = null;
  const mem = __memCache.get(url);
  if (mem) blob = await vxIdbGet(url);
  if (!blob) {
    try {
      const r = await fetch(url, { headers: state.token ? { Authorization: 'Bearer ' + state.token } : {} });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      blob = await r.blob();
    } catch (e) {
      toast('ذخیره نشد — ' + ((e && e.message) || 'خطا'));
      return;
    }
  }
  if (!blob || !blob.size) { toast('ذخیره نشد'); return; }
  const rec = await saveToMyGifs(blob, 'GIF ' + new Date().toLocaleString('fa'));
  if (!rec) { toast('ذخیره نشد'); return; }
  try { const g = $('emoji-grid'); if (g && emojiPanelTab === 'gif') renderGifGrid(g); } catch (e) {}
  toast('در GIFهای من ذخیره شد ✓');
}
/* GIFهای «پرطرفدار» روی media.giphy.com میزبانی می‌شوند ولی سرور فقط
   /uploads/... را می‌پذیرد؛ پس ارسال لینک خارجی بی‌صدا دور ریخته می‌شد و هیچ GIFی
   از پنل ایموجی فرستاده نمی‌شد. اول سرور فایل را می‌گیرد (به CORS وابسته نیست)،
   و اگر نتوانست — سرور اینترنت ندارد یا لینک گم شده — مرورگر خودش می‌گیرد و از
   مسیر معمولی /api/upload می‌فرستد. اگر هر دو شکست خوردند، متن خطای واقعی
   نشان داده می‌شود تا بشود علتش را دید. */
async function sendRemoteGif(url) {
  /* addUploadBubble حتماً Blob واقعی می‌خواهد (URL.createObjectURL با null خطا
     می‌دهد)؛ برای نمایش «در حال دریافت» یک GIF جای‌خالی کوچک می‌سازیم. */
  const placeholder = new Blob([new Uint8Array([0x47, 0x49, 0x46, 0x38])], { type: 'image/gif' });
  const wrap = addUploadBubble('file', placeholder, 'GIF');
  if (wrap._ring) dlSet(wrap._ring, 15);
  /* GIFهای «پرطرفدار» محلی‌اند (همان مبدأ) → نیازی به واسطه‌ی سرور نیست،
     مستقیم می‌گیریم و از مسیر معمولی آپلود می‌فرستیم. */
  const local = /^\/(img|uploads)\//.test(url) || url.startsWith(location.origin);
  let serverErr = '';
  try {
    let up;
    if (local) {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('مرورگر ' + res.status);
      const blob = await res.blob();
      if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error('حجم نامناسب');
      up = new File([blob], 'gif.gif', { type: 'image/gif' });
    } else {
      const r = await fetch('/api/gif/ingest', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, state.token ? { Authorization: 'Bearer ' + state.token } : {}),
        body: JSON.stringify({ url: url }),
      });
      let d = null;
      try { d = await r.json(); } catch (e) {}
      if (!r.ok || !d || !d.url) {
        serverErr = 'سرور ' + r.status + ': ' + ((d && d.error) || 'پاسخ نامعتبر');
        throw new Error(serverErr);
      }
      dropUploadBubble(wrap);
      doSend({ kind: 'gif', src: d.url, name: 'gif', size: d.size, content: '' });
      return;
    }
    dropUploadBubble(wrap);
    sendFileMessage(up, up.name);
  } catch (e) {
    serverErr = (e && e.message) || String(e);
    if (wrap._ring) dlSet(wrap._ring, 45);
    /* اگر سرور هم در دسترس نبود (مثلاً بدون اینترنت یا فیلتر)، مرورگر خودش
       لینک خارجی را می‌گیرد و آپلود می‌کند. */
    if (!local) {
      try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!res.ok) throw new Error('مرورگر ' + res.status);
        const blob = await res.blob();
        if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error('حجم نامناسب');
        if (blob.type && blob.type.indexOf('gif') < 0) throw new Error('نوع ' + blob.type);
        dropUploadBubble(wrap);
        sendFileMessage(new File([blob], 'gif.gif', { type: 'image/gif' }), 'gif.gif');
        return;
      } catch (e2) {
        serverErr += ' | ' + ((e2 && e2.message) || String(e2));
      }
    }
    dropUploadBubble(wrap);
    console.error('sendRemoteGif failed for ' + url + ' -> ' + serverErr);
    toast('ارسال GIF ناموفق بود — ' + serverErr);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   Phase 5B — resizable desktop panes + command palette (⌘/Ctrl-K)
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── resizable chat-list track (one CSS var, dragged + persisted) ── */
const VX_LIST_KEY = 'vx_list_w';
const VX_LIST_DEFAULT = 320;
function vxListBounds() {
  const cs = getComputedStyle(document.documentElement);
  const min = parseInt(cs.getPropertyValue('--vx-list-w-min'), 10) || 240;
  const max = parseInt(cs.getPropertyValue('--vx-list-w-max'), 10) || 560;
  /* never let the list eat the conversation column on a narrow desktop */
  return { min, max: Math.max(min, Math.min(max, Math.round(window.innerWidth * 0.6))) };
}
function vxApplyListWidth(px, persist) {
  const b = vxListBounds();
  const w = Math.max(b.min, Math.min(b.max, Math.round(px)));
  document.documentElement.style.setProperty('--vx-list-w', w + 'px');
  const h = $('vx-resize');
  if (h) h.setAttribute('aria-valuenow', String(w));
  if (persist) { try { localStorage.setItem(VX_LIST_KEY, String(w)); } catch (e) {} }
  return w;
}
function vxInitResize() {
  const h = $('vx-resize');
  if (!h) return;
  let saved = NaN;
  try { saved = parseInt(localStorage.getItem(VX_LIST_KEY), 10); } catch (e) {}
  if (Number.isFinite(saved)) vxApplyListWidth(saved, false);

  const rtl = () => getComputedStyle(document.documentElement).direction === 'rtl';
  const readW = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vx-list-w')) || VX_LIST_DEFAULT;
  let dragging = false, startX = 0, startW = 0;

  const onMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    vxApplyListWidth(startW + (rtl() ? dx : -dx), false);
    e.preventDefault();
  };
  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    h.classList.remove('vx-resizing');
    document.body.classList.remove('vx-resizing');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    try { localStorage.setItem(VX_LIST_KEY, String(Math.round(readW()))); } catch (e) {}
  };
  h.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true; startX = e.clientX; startW = readW();
    h.classList.add('vx-resizing');
    document.body.classList.add('vx-resizing');
    try { h.setPointerCapture(e.pointerId); } catch (er) {}
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    e.preventDefault();
  });
  h.addEventListener('dblclick', () => vxApplyListWidth(VX_LIST_DEFAULT, true));
  h.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 48 : 16;
    const b = vxListBounds();
    const cur = readW();
    if (e.key === 'ArrowRight') { vxApplyListWidth(cur + (rtl() ? -step : step), true); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { vxApplyListWidth(cur + (rtl() ? step : -step), true); e.preventDefault(); }
    else if (e.key === 'Home') { vxApplyListWidth(b.min, true); e.preventDefault(); }
    else if (e.key === 'End') { vxApplyListWidth(b.max, true); e.preventDefault(); }
    else if (e.key === 'Enter' || e.key === ' ') { vxApplyListWidth(VX_LIST_DEFAULT, true); e.preventDefault(); }
  });
}

/* ── command palette ── */
const VX_PALETTE_THEMES = [
  ['night', 'تیره'], ['day', 'روشن'], ['dark', 'AMOLED'],
];
const VX_ADMIN_NAV = ['users', 'signups', 'stats', 'reports', 'audit'];
let vxPalette = { open: false, items: [], active: 0, lastFocus: null };

function vxPaletteBuild() {
  const acts = [];
  const push = (group, label, icon, run, hint) => acts.push({ group, label, icon, run, hint });

  const isAdmin = !!(state.me && state.me.isAdmin);
  NAV.forEach((n) => {
    if (VX_ADMIN_NAV.includes(n.id) && !isAdmin) return;
    push('رفتن به', n.label, n.icon, () => switchNav(n.id));
  });

  (state.dmRooms || []).slice(0, 30).forEach((rid) => push('گفت‌وگوها', roomTitle(rid), 'message-circle', () => openRoom(rid)));
  (state.groups || []).slice(0, 30).forEach((g) => push('گروه‌ها و کانال‌ها', g.name, g.isChannel ? 'megaphone' : 'users', () => openRoom('group:' + g.id)));

  VX_PALETTE_THEMES.forEach(([id, label]) => push('تم', label, 'palette', () => { try { window.VXDesign.setTheme(id); } catch (e) {} }));

  const D = window.VXDesign;
  if (D) {
    push('نمایش', D.glass ? 'خاموش‌کردن افکت شیشه‌ای' : 'روشن‌کردن افکت شیشه‌ای', 'droplet', () => D.toggleGlass());
    push('نمایش', D.aurora ? 'خاموش‌کردن پس‌زمینهٔ متحرک' : 'روشن‌کردن پس‌زمینهٔ متحرک', 'sparkles', () => D.toggleAurora());
    push('نمایش', D.reduceGlass ? 'خاموش‌کردن حالت سبک' : 'روشن‌کردن حالت سبک (بدون بلور)', 'zap', () => D.toggleReduceGlass());
    push('نمایش', 'حالت کم‌مصرف: ' + (D.effectivePower === 'saver' ? 'روشن' : 'خاموش'), 'gauge', () => D.setPower(D.effectivePower === 'saver' ? 'full' : 'saver'));
  }

  push('کارها', 'چت جدید', 'square-pen', () => { const b = $('cl-new'); if (b) b.click(); });
  push('کارها', 'گروه جدید', 'square-pen', () => startGroup());
  push('کارها', 'کانال جدید', 'megaphone', () => startGroup(true));
  push('کارها', 'پروفایل من', 'user', () => openProfile(state.me.username));
  push('کارها', 'خروج از حساب', 'log-out', () => logout());
  return acts;
}
function vxPaletteRender() {
  const inp = $('vx-palette-input'), list = $('vx-palette-list');
  if (!inp || !list) return;
  const q = (inp.value || '').trim().toLowerCase();
  const all = vxPaletteBuild();
  const filtered = q ? all.filter((a) => a.label.toLowerCase().indexOf(q) >= 0 || a.group.toLowerCase().indexOf(q) >= 0) : all;
  vxPalette.items = filtered.slice(0, 60);
  if (vxPalette.active >= vxPalette.items.length || vxPalette.active < 0) vxPalette.active = 0;

  if (!vxPalette.items.length) {
    list.innerHTML = '<div class="vx-palette-empty">چیزی پیدا نشد</div>';
    inp.removeAttribute('aria-activedescendant');
    return;
  }
  let html = '', lastGroup = null;
  vxPalette.items.forEach((a, idx) => {
    if (a.group !== lastGroup) { html += '<div class="vx-palette-group">' + esc(a.group) + '</div>'; lastGroup = a.group; }
    html += '<button type="button" role="option" id="vxp-' + idx + '" class="vx-palette-item" data-idx="' + idx + '" aria-selected="' + (idx === vxPalette.active ? 'true' : 'false') + '">'
      + ic(a.icon) + '<span class="vx-palette-label">' + esc(a.label) + '</span>'
      + (a.hint ? '<span class="vx-palette-hint">' + esc(a.hint) + '</span>' : '') + '</button>';
  });
  list.innerHTML = html;
  inp.setAttribute('aria-activedescendant', 'vxp-' + vxPalette.active);
  const cur = list.querySelector('[aria-selected="true"]');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  luc();
}
function vxPaletteMove(delta) {
  if (!vxPalette.items.length) return;
  vxPalette.active = (vxPalette.active + delta + vxPalette.items.length) % vxPalette.items.length;
  vxPaletteRender();
}
function vxPaletteRun(idx) {
  const a = vxPalette.items[idx];
  if (!a) return;
  vxPaletteClose();
  try { a.run(); } catch (e) { console.error('palette action failed', e); }
}
function vxPaletteOpen() {
  const el = $('vx-palette'); if (!el) return;
  vxPalette.lastFocus = document.activeElement;
  el.classList.remove('hidden');
  vxPalette.open = true;
  const inp = $('vx-palette-input');
  if (inp) inp.value = '';
  vxPalette.active = 0;
  vxPaletteRender();
  requestAnimationFrame(() => { try { if (inp) inp.focus(); } catch (e) {} });
}
function vxPaletteClose() {
  const el = $('vx-palette'); if (!el) return;
  el.classList.add('hidden');
  vxPalette.open = false;
  const lf = vxPalette.lastFocus;
  if (lf && lf.focus) { try { lf.focus(); } catch (e) {} }
}
function vxPaletteToggle() { if (vxPalette.open) vxPaletteClose(); else vxPaletteOpen(); }
function vxInitPalette() {
  const el = $('vx-palette'), inp = $('vx-palette-input'), list = $('vx-palette-list');
  if (!el || !inp || !list) return;
  el.querySelectorAll('[data-palette-close]').forEach((n) => n.addEventListener('click', vxPaletteClose));
  const openBtn = $('vx-palette-open');
  if (openBtn) openBtn.addEventListener('click', vxPaletteOpen);
  inp.addEventListener('input', () => { vxPalette.active = 0; vxPaletteRender(); });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); vxPaletteMove(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); vxPaletteMove(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); vxPaletteRun(vxPalette.active); }
    else if (e.key === 'Escape') { e.preventDefault(); vxPaletteClose(); }
    else if (e.key === 'Home') { e.preventDefault(); vxPalette.active = 0; vxPaletteRender(); }
    else if (e.key === 'End') { e.preventDefault(); vxPalette.active = vxPalette.items.length - 1; vxPaletteRender(); }
  });
  list.addEventListener('click', (e) => {
    const item = e.target.closest ? e.target.closest('.vx-palette-item') : null;
    if (item) vxPaletteRun(parseInt(item.dataset.idx, 10));
  });
  list.addEventListener('mouseover', (e) => {
    const item = e.target.closest ? e.target.closest('.vx-palette-item') : null;
    if (!item) return;
    const idx = parseInt(item.dataset.idx, 10);
    if (Number.isFinite(idx) && idx !== vxPalette.active) { vxPalette.active = idx; vxPaletteRender(); }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) {
      if (state.me) { e.preventDefault(); vxPaletteToggle(); }
    } else if (e.key === 'Escape' && vxPalette.open) {
      vxPaletteClose();
    }
  });
}

(async function init() {
  try {
    initMultiSelect();
    vxInitResize();
    vxInitPalette();    var _tNow = null; try { _tNow = localStorage.getItem('ft_token'); } catch(e){} var tokenNow = _tNow || state.token; if (tokenNow) state.token = tokenNow; if (state.token) {
      const cached = cachedMe();
      if (cached) {
        /* یک‌راست داخل پیام‌رسان — بدون انتظار شبکه/بدون فلش صفحهٔ شماره */
        state.me = cached; enterApp();
        refreshMeSession();
      } else {
        /* توکن داریم ولی snapshot نداریم (اولین ورود لاگین قدیمی) — اسپلش تا تأیید */
        try { const r = await fetch('/api/me', { headers: { Authorization: 'Bearer ' + state.token } }); if (r.ok) { const d = await r.json(); if (d.me) { state.me = d.me; try { cacheMeNow(); } catch(e){} enterApp(); refreshMeSession(); } else { var _ju = null; try { var _p = String(state.token).split('.')[1]; var _j = JSON.parse(atob(_p.replace(/-/g,'+').replace(/_/g,'/'))); _ju = _j.sub || _j.username || null; } catch(ex){} state.me = state.me || { username: _ju || 'user', displayName: _ju || 'User' }; try { cacheMeNow(); } catch(e){} enterApp(); refreshMeSession(); } } else { var _ju2 = null; try { var _p2 = String(state.token).split('.')[1]; var _j2 = JSON.parse(atob(_p2.replace(/-/g,'+').replace(/_/g,'/'))); _ju2 = _j2.sub || _j2.username || null; } catch(ex){} state.me = state.me || { username: _ju2 || 'user', displayName: _ju2 || 'User' }; try { cacheMeNow(); } catch(e){} enterApp(); refreshMeSession(); } }
        catch (e) { console.error('init: /api/me failed'); var _ju3 = null; try { var _p3 = String(state.token).split('.')[1]; var _j3 = JSON.parse(atob(_p3.replace(/-/g,'+').replace(/_/g,'/'))); _ju3 = _j3.sub || _j3.username || null; } catch(ex){} state.me = state.me || { username: _ju3 || 'user', displayName: _ju3 || 'User' }; try { cacheMeNow(); } catch(ex){} enterApp(); refreshMeSession(); }
      }
    } else { showAuth(); }
    const requestNotifOnce = () => { if ('Notification' in window && Notification.permission === 'default') { Notification.requestPermission(); window.removeEventListener('click', requestNotifOnce, true); } };
    window.addEventListener('click', requestNotifOnce, true);
  } catch (e) {
    console.error('init crashed:', e);
    try { showAuth(); } catch (e2) { alert('URIDOX: خطا هنگام راه‌اندازی — ' + e.message); }
  }
})();
/* Minimal ID3v2 tag parser ? reads title/artist/cover from an ArrayBuffer.
   Returns { title, artist, cover (object URL or null) }. */
function parseID3(buffer) {
  const out = { title: '', artist: '', cover: null };
  try {
    const view = new DataView(buffer);
    if (view.getUint8(0) !== 0x49 || view.getUint8(1) !== 0x44 || view.getUint8(2) !== 0x33) return out;
    const major = view.getUint8(3);
    if (major < 2 || major > 4) return out;
    const flags = view.getUint8(5);
    const size = (view.getUint8(6) << 21) | (view.getUint8(7) << 14) | (view.getUint8(8) << 7) | view.getUint8(9);
    let pos = 10;
    if (flags & 0x40) pos += 10;
    const end = Math.min(pos + size, buffer.byteLength);
    while (pos < end) {
      let frameId, frameSize;
      if (major === 2) {
        frameId = String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2));
        frameSize = (view.getUint8(pos + 3) << 16) | (view.getUint8(pos + 4) << 8) | view.getUint8(pos + 5);
        pos += 6;
      } else {
        frameId = String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3));
        if (major === 4) {
          frameSize = (view.getUint8(pos + 4) << 21) | (view.getUint8(pos + 5) << 14) | (view.getUint8(pos + 6) << 7) | view.getUint8(pos + 7);
        } else {
          frameSize = (view.getUint8(pos + 4) << 24) | (view.getUint8(pos + 5) << 16) | (view.getUint8(pos + 6) << 8) | view.getUint8(pos + 7);
        }
        pos += 10;
      }
      if (!frameId || frameId.charCodeAt(0) === 0) break;
      if (pos + frameSize > end) break;
      const frameData = new Uint8Array(buffer, pos, frameSize);
      if (frameId === 'TIT2' || frameId === 'TT2') {
        out.title = decodeID3Text(frameData, major);
      } else if (frameId === 'TPE1' || frameId === 'TP1') {
        out.artist = decodeID3Text(frameData, major);
      } else if (frameId === 'APIC' || frameId === 'PIC') {
        let i = 0;
        const enc = frameData[i++];
        let mime = '';
        if (major === 2) {
          mime = String.fromCharCode(frameData[i], frameData[i + 1], frameData[i + 2]);
          i += 3;
          i++;
        } else {
          while (i < frameData.length && frameData[i] !== 0) mime += String.fromCharCode(frameData[i++]);
          i++;
          i++;
        }
        if (enc === 0 || enc === 3) { while (i < frameData.length && frameData[i] !== 0) i++; i++; }
        else { while (i < frameData.length - 1 && !(frameData[i] === 0 && frameData[i + 1] === 0)) i += 2; i += 2; }
        const imgData = frameData.slice(i);
        const blob = new Blob([imgData], { type: mime === 'JPG' ? 'image/jpeg' : mime === 'PNG' ? 'image/png' : (mime || 'image/jpeg') });
        out.cover = URL.createObjectURL(blob);
      }
      pos += frameSize;
    }
  } catch (e) {}
  return out;
}

function decodeID3Text(data, major) {
  if (!data || data.length < 2) return '';
  const enc = data[0];
  const bytes = data.slice(1);
  if (enc === 0) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) { if (bytes[i] === 0) break; s += String.fromCharCode(bytes[i]); }
    return s.trim();
  }
  if (enc === 1 || enc === 2) {
    const le = enc === 1;
    let s = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = le ? (bytes[i] | (bytes[i + 1] << 8)) : ((bytes[i] << 8) | bytes[i + 1]);
      if (code === 0) break;
      s += String.fromCharCode(code);
    }
    return s.trim();
  }
  if (enc === 3) {
    try { return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim(); } catch (e) { return ''; }
  }
  return '';
}
/* ---------------------------------------------------------------------------
   LIGHTBOX ? custom image/video viewer
   --------------------------------------------------------------------------- */
let _lb = null; /* current lightbox instance */
function openLightbox(items, startIndex, opts) {
  opts = opts || {};
  try { if (typeof exitSelectMode === 'function') exitSelectMode(); } catch (e) {}
  if (!items || !items.length) return;
  if (_lb) _lb.close();
  let idx = Math.max(0, Math.min(startIndex || 0, items.length - 1));
  const v = document.createElement('div'); v.className = 'lightbox';
  v.innerHTML = ''
    + '<div class="lightbox-header">'
    + '  <button class="lb-close" aria-label="بستن">' + ic('x') + '</button>'
    + '  <div class="lb-who"><span class="lb-av" aria-hidden="true"></span><div class="lb-who-txt"><div class="lb-sender">' + esc(opts.sender || '') + '</div><div class="lb-date">' + esc(opts.date || '') + '</div></div></div>'
    + '  <div class="lb-head-actions">'
    + '    <button data-act="zoomin" aria-label="بزرگ‌نمایی">' + ic('zoom-in') + '</button>'
    + '    <button data-act="rotate" aria-label="چرخش">' + ic('rotate-cw') + '</button>'
    + '    <button data-act="download" aria-label="دانلود">' + ic('download') + '</button>'
    + '    <button data-act="copy" aria-label="کپی">' + ic('copy') + '</button>'
    + '    <button data-act="forward" aria-label="هدایت">' + ic('forward') + '</button>'
    + '    <button data-act="edit" aria-label="ویرایش">' + ic('edit-2') + '</button>'
    + '    <button data-act="delete" aria-label="حذف">' + ic('trash-2') + '</button>'
    + '  </div>'
    + '</div>'
    + '<div class="lightbox-stage">'
    + '  <div class="lightbox-placeholder"></div>'
    + '  <img class="lightbox-img" draggable="false" alt="">'
    + '</div>'
    + '<div class="lightbox-bottom">'
    + '  <div class="lightbox-zoom">'
    + '    <button data-zoom="out" aria-label="کوچک‌نمایی">' + ic('zoom-out') + '</button>'
    + '    <input class="lb-zoom-range" type="range" min="1" max="4" step="0.05" value="1" aria-label="بزرگ‌نمایی">'
    + '    <button data-zoom="in" aria-label="بزرگ‌نمایی">' + ic('zoom-in') + '</button>'
    + '  </div>'
    + '  <div class="lightbox-caption" hidden></div>'
    + '  <div class="lightbox-thumbs"></div>'
    + '  <div class="lb-meta"><span class="lb-counter"></span><span class="lb-meta-sep">•</span><span class="lb-date-inline"></span></div>'
    + '</div>';
  document.body.appendChild(v); luc(); applyIcons(v);
  vxOverlayOpen();
  try { v.querySelector('.lb-close').focus({ preventScroll: true }); } catch (e) {}

  const img = v.querySelector('.lightbox-img');
  const placeholder = v.querySelector('.lightbox-placeholder');
  const counter = v.querySelector('.lb-counter');
  const caption = v.querySelector('.lightbox-caption');
  const thumbs = v.querySelector('.lightbox-thumbs');
  const stage = v.querySelector('.lightbox-stage');

  /* State */
  let scale = 1, tx = 0, ty = 0, rotation = 0;
  let isDragging = false, dragStartX = 0, dragStartY = 0, dragTx = 0, dragTy = 0;
  let lastTap = 0, lastPinchDist = 0;
  let inertia = { vx: 0, vy: 0, raf: null };
  const zoomRange = v.querySelector('.lb-zoom-range');

  function applyTransform() {
    img.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) rotate(' + rotation + 'deg) scale(' + scale + ')';
    img.classList.toggle('zoomed', scale > 1.05);
    if (zoomRange && Math.abs(Number(zoomRange.value) - scale) > 0.04) zoomRange.value = String(Math.max(1, Math.min(4, scale)));
  }

  function resetZoom() {
    scale = 1; tx = 0; ty = 0; applyTransform();
  }

  function mediaSrcFor(u) {
    if (!u) return Promise.resolve('');
    const cached = __memCache.get(u);
    if (cached) return Promise.resolve(cached);
    if (u.indexOf('/uploads/') === 0) {
      return vxIdbGet(u).then((b) => { try { return b ? URL.createObjectURL(b) : u; } catch (e) { return u; } }).catch(() => u);
    }
    return Promise.resolve(u);
  }

  let loadSeq = 0;
  function loadItem(i) {
    idx = i;
    const item = items[idx];
    if (!item) return;
    const seq = ++loadSeq;
    rotation = 0;
    resetZoom();
    img.style.opacity = '0';
    placeholder.style.opacity = '.6';
    const src = item.url || item.src || '';
    /* broken image retry */
    img.onerror = () => {
      img.style.display = 'none';
      const broken = document.createElement('div');
      broken.className = 'lightbox-broken';
      broken.innerHTML = '<span>تصویر بارگذاری نشد</span><button>تلاش دوباره</button>';
      broken.querySelector('button').onclick = () => { broken.remove(); img.style.display = ''; img.src = src + (src.includes('?') ? '&' : '?') + '_r=' + Date.now(); };
      stage.appendChild(broken);
    };
    img.onload = () => {
      img.style.opacity = '1';
      placeholder.style.opacity = '0';
      const broken = stage.querySelector('.lightbox-broken');
      if (broken) broken.remove();
    };
    mediaSrcFor(src).then((realSrc) => {
      if (seq !== loadSeq) return;
      img.style.display = '';
      img.src = realSrc;
    });
    counter.textContent = faDigits(idx + 1) + ' از ' + faDigits(items.length);
    counter.hidden = items.length < 2;
    const dateInline = v.querySelector('.lb-date-inline');
    const metaWrap = v.querySelector('.lb-meta');
    const metaDate = item.date || opts.date || '';
    if (dateInline) dateInline.textContent = metaDate;
    if (metaWrap) metaWrap.hidden = items.length < 2 && !metaDate;
    const metaSep = v.querySelector('.lb-meta-sep');
    if (metaSep) metaSep.hidden = items.length < 2 || !metaDate;
    /* caption — only when the message really has one */
    const capText = item.caption || '';
    caption.textContent = capText;
    caption.hidden = !capText;
    v.classList.toggle('has-caption', !!capText);
    /* album thumbs — only for a real album (same message, multiple photos) */
    const group = items.filter((it) => it.msgId != null && it.msgId === item.msgId);
    const hasThumbs = group.length > 1 && items.length > 1;
    thumbs.hidden = !hasThumbs;
    v.classList.toggle('has-thumbs', hasThumbs);
    if (hasThumbs) {
      const groupKey = String(item.msgId);
      if (thumbs.dataset.group !== groupKey) {
        thumbs.dataset.group = groupKey;
        thumbs.innerHTML = group.map((it) => {
          const gi = items.indexOf(it);
          return '<button class="lightbox-thumb' + (gi === idx ? ' active' : '') + '" data-idx="' + gi + '"><img src="' + esc(it.thumb || it.url || it.src || '') + '" alt="" loading="lazy"></button>';
        }).join('');
        thumbs.querySelectorAll('.lightbox-thumb').forEach((t) => {
          t.onclick = (e) => { e.stopPropagation(); loadItem(Number(t.dataset.idx)); };
        });
      }
      thumbs.querySelectorAll('.lightbox-thumb').forEach((t, ti) => t.classList.toggle('active', Number(t.dataset.idx) === idx));
      const activeThumb = thumbs.querySelector('.lightbox-thumb.active');
      if (activeThumb) activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    } else {
      thumbs.innerHTML = '';
      thumbs.dataset.group = '';
    }
    /* preload neighbors */
    preloadNeighbors(idx);
    /* header: sender avatar + full date */
    const dateEl = v.querySelector('.lb-date');
    const senderEl = v.querySelector('.lb-sender');
    const senderName = item.sender || opts.sender || '';
    if (dateEl) dateEl.textContent = item.date || opts.date || '';
    if (senderEl) senderEl.textContent = senderName;
    const av = v.querySelector('.lb-av');
    if (av) {
      av.textContent = senderName ? senderName.trim().charAt(0) : '';
      if (item.avatar) {
        av.style.backgroundImage = 'url("' + String(item.avatar).replace(/"/g, '%22') + '")';
        av.classList.add('has-img');
      } else {
        av.style.backgroundImage = '';
        av.classList.remove('has-img');
      }
    }
  }

  function preloadNeighbors(i) {
    for (const di of [-1, 1]) {
      const ni = i + di;
      if (ni < 0 || ni >= items.length) continue;
      const it = items[ni];
      if (!it) continue;
      const img = new Image();
      img.src = it.url || it.src || '';
    }
  }

  /* Thumbnails are built per album inside loadItem(); nothing global here. */

  function go(delta) {
    const ni = idx + delta;
    if (ni < 0 || ni >= items.length) return;
    loadItem(ni);
  }

  /* Close */
  let closed = false;
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const close = () => {
    if (closed) return; closed = true;
    if (inertia.raf) cancelAnimationFrame(inertia.raf);
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('mousemove', onWinMove);
    window.removeEventListener('mouseup', onWinUp);
    v.remove(); vxOverlayClose(); _lb = null;
  };
  v._vxClose = close;
  v.querySelector('.lb-close').onclick = (e) => { e.stopPropagation(); close(); };

  /* Keyboard */
  const onKey = (e) => {
    if (closed) return;
    if (e.key === 'Escape') { close(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { go(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === '+' || e.key === '=') { scale = Math.min(4, scale * 1.25); applyTransform(); }
    else if (e.key === '-') { scale = Math.max(1, scale / 1.25); if (scale <= 1) resetZoom(); applyTransform(); }
    else if (e.key === '0') { resetZoom(); }
    else if (e.key === 'f' || e.key === 'F') { if (v.requestFullscreen) v.requestFullscreen().catch(() => {}); else if (document.exitFullscreen && document.fullscreenElement) document.exitFullscreen(); }
    else if (e.key === ' ') { e.preventDefault(); /* space: reserved for video play/pause */ }
    else if (e.key === 'Tab') {
      const focusables = Array.from(v.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')).filter(el => !el.disabled);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener('keydown', onKey);

  /* Wheel zoom */
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.15 : 0.87;
    scale = Math.max(1, Math.min(4, scale * delta));
    if (scale <= 1) resetZoom();
    applyTransform();
  }, { passive: false });

  /* Double-tap zoom */
  img.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (scale > 1.05) resetZoom();
    else { scale = 2.5; applyTransform(); }
  });

  /* Pinch zoom */
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      lastPinchDist = Math.hypot(dx, dy);
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTap < 300) {
        /* double tap */
        if (scale > 1.05) resetZoom(); else { scale = 2.5; applyTransform(); }
        lastTap = 0;
      } else {
        lastTap = now;
        isDragging = true;
        dragStartX = e.touches[0].clientX;
        dragStartY = e.touches[0].clientY;
        dragTx = tx; dragTy = ty;
        img.classList.add('dragging');
      }
    }
  }, { passive: false });

  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (lastPinchDist > 0) {
        const ratio = dist / lastPinchDist;
        scale = Math.max(1, Math.min(4, scale * ratio));
        applyTransform();
      }
      lastPinchDist = dist;
    } else if (e.touches.length === 1 && isDragging) {
      e.preventDefault();
      const dx = e.touches[0].clientX - dragStartX;
      const dy = e.touches[0].clientY - dragStartY;
      tx = dragTx + dx; ty = dragTy + dy;
      applyTransform();
    }
  }, { passive: false });

  stage.addEventListener('touchend', (e) => {
    if (e.touches.length === 0) {
      isDragging = false;
      img.classList.remove('dragging');
      lastPinchDist = 0;
      if (scale <= 1.05) resetZoom();
    }
  });

  /* Mouse drag */
  img.addEventListener('mousedown', (e) => {
    if (scale <= 1.05) return;
    e.preventDefault();
    isDragging = true;
    dragStartX = e.clientX; dragStartY = e.clientY;
    dragTx = tx; dragTy = ty;
    img.classList.add('dragging');
  });
  function onWinMove(e) {
    if (!isDragging) return;
    tx = dragTx + (e.clientX - dragStartX);
    ty = dragTy + (e.clientY - dragStartY);
    applyTransform();
  }
  function onWinUp() {
    if (isDragging) { isDragging = false; img.classList.remove('dragging'); }
  }
  window.addEventListener('mousemove', onWinMove);
  window.addEventListener('mouseup', onWinUp);

  /* Swipe for navigation (horizontal) and close (vertical) */
  let swipeStartX = 0, swipeStartY = 0, swiping = false;
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    swipeStartX = e.touches[0].clientX;
    swipeStartY = e.touches[0].clientY;
    swiping = true;
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!swiping) return;
    swiping = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStartX;
    const dy = t.clientY - swipeStartY;
    if (scale <= 1.05) {
      if (Math.abs(dx) > 60 && Math.abs(dy) < 40) {
        go(dx < 0 ? 1 : -1);
      } else if (dy > 100 && Math.abs(dx) < 40) {
        close();
      }
    }
  });

  /* Actions — Telegram media viewer topbar: edit, delete, forward, copy,
     download, rotate, zoom-in, close. */
  const act = (name) => v.querySelector('[data-act="' + name + '"]');
  const on = (name, fn) => { const el = act(name); if (el) el.onclick = fn; };
  const itemMsg = () => {
    try {
      const it = items[idx] || {};
      const r = state.rooms[state.room];
      return ((r && r.messages) || []).find((m) => m && m.id === it.msgId) || null;
    } catch (e) { return null; }
  };
  on('download', (e) => {
    e.stopPropagation();
    const it = items[idx] || {};
    const a = document.createElement('a');
    a.href = it.url || img.src;
    a.download = it.name || 'image';
    a.click();
  });
  on('copy', (e) => {
    e.stopPropagation();
    if (navigator.clipboard && navigator.clipboard.write) {
      fetch(img.src).then((r) => r.blob()).then((b) => navigator.clipboard.write([new ClipboardItem({ [b.type]: b })])).catch(() => toast('کپی انجام نشد'));
    } else toast('کپی در دسترس نیست');
  });
  on('share', (e) => {
    e.stopPropagation();
    const it = items[idx] || {};
    if (navigator.share) navigator.share({ title: it.name || '', url: it.url || img.src }).catch(() => {});
    else toast('اشتراک‌گذاری پشتیبانی نمی‌شود');
  });
  on('reply', (e) => {
    e.stopPropagation();
    const mm = itemMsg();
    if (!mm) { toast('پیام در دسترس نیست'); return; }
    close();
    setReply(mm);
    const inp = $('composer-input'); if (inp) { try { inp.focus(); } catch (err) {} }
  });
  on('forward', (e) => {
    e.stopPropagation();
    const mm = itemMsg();
    if (!mm) { toast('پیام در دسترس نیست'); return; }
    close();
    openForward(mm.id);
  });
  on('show-in-chat', (e) => {
    e.stopPropagation();
    const mm = itemMsg();
    if (!mm) { toast('پیام در دسترس نیست'); return; }
    close();
    jumpToMsg(mm.id);
  });
  on('edit', (e) => {
    e.stopPropagation();
    const it = items[idx] || {};
    close();
    editReceivedImage(it.url || img.src, it.name || 'image.jpg');
  });
  on('delete', async (e) => {
    e.stopPropagation();
    const mm = itemMsg();
    if (!mm) { toast('پیام در دسترس نیست'); return; }
    close();
    const scope = await askDeleteScope('حذف تصویر؟');
    if (scope) sendDeleteMsg(mm.id, scope.forEveryone);
  });
  on('rotate', (e) => {
    e.stopPropagation();
    rotation = (rotation + 90) % 360;
    applyTransform();
  });
  on('zoomin', (e) => {
    e.stopPropagation();
    if (scale > 3.5) { resetZoom(); return; }
    scale = Math.min(4, scale * 1.5);
    applyTransform();
  });
  v.querySelectorAll('[data-zoom]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      if (b.dataset.zoom === 'in') scale = Math.min(4, scale * 1.5);
      else scale = Math.max(1, scale / 1.5);
      if (scale <= 1) resetZoom(); else applyTransform();
    };
  });
  if (zoomRange) {
    zoomRange.addEventListener('input', () => { scale = Number(zoomRange.value) || 1; applyTransform(); });
    zoomRange.addEventListener('click', (e) => e.stopPropagation());
  }

  /* Cleanup */
  v._vxClose = close;

  /* Initial load */
  loadItem(idx);
  _lb = { close, loadItem, items, idx: () => idx };

  return v;
}

/* Override openViewer for images to use lightbox */
function openViewer(src, kind, origUrl, meta) {
  if (kind === 'video') return openVideoPlayer(src, origUrl, meta || mediaMetaFor(origUrl || src));
  const target = origUrl || src;
  const metaInfo = meta || mediaMetaFor(target);
  let items = [];
  try { items = chatImageItems(); } catch (e) { items = []; }
  const norm = (u) => { try { return new URL(u, location.href).pathname; } catch (e) { return u; } };
  const key = norm(target);
  let idx = items.findIndex((it) => norm(it.url) === key);
  if (idx < 0) {
    items = [{
      url: src || target,
      src: target,
      name: metaInfo.name || 'تصویر',
      caption: metaInfo.caption || '',
      sender: metaInfo.sender || '',
      date: metaInfo.date || '',
      avatar: metaInfo.avatar || '',
      msgId: metaInfo.msgId
    }];
    idx = 0;
  } else if (items[idx] && !items[idx].avatar && metaInfo.avatar) {
    items[idx].avatar = metaInfo.avatar;
  }
  const current = items[idx] || {};
  return openLightbox(items, idx, { sender: current.sender || metaInfo.sender || '', date: current.date || metaInfo.date || '' });
}
/* openVideoTools — Telegram-style "Send media" sheet for a single video. */
function openVideoTools(file, opts) {
  opts = opts || {};
  const pop = veOpenModal('ارسال ویدیو');
  pop.classList.add('ve-wide');
  const body = pop.querySelector('.ve-body');
  const foot = pop.querySelector('.ve-foot');
  const url = URL.createObjectURL(file);
  const preview = document.createElement('video');
  preview.muted = true; preview.playsInline = true; preview.controls = false;
  preview.src = url;
  preview.className = 've-preview';
  preview.style.objectFit = 'contain';
  body.appendChild(preview);

  let meta = null, start = 0, end = 0, duration = 0, width = 0, height = 0;
  preview.onloadedmetadata = () => {
    meta = { dur: preview.duration };
    duration = preview.duration;
    width = preview.videoWidth;
    height = preview.videoHeight;
    start = 0; end = duration;
    if (endEl) endEl.max = duration;
    if (startEl) startEl.max = duration;
    syncRanges();
  };

  const startEl = document.createElement('input');
  startEl.type = 'range'; startEl.min = 0; startEl.step = 0.05; startEl.value = 0;
  const endEl = document.createElement('input');
  endEl.type = 'range'; endEl.min = 0; endEl.step = 0.05; endEl.value = 0;
  const syncRanges = () => {
    if (!meta) return;
    const t = document.createElement('div');
    t.className = 've-timebar-label';
    t.textContent = fmtTime(start) + ' — ' + fmtTime(end) + '  (' + (end - start).toFixed(1) + 's)';
    const old = body.querySelector('.ve-timebar-label');
    if (old) old.replaceWith(t);
  };
  const onStart = () => { start = Number(startEl.value); if (start >= end - 0.1) { start = Math.max(0, end - 0.1); startEl.value = start; } syncRanges(); try { preview.currentTime = start; } catch (e) {} };
  const onEnd = () => { end = Number(endEl.value); if (end <= start + 0.1) { end = Math.min(meta ? meta.dur : end, start + 0.1); endEl.value = end; } syncRanges(); };
  startEl.addEventListener('input', onStart);
  endEl.addEventListener('input', onEnd);

  const trimRow = document.createElement('div');
  trimRow.className = 've-trim-row';
  trimRow.style.cssText = 'display:flex;gap:8px;margin-top:8px;';
  trimRow.appendChild(startEl);
  trimRow.appendChild(endEl);
  body.appendChild(trimRow);

  const muteRow = document.createElement('label');
  muteRow.className = 'settings-row';
  muteRow.innerHTML = '<span>بی‌صدا</span><input type="checkbox" id="vt-mute">';
  body.appendChild(muteRow);
  const muteCb = muteRow.querySelector('#vt-mute');

  const asFileRow = document.createElement('label');
  asFileRow.className = 'settings-row';
  asFileRow.innerHTML = '<span>ارسال به‌صورت فایل (بدون فشرده‌سازی)</span><input type="checkbox" id="vt-asfile">';
  body.appendChild(asFileRow);
  const asFileCb = asFileRow.querySelector('#vt-asfile');

  const qualRow = document.createElement('div');
  qualRow.className = 'settings-row';
  qualRow.innerHTML = '<span>کیفیت</span><select id="vt-quality" class="inp"><option value="original">اصلی</option><option value="high">بالا</option><option value="medium">متوسط</option><option value="low">پایین</option></select>';
  body.appendChild(qualRow);
  const qualSel = qualRow.querySelector('#vt-quality');

  const captionRow = document.createElement('div');
  captionRow.className = 'settings-row';
  captionRow.innerHTML = '<span>کپشن</span><input type="text" id="vt-caption" class="inp" placeholder="کپشن (اختیاری)" style="max-width:200px">';
  body.appendChild(captionRow);
  const captionInp = captionRow.querySelector('#vt-caption');

  const spoilerRow = document.createElement('label');
  spoilerRow.className = 'settings-row';
  spoilerRow.innerHTML = '<span>اسپویلر</span><input type="checkbox" id="vt-spoiler">';
  body.appendChild(spoilerRow);
  const spoilerCb = spoilerRow.querySelector('#vt-spoiler');

  const silentRow = document.createElement('label');
  silentRow.className = 'settings-row';
  silentRow.innerHTML = '<span>ارسال بی‌صدا</span><input type="checkbox" id="vt-silent">';
  body.appendChild(silentRow);
  const silentCb = silentRow.querySelector('#vt-silent');

  const sendBtn = document.createElement('button');
  sendBtn.type = 'button'; sendBtn.className = 'btn primary';
  sendBtn.innerHTML = ic('send') + ' ارسال';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button'; cancelBtn.className = 'btn ghost';
  cancelBtn.textContent = 'انصراف';
  foot.appendChild(sendBtn); foot.appendChild(cancelBtn);
  applyIcons(pop);

  let closed = false;
  function close() { if (closed) return; closed = true; URL.revokeObjectURL(url); pop.remove(); }
  cancelBtn.onclick = close;
  pop.addEventListener('mousedown', (e) => { if (e.target === pop) close(); });

  sendBtn.onclick = async () => {
    sendBtn.disabled = true;
    sendBtn.textContent = 'در حال ارسال…';
    try {
      const asFile = asFileCb.checked;
      const quality = qualSel.value;
      const caption = captionInp.value.trim();
      const spoiler = spoilerCb.checked;
      const silent = silentCb.checked;
      const muted = muteCb.checked;

      let poster = null;
      try {
        const c = document.createElement('canvas');
        c.width = width || 320; c.height = height || 240;
        const ctx = c.getContext('2d');
        preview.currentTime = start || 0;
        await new Promise((res) => { preview.onseeked = () => res(); });
        ctx.drawImage(preview, 0, 0, c.width, c.height);
        poster = c.toDataURL('image/jpeg', 0.7);
      } catch (e) {}

      close();
      if (asFile) {
        sendFileMessage(file, file.name || 'video');
      } else {
        const fd = new FormData();
        fd.append('file', file, file.name || 'video.mp4');
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/upload');
        if (state.token) xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            /* progress via upload manager */
          }
        };
        xhr.onload = () => {
          try {
            const d = JSON.parse(xhr.responseText);
            if (!d.url) { toast(d.error || 'ارسال ویدیو نشد'); return; }
            doSend({
              kind: 'video',
              src: d.url,
              poster: poster,
              duration: duration,
              width: width,
              height: height,
              size: file.size,
              caption: caption,
              spoiler: spoiler,
              silent: silent,
              muted: muted,
              quality: quality,
              content: caption || ''
            });
          } catch (e) { toast('خطا در ارسال ویدیو'); }
        };
        xhr.onerror = () => toast('خطا در ارسال ویدیو');
        xhr.send(fd);
      }
    } catch (e) {
      toast('خطا: ' + (e && e.message));
      sendBtn.disabled = false;
      sendBtn.innerHTML = ic('send') + ' ارسال';
    }
  };
}

function fmtTime(s) {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

function veRange2(min, max, val, label) {
  const wrap = document.createElement('div');
  wrap.className = 'settings-row';
  wrap.innerHTML = '<span>' + esc(label) + '</span><input type="range" min="' + min + '" max="' + max + '" step="0.01" value="' + val + '" style="flex:1">';
  return wrap;
}

/* ══════════════════════════════════════════════════════════════════════════════════
   Voice Calls — LiveKit integration
   ════════════════════════════════════════════════════════════════════════ */

const CALL = {
  wsUrl: null,
  _ending: false,
  peerJoined: false,
  peerWaitTimer: null,
  lastConnect: null,
  active: false,
  room: null,
  peer: null,        // counterpart username
  isCaller: false,
  startTime: null,
  timerInterval: null,
  lc: null,          // LiveKit Room instance
  token: null,
  phase: 'idle', connecting: false, connectSeq: 0, pendingEnd: false, pendingDisconnect: null,
  iceServers: [], forceRelay: false,
};
let LIVEKIT_ENABLED = false; // مقداردهی اولیه از سرور در initCalls()

/* ---------- call state helpers ---------- */
function callSetActive(v) { CALL.active = !!v; $('call-active').classList.toggle('hidden', !v); $('call-incoming').classList.add('hidden'); }
function callSetIncoming(v) { $('call-incoming').classList.toggle('hidden', !v); $('call-active').classList.add('hidden'); }
function callTimer() {
  if (!CALL.startTime) return;
  const ms = Date.now() - CALL.startTime;
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
  $('call-timer').textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function callStartTimer() { CALL.startTime = Date.now(); if (CALL.timerInterval) clearInterval(CALL.timerInterval); CALL.timerInterval = setInterval(callTimer, 1000); callTimer(); }
function callStopTimer() { if (CALL.timerInterval) { clearInterval(CALL.timerInterval); CALL.timerInterval = null; } CALL.startTime = null; $('call-timer').textContent = '00:00'; $('call-minibar-timer').textContent = '00:00'; }

function showMinibar(v) {
  const mb = $('call-minibar');
  if (!v) { mb.classList.add('hidden'); return; }
  if (!CALL.active) return;
  mb.classList.remove('hidden');
  $('call-minibar-name').textContent = CALL.peer || '…';
  $('call-minibar-avatar').textContent = (CALL.peer || '…').slice(0, 1).toUpperCase();
  // update timer every second while minibar visible
  if (CALL.timerInterval) callTimer();
}

function setSpeaking(identity, speaking) {
  const dot = $('call-active-speaking');
  const ind = $('call-speaking-indicator');
  const indName = $('call-speaking-name');
  if (!dot || !ind) return;
  if (speaking) {
    dot.classList.add('active');
    ind.classList.add('visible');
    indName.textContent = identity || 'ician…';
  } else {
    dot.classList.remove('active');
    ind.classList.remove('visible');
  }
}

/* ---------- UI wiring ---------- */
/* Capacitor native check */
function isNativeCapacitor() {
  return window.Capacitor && typeof window.Capacitor.isNative === 'function' && window.Capacitor.isNative();
}

function initCallUI() {
  const btn = $('conv-call');
  if (!btn) return;
  btn.onclick = (e) => { e.stopPropagation(); try { if (!state.room) { toast('اول یک گفتگو را باز کنید'); return; } if (CALL.active) { endCall(); } else { startCallFromRoom(); } } catch (err) { toast('خطا در دکمه تماس: ' + (err && err.message)); } };

  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('#call-accept, #call-decline, #call-toggle-mic, #call-toggle-speaker') : null;
    if (!t) return;
    e.stopPropagation(); e.preventDefault();
    try {
      if (t.id === 'call-accept' && typeof acceptCall === 'function') acceptCall();
      else if (t.id === 'call-decline' && typeof declineCall === 'function') declineCall();
      else if (t.id === 'call-toggle-mic' && typeof toggleMic === 'function') toggleMic();
      else if (t.id === 'call-toggle-speaker' && typeof toggleSpeaker === 'function') toggleSpeaker();
    } catch (ex) {}
  }, true);
  // Delegated: the call overlay markup sits AFTER app.js in the document, so direct
  // getElementById binding at load time found nothing and the ختم button was dead.
  document.addEventListener('click', function(e){
    var b = e.target && e.target.closest && e.target.closest('#call-hangup, #call-hangup-outgoing, #call-hangup-incoming');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    try { if (typeof endCall === 'function') endCall(); } catch(ex) {}
  }, true);
  // mic/speaker are handled by the delegated listener above (call markup loads after app.js).

  /* Hide speaker button on web (no native AudioManager) */
  const speakerBtn = $('call-toggle-speaker');
  if (speakerBtn && !isNativeCapacitor()) {
    speakerBtn.style.display = 'none';
  }

  /* close overlays on backdrop click */
  document.querySelectorAll('.call-overlay').forEach((el) => {
    el.addEventListener('click', (ev) => { if (ev.target === el) { if (CALL.active) endCall(); else declineCall(); } });
  });
}

/* ---------- start a call from current room ---------- */
async function startCallFromRoom() {
  try {
    if (!state.room || !state.me) { toast('ابتدا وارد حساب شوید'); return; }
    // determine peer for DM
    let peer = null;
    if (state.room && state.room.startsWith('dm:')) {
      const parts = state.room.slice(3).split('|');
      peer = parts.find((p) => p !== state.me.username);
    } else {
      toast('تماس صوتی فقط در چت‌های دو نفره امکان‌پذیر است'); return;
    }
    if (!peer) { toast('کاربر 반면 یافت نشد'); return; }
    await startCall(peer, state.room);
  } catch (e) { toast('خطا در شروع تماس: ' + (e && e.message)); }
}

async function startCall(peer, room) {
  try {
    if (!LIVEKIT_ENABLED) {
      toast('کلید LiveKit تنظیم نشده است. در تنظیمات سرور (Render) متغیرهای LIVEKIT_API_KEY و LIVEKIT_API_SECRET و LIVEKIT_WS_URL را تنظیم کنید.');
      return;
    }
    if (CALL.active || (CALL.phase && CALL.phase !== 'idle')) { toast('یک تماس در حال اجرا است'); return; }
    if (!callRateOkUI()) { toast('کمی آرامتر، دوباره سعی کنید'); return; }
    callPhase('requesting-token');

    // Ask for microphone permission up-front on web so a denial shows a clear
    // Persian message instead of the LiveKit connect silently failing.
    if (!isNativeCapacitor() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        toast(denied
          ? 'دسترسی به میکروفون رد شد. برای تماس، از تنظیمات مرورگر اجازهٔ میکروفون را فعال کنید.'
          : 'میکروفون در دسترس نیست. اتصال دستگاه یا مجوز مرورگر را بررسی کنید.');
        return;
      }
    }
    // Request microphone permission at first call time (native only)
    if (isNativeCapacitor() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CallPlugin) {
      try {
        const perm = await window.Capacitor.Plugins.CallPlugin.requestMicrophonePermission();
        if (!perm.granted) {
          toast('دسترسی به میکروفون رد شد. تماس نمی‌تواند شروع شود.');
          return;
        }
        // Start foreground service for ongoing call
        await window.Capacitor.Plugins.CallPlugin.startForegroundService();
      } catch (e) { /* plugin may not be registered yet */ }
    }

    // request token from server
    let r;
    try {
      r = await api('/api/calls/token', { method: 'POST', body: JSON.stringify({ room, other: peer }) });
    } catch (e) {
      toast('سرور در دسترس نیست. لطفاً ارتباط اینترنت را بررسی کنید.');
      return;
    }
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      if (r.status === 503) toast('سرویس تماس (LiveKit) فعال نیست. با پشتیبانی تماس بگیرید.');
      else if (r.status === 401) toast('ورود نامعتبر است. دوباره وارد شوید.');
      else if (r.status === 403) toast(d.error || 'این کاربر تماس را محدود کرده است');
      else if (r.status === 429) toast(d.error || 'تماس زیاد — کمی صبر کن');
      else toast(d.error || 'خطا در شروع تماس');
      return;
    }
    const d = await r.json();
    CALL.token = d.token;
    CALL.wsUrl = d.wsUrl || d.url || d.livekitUrl || '';
    CALL.room = room;
    CALL.peer = peer;
    CALL.isCaller = true;
    CALL.active = true;

    // show outgoing call UI (we treat it as "calling" until accepted)
    showCallingUI(peer);

    // send invite via WS
    if (state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'call:invite', room, other: peer }));
    }

    // connect to LiveKit
    await connectLiveKit(room, d.token, CALL.wsUrl);

  } catch (e) { toast('خطا در تماس: ' + (e && e.message || 'خطای نامشخص')); endCall(); }
}

/* ---------- incoming call UI ---------- */
function showIncomingCall(room, from, fromName) {
  try {
    if (CALL.active) { endCall(); }
    CALL.room = room;
    CALL.peer = from;
    CALL.isCaller = false;
    CALL.active = true;
    $('call-outgoing').classList.add('hidden');
    $('call-active').classList.add('hidden');
    $('call-incoming-name').textContent = fromName || from;
    $('call-incoming-sub').textContent = 'تماس صوتی ورودی';
    $('call-incoming-avatar').textContent = (fromName || from).slice(0, 1).toUpperCase();
    $('call-incoming').querySelector('.call-ripple').classList.add('incoming');

    // show accept/decline side by side
    const actions = $('call-incoming').querySelector('.call-actions-row');
    actions.innerHTML = `
      <button class="call-btn call-decline" id="call-decline" aria-label="رد"><i data-lucide="phone-off" class="icon"></i><span>رد</span></button>
      <button class="call-btn call-accept" id="call-accept" aria-label="پذیرش"><i data-lucide="phone" class="icon"></i><span>پذیرش</span></button>
    `;
    applyIcons($('call-incoming'));
    $('call-decline').onclick = (e) => { e.stopPropagation(); declineCall(); };
    try { var ca2 = document.getElementById('call-accept'); if(!ca2 && typeof $==='function'){ try{ca2=$('call-accept');}catch(e){} } if(ca2){ ca2.onclick = function(e){ e.stopPropagation(); try{ if(typeof acceptCall==='function') acceptCall(); }catch(ex){} }; } else { console.warn('initCallUI: missing call-accept'); } } catch(ex){ console.warn(ex); }

    callSetIncoming(false);
    $('call-incoming').classList.remove('hidden');

    // play ringtone via Web Audio
    try {
      if (typeof startCallRingtone === 'function') {
        startCallRingtone(true);
        CALL._ring = { stop: function(){ try{ stopCallRingtone(); }catch(e){} } };
      }
    } catch (e) {}
  } catch (e) { toast('خطا در نمایش تماس ورودی: ' + (e && e.message)); }
}

function showCallingUI(peer) {
  try {
    // switch to outgoing overlay
    $('call-incoming').classList.add('hidden');
    $('call-outgoing').classList.remove('hidden');
    $('call-outgoing-name').textContent = 'در حال تماس با ' + (peer || '…');
    $('call-outgoing-sub').textContent = 'در انتظار پذیرش…';
    $('call-outgoing-avatar').textContent = (peer || '…').slice(0, 1).toUpperCase();

    // play calltone via Web Audio
    try {
      if (typeof startCallRingtone === 'function') {
        startCallRingtone(false);
      }
    } catch (e) {}

    const hangupBtn = $('call-hangup-outgoing');
    hangupBtn.onclick = (e) => { e.stopPropagation(); endCall(); };
    callSetIncoming(false); // hides both overlays, then we show outgoing manually
    $('call-outgoing').classList.remove('hidden');
  } catch (e) { toast('خطا در نمایش تماس خروجی: ' + (e && e.message)); }
}

function acceptCall() {
  try {
    if (!CALL.active || CALL.isCaller || (CALL.phase && CALL.phase !== 'idle')) return;
    callPhase('requesting-token');
    if (state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'call:accept', room: CALL.room, other: CALL.peer }));
    }
    // stop ringtone
    try { if (CALL._ring) { if (CALL._ring.pause) CALL._ring.pause(); if (CALL._ring.remove) CALL._ring.remove(); if (CALL._ring.stop) CALL._ring.stop(); CALL._ring = null; } } catch (e) {}
    try { if (typeof stopCallRingtone === 'function') stopCallRingtone(); } catch (e) {}

    callSetIncoming(false);
    callSetActive(true);
    $('call-active-name').textContent = $('call-incoming-name').textContent;
    $('call-active-avatar').textContent = $('call-incoming-avatar').textContent;
    $('call-active-sub').textContent = 'تماس صوتی';
    callStartTimer();
    showMinibar(true);
    // Start foreground service on native
    if (isNativeCapacitor() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CallPlugin) {
      try { window.Capacitor.Plugins.CallPlugin.startForegroundService(); } catch (e) {}
    }
    // connect to LiveKit
    getMyTokenAndConnect(CALL.room);
  } catch (e) { toast('خطا در پذیرش تماس: ' + (e && e.message)); endCall(); }
}

function declineCall() {
  try {
    if (!CALL.active || CALL.isCaller) return;
    if (state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'call:decline', room: CALL.room, other: CALL.peer }));
    }
    endCall();
    // log declined call
    try { api('/api/calls/log', { method: 'POST', body: JSON.stringify({ room: CALL.room, caller: CALL.peer, callee: state.me.username, status: 'declined' }) }); } catch (e) {}
  } catch (e) { toast('خطا در رد تماس: ' + (e && e.message)); endCall(); }
}

function endCall() {
  if (CALL._ending) return;
  CALL._ending = true;
  const hadRoom = !!CALL.room;
  try {
    // Teardown of the media session is best-effort; the UI must always close.
    try { callStopTimer(); } catch (e) {}
    if (CALL.lc) {
      if (CALL.phase === 'connecting' || CALL.phase === 'requesting-token') {
        // ROOT CAUSE: disconnect() while connect() is in flight closes the WS
        // before it is established. Defer teardown until the connect settles.
        CALL.pendingDisconnect = CALL.lc; CALL.pendingEnd = true; callLog('deferred disconnect while', CALL.phase);
      } else { try { CALL.lc.disconnect(); } catch (e) {} }
      CALL.lc = null;
    }
    if (CALL._ring) { try { if (CALL._ring.pause) CALL._ring.pause(); if (CALL._ring.remove) CALL._ring.remove(); if (CALL._ring.stop) CALL._ring.stop(); } catch (e) {} CALL._ring = null; }
    try { if (typeof stopCallRingtone === 'function') stopCallRingtone(); } catch (e) {}
    if (isNativeCapacitor() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CallPlugin) {
      try { window.Capacitor.Plugins.CallPlugin.stopForegroundService(); } catch (e) {}
    }
    if (hadRoom && state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'call:end', room: CALL.room, other: CALL.peer, durationMs: CALL.startTime ? Date.now() - CALL.startTime : 0 }));
    }
    if (hadRoom) {
      try {
        const status = CALL.startTime ? 'completed' : 'missed';
        api('/api/calls/log', { method: 'POST', body: JSON.stringify({ room: CALL.room, caller: CALL.isCaller ? state.me.username : CALL.peer, callee: CALL.isCaller ? CALL.peer : state.me.username, status, durationMs: CALL.startTime ? Date.now() - CALL.startTime : 0 }) });
      } catch (e) {}
    }
  } catch (e) { console.error('endCall error:', e); }
  finally {
    // Always reset state + close UI even if teardown threw mid-way.
    CALL.active = false; CALL.room = null; CALL.peer = null; CALL.isCaller = false; CALL.token = null;
    callPhase('ended'); setTimeout(() => { if (!CALL.active) callPhase('idle'); }, 50);
    CALL.speakerOn = false;
    try { $('call-active').classList.add('hidden'); } catch (e) {}
    try { $('call-incoming').classList.add('hidden'); } catch (e) {}
    try { $('call-outgoing').classList.add('hidden'); } catch (e) {}
    try { showMinibar(false); } catch (e) {}
    try { const btn = $('conv-call'); if (btn) btn.classList.remove('call-active'); } catch (e) {}
    CALL._ending = false;
  }
}

function toggleMic() {
  try {
    if (!CALL.lc) return;
    const muted = CALL.lc.localParticipant.isMuted();
    CALL.lc.localParticipant.setMicrophoneEnabled(!muted);
    $('call-toggle-mic').classList.toggle('muted', !muted);
  } catch (e) { toast('خطا در کنترل میکروفون: ' + (e && e.message)); }
}
function toggleSpeaker() {
  try {
    if (!CALL.lc) return;
    if (isNativeCapacitor() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CallPlugin) {
      try {
        const result = window.Capacitor.Plugins.CallPlugin.setSpeakerphoneOn({ on: !CALL.speakerOn });
        CALL.speakerOn = result.on !== false;
        return;
      } catch (e) { /* fall through */ }
    }
    const el = document.querySelector('#call-active audio') || document.createElement('audio');
    el.setAttribute('muted', !el.muted);
  } catch (e) { toast('خطا در کنترل صدای externally: ' + (e && e.message)); }
}

/* ---------- LiveKit connection ---------- */

function callDbg(){
  try {
    if (typeof DEBUG_CALLS !== 'undefined' && DEBUG_CALLS) return true;
    if (typeof window !== 'undefined' && window.DEBUG_CALLS) return true;
    if (typeof location !== 'undefined' && /[?&]lkdebug=1(?:&|$)/.test(location.search)) return true;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('vx_lk_debug') === '1') return true;
  } catch (e) {}
  return false;
}
/* Structured client logger — safe scalars only; never tokens/messages/PII. */
window.VXLog = function (level, scope, msg, meta) {
  try {
    if (level === 'debug' && !callDbg()) return;
    const safe = { ts: new Date().toISOString(), level, scope, msg: String(msg).slice(0, 120) };
    if (meta && typeof meta === 'object') {
      safe.meta = {};
      for (const k of Object.keys(meta)) {
        if (!/^(phase|kind|reason|state|code|host|ms|veils|pixels)$/.test(k)) continue;
        const v = meta[k]; if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') safe.meta[k] = v;
      }
    }
    const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    out(JSON.stringify(safe));
  } catch (e) {}
};
function callLog(){ try { window.VXLog('debug', 'call', arguments[0], arguments[1]); } catch (e) {} }
function callWarn(){ try { window.VXLog('warn', 'call', arguments[0], arguments[1]); } catch (e) {} }
function callPhase(p){ CALL.phase = p; callLog('phase', p); }
function callSetStatus(text){ try{ if($('call-active-sub')) $('call-active-sub').textContent=text; if($('call-outgoing-sub') && !$('call-outgoing').classList.contains('hidden')) $('call-outgoing-sub').textContent=text; if($('call-incoming-sub') && !$('call-incoming').classList.contains('hidden')) $('call-incoming-sub').textContent=text; }catch(e){} }
function clearCallPeerWait(){ try{ if(CALL.peerWaitTimer){ clearTimeout(CALL.peerWaitTimer); CALL.peerWaitTimer=null; } }catch(e){} }
function showCallRetryButton(onRetry){
  try{
    var id='call-retry-btn'; var old=document.getElementById(id); if(old) old.remove();
    var btn=document.createElement('button'); btn.id=id; btn.type='button'; btn.className='btn primary'; btn.style.marginTop='10px'; btn.textContent='تلاش دوباره';
    btn.onclick=function(e){ e.stopPropagation(); try{ btn.remove(); }catch(_){} if(typeof onRetry==='function') onRetry(); };
    var host=document.querySelector('#call-active .call-overlay-inner, #call-outgoing .call-overlay-inner, #call-incoming .call-overlay-inner') || document.querySelector('#call-active .call-card, #call-outgoing .call-card') || document.getElementById('call-active') || document.body;
    host.appendChild(btn);
  }catch(e){}
}
function removeCallRetryButton(){ try{ var b=document.getElementById('call-retry-btn'); if(b) b.remove(); }catch(e){} }
function showCallAudioUnlock(){
  try{
    if(document.getElementById('call-audio-unlock-btn')) return;
    var btn=document.createElement('button'); btn.id='call-audio-unlock-btn'; btn.type='button'; btn.className='btn secondary'; btn.style.marginTop='10px'; btn.textContent='برای شنیدن صدا ضربه بزنید';
    btn.onclick=function(e){ e.stopPropagation(); try{ if(CALL.lc && typeof CALL.lc.startAudio==='function') CALL.lc.startAudio().then(function(){ btn.remove(); }).catch(function(){ btn.remove(); }); else btn.remove(); }catch(_){ try{btn.remove();}catch(__){} } };
    var host=document.querySelector('#call-active .call-overlay-inner, #call-active .call-card') || document.getElementById('call-active') || document.body;
    host.appendChild(btn);
  }catch(e){}
}

async function connectLiveKit(room, token, serverUrl) {
  const LK = window.LivekitClient || window.LiveKit;
  if (!LK || typeof LK.Room !== 'function') { toast('کتابخانه LiveKit بارگذاری نشده است. لطفاً صفحه را رفرش کنید.'); endCall(); return; }
  try { if (!callDbg() && typeof LK.setLogLevel === 'function') LK.setLogLevel('silent'); } catch (e) {}
  const wsUrl = serverUrl || CALL.wsUrl || '';
  if (!wsUrl) { toast('آدرس سرور تماس تنظیم نشده است'); endCall(); return; }
  try { new URL(wsUrl); } catch (e) { toast('آدرس سرور تماس نامعتبر است'); endCall(); return; }
  // reject duplicate connects for the same call
  if (CALL.connecting && CALL.lastConnect && CALL.lastConnect.room === room && CALL.lastConnect.token === token) {
    callWarn('duplicate connect ignored', room); return;
  }
  CALL.connecting = true; CALL.pendingDisconnect = null;
  CALL.lastConnect = { room, token, serverUrl: wsUrl };
  callPhase('connecting');
  const seq = (CALL.connectSeq || 0) + 1; CALL.connectSeq = seq;
  let settled = false, connectTimer = null;
  const isCurrent = () => seq === CALL.connectSeq && CALL.connecting;
  const finish = () => { settled = true; CALL.connecting = false; CALL.pendingEnd = false; clearTimeout(connectTimer); if (CALL.pendingDisconnect) { try { CALL.pendingDisconnect.disconnect(); } catch (e) {} CALL.pendingDisconnect = null; } };
  try {
    if (typeof stopCallRingtone === 'function') stopCallRingtone();
    removeCallRetryButton();
    callSetStatus('در حال اتصال به سرور تماس…');
    const RE = LK.RoomEvent || {};
    if (CALL.lc) { try { CALL.lc.disconnect(); } catch (e) {} CALL.lc = null; }
    const rtcConfig = {};
    if (Array.isArray(CALL.iceServers) && CALL.iceServers.length) rtcConfig.iceServers = CALL.iceServers;
    if (CALL.forceRelay) rtcConfig.iceTransportPolicy = 'relay';
    const lc = new LK.Room(Object.keys(rtcConfig).length ? { adaptiveStream: true, dynacast: true, rtcConfig } : { adaptiveStream: true, dynacast: true });
    CALL.lc = lc;
    // lifecycle logging (only with ?lkdebug=1 / localStorage vx_lk_debug=1)
    const ev = (name, handler) => { try { lc.on(RE[name] || name, (...a) => { callLog(name, ...a.map(x => (x && x.message ? x.message : x))); return handler && handler(...a); }); } catch (e) {} };
    ev('SignalConnected');
    ev('Connected', () => { if (isCurrent()) { callPhase('connected'); if (CALL.pendingEnd) return; callSetStatus('تماس صوتی'); } });
    ev('ConnectionStateChanged', (st) => { callLog('ConnectionStateChanged', st); if (st === LK.ConnectionState && LK.ConnectionState.Reconnecting) callSetStatus('در حال بازگشت تماس…'); });
    ev('Reconnecting', () => callSetStatus('در حال بازگشت تماس…'));
    ev('Reconnected', () => callSetStatus('تماس صوتی'));
    ev('MediaDevicesError', (e) => callWarn('MediaDevicesError', e && e.message));
    ev('Disconnected', (reason) => {
      callWarn('Disconnected reason', reason);
      if (isCurrent()) { finish(); if (CALL.active) { toast('اتصال تماس قطع شد'); endCall(); } }
    });
    ev('ParticipantConnected', (pt) => { CALL.peerJoined = true; clearCallPeerWait(); removeCallRetryButton(); if (isCurrent()) callSetStatus('تماس صوتی'); });
    ev('ParticipantDisconnected', () => { if (CALL.active && !CALL._ending) endCall(); });
    ev('LocalTrackPublished', (pub) => callLog('LocalTrackPublished', pub && pub.kind));
    ev('TrackSubscribed', (track) => {
      try {
        if (track && (track.kind === 'audio' || (LK.Track && LK.Track.Kind && track.kind === LK.Track.Kind.Audio))) {
          const el = track.attach(); el.autoplay = true; el.playsInline = true; el.setAttribute('data-call-audio', '1');
          (document.getElementById('call-audio-container') || document.body).appendChild(el);
          if (lc && typeof lc.startAudio === 'function') lc.startAudio().catch(() => showCallAudioUnlock());
        }
      } catch (e) { callWarn('track attach err', e); }
    });
    ev('TrackUnsubscribed', (track) => { try { if (track) track.detach().forEach(el => el.remove()); } catch (e) {} });
    ev('ActiveSpeakersChanged', (sp) => { try { if (sp && sp.length) setSpeaking(sp[0], true); else setSpeaking(null, false); } catch (e) {} });
    callLog('connecting', { host: new URL(wsUrl).host, iceServers: (CALL.iceServers || []).length, forceRelay: !!CALL.forceRelay });
    // 15s timeout with a clear Persian reason
    connectTimer = setTimeout(() => {
      if (!settled && isCurrent()) {
        callWarn('connect timeout 15s');
        try { lc.disconnect(); } catch (e) {}
        CALL.lc = null; callPhase('ending'); finish(); callPhase('ended'); setTimeout(() => { if (CALL.phase === 'ended') callPhase('idle'); }, 100);
        callSetStatus('اتصال برقرار نشد');
        toast('اتصال به سرور تماس در ۱۵ ثانیه برقرار نشد. شبکه/VPN یا اجازهٔ میکروفون را بررسی کنید.');
        showCallRetryButton(() => connectLiveKit(room, token, wsUrl));
      }
    }, 15000);
    await lc.connect(wsUrl, token, { websocketTimeout: 15000, peerConnectionTimeout: 30000, maxRetries: 1 });
    if (!isCurrent() || CALL.pendingEnd) {
      // call ended while connecting — teardown deferred here, never race the handshake
      try { lc.disconnect(); } catch (e) {}
      if (CALL.lc === lc) CALL.lc = null;
      finish(); return;
    }
    CALL.phase = 'connected';
    try { await lc.localParticipant.setMicrophoneEnabled(true); } catch (e) { toast('دسترسی به میکروفون ممکن نشد'); }
    if (typeof lc.startAudio === 'function') { try { await lc.startAudio(); } catch (e) { if (!lc.canPlaybackAudio) showCallAudioUnlock(); } }
    clearCallPeerWait(); removeCallRetryButton();
    $('call-outgoing') && $('call-outgoing').classList.add('hidden');
    $('call-incoming') && $('call-incoming').classList.add('hidden');
    if (!$('call-active') || $('call-active').classList.contains('hidden')) {
      $('call-active-name') && ($('call-active-name').textContent = CALL.isCaller ? ('در حال تماس با ' + (CALL.peer || '…')) : ($('call-incoming-name') ? $('call-incoming-name').textContent : 'در حال تماس…'));
      callSetIncoming(false); callSetActive(true); callStartTimer(); showMinibar(true);
    }
    if (CALL.isCaller && !CALL.peerJoined) {
      callSetStatus('در انتظار اتصال طرف مقابل…');
      CALL.peerWaitTimer = setTimeout(() => { if (CALL.active && CALL.isCaller && !CALL.peerJoined) { toast('طرف مقابل نتوانست وصل شود'); endCall(); } }, 30000);
    } else callSetStatus('تماس صوتی');
    finish();
  } catch (e) {
    callWarn('connect err', e && e.message ? e.message : e);
    finish();
    try { if (CALL.lc) CALL.lc.disconnect(); } catch (_) {}
    CALL.lc = null;
    if (!CALL.active) return;
    callPhase('ending'); callPhase('ended'); setTimeout(() => { if (CALL.phase === 'ended') callPhase('idle'); }, 100);
    const msg = String((e && e.message) || '');
    const reason = /permission|denied|NotAllowed/i.test(msg) ? 'دسترسی میکروفون/دوربین رد شد.'
      : /network|timeout|failed|WebSocket|ECONN|ENET/i.test(msg) ? 'شبکه یا سرور تماس در دسترس نیست.'
      : 'خطای اتصال به سرور تماس.';
    callSetStatus('اتصال برقرار نشد');
    toast(reason + ' دوباره تلاش کنید.');
    showCallRetryButton(() => connectLiveKit(room, token, wsUrl));
  }
}

async function getMyTokenAndConnect(room) {
  try {
    let r;
    try {
      r = await api('/api/calls/token', { method: 'POST', body: JSON.stringify({ room, other: CALL.peer }) });
    } catch (e) {
      toast('سرور در دسترس نیست. لطفاً ارتباط اینترنت را بررسی کنید.');
      endCall();
      return;
    }
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      if (r.status === 503) toast('serv LiveKit فعال نیست. پشتیبانی را تماس بگیرید.');
      else if (r.status === 401) toast('ورود نامعتبر است. دوباره وارد شوید.');
      else if (r.status === 403) toast('دسترسی به این تماس وجود ندارد.');
      else toast(d.error || 'خطا در دریافت توکن');
      endCall();
      return;
    }
    const d = await r.json();
    CALL.token = d.token; CALL.wsUrl = d.wsUrl || d.url || d.livekitUrl || '';
    await connectLiveKit(room, d.token, CALL.wsUrl);
  } catch (e) { toast('خطا در تماس: ' + (e && e.message || 'خطای نامشخص')); endCall(); }
}

/* ---------- rate limit for call invites (UI side) ---------- */
const _callUiTimes = [];
function callRateOkUI() {
  const now = Date.now();
  while (_callUiTimes.length && now - _callUiTimes[0] > 10000) _callUiTimes.shift();
  if (_callUiTimes.length >= 3) return false;
  _callUiTimes.push(now);
  return true;
}

/* ---------- render missed call in message list ---------- */
function renderMissedCall(msg) {
  try {
    const div = document.createElement('div');
    div.className = 'msg msg-system msg-call-missed';
    div.dataset.id = msg.id;
    div.innerHTML = '<div class="bubble">' + ic('phone-off') + '<span>تماس صوتی به‌روزرسانی نشده</span></div>' +
      '<div class="msg-meta"><span class="msg-time">' + fmt((msg.time || Date.now())) + '</span></div>';
    return div;
  } catch (e) { return document.createElement('div'); }
}

/* ---------- WebSocket handlers (called from handleWS) ---------- */
function handleWSCall(d) {
  try {
    switch (d.type) {
      case 'call:invite':
        showIncomingCall(d.room, d.from, d.fromName || d.from);
        break;
      case 'call:accept':
        if (CALL.active && CALL.isCaller && CALL.room === d.room) {
          CALL.isCaller = false; // now both sides are in call
          $('call-outgoing').classList.add('hidden');
          $('call-active-name').textContent = d.from || CALL.peer;
          $('call-active-avatar').textContent = (d.from || CALL.peer).slice(0, 1).toUpperCase();
          $('call-active-sub').textContent = 'تماس صوتی';
          callSetIncoming(false);
          callSetActive(true);
          callStartTimer();
          showMinibar(true);
          // caller already connected to LiveKit; just ensure UI/audio
          if (CALL.lc && typeof CALL.lc.startAudio === 'function') { try { CALL.lc.startAudio().catch(function(){}); } catch(e){} }
        }
        break;
      case 'call:decline':
        if (CALL.active && CALL.isCaller && CALL.room === d.room) { toast('تماس رد شد'); endCall(); }
        break;
      case 'call:end':
        if (CALL.active && CALL.room === d.room) { endCall(); }
        break;
      case 'call:busy':
        if (CALL.active && CALL.room === d.room) { toast('کاربر eclut است'); endCall(); }
        break;
    }
  } catch (e) { console.error('handleWSCall error:', e); }
}

/* ---------- init ---------- */
function initCalls() {
  if (window.__vxCallsInited) return;
  window.__vxCallsInited = true;
  initCallUI();
  // minibar click → show active call overlay
  const mb = $('call-minibar');
  if (mb) {
    mb.onclick = (e) => { e.stopPropagation(); $('call-active').classList.remove('hidden'); };
  }
  // Fetch LiveKit config from server so client knows if calls are enabled
  fetch('/api/calls/config')
    .then(r => r.json())
    .then(d => { LIVEKIT_ENABLED = !!d.enabled; CALL.iceServers = d.iceServers || []; CALL.forceRelay = !!d.forceRelay; })
    .catch(() => { LIVEKIT_ENABLED = false; });
}

/* expose for tests */
window.VXCalls = { startCall, endCall, acceptCall, declineCall, initCalls, handleWSCall, showMinibar, setSpeaking };
/* Service Worker update: never interrupt a live call, an upload or a draft. */
window.VXUpdateBusy = function () {
  try {
    if (typeof CALL !== 'undefined' && (CALL.active || CALL.connecting)) return 'call';
    const ci = document.getElementById('composer-input');
    if (ci && String(ci.value || '').trim()) return 'draft';
    if (document.querySelector('#upload-bar:not(.hidden), .attach-send-progress:not(.hidden)')) return 'upload';
    if (document.querySelector('[data-uploading="1"]')) return 'upload';
  } catch (e) {}
  return '';
};
window.VXUpdateReady = function (reload) {
  const busy = window.VXUpdateBusy();
  if (!busy) { reload(); return; }
  if (document.getElementById('vx-update-toast')) return;
  const host = document.getElementById('toast') || document.body;
  const el = document.createElement('div');
  el.id = 'vx-update-toast';
  el.className = 'toast vx-update-toast';
  el.innerHTML = '<span>نسخهی جدید آماده است</span><button type="button" class="btn sm primary">بارگذاری مجدد</button>';
  const btn = el.querySelector('button');
  btn.onclick = () => { el.remove(); reload(); };
  host.appendChild(el);
};
function showAudioUnlockPrompt(){
  try {
    if (document.getElementById('call-audio-unlock')) return;
    const btn = document.createElement('button');
    btn.id = 'call-audio-unlock';
    btn.textContent = 'برای شنیدن صدا ضربه بزنید';
    btn.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:var(--z-toast);padding:10px 16px;background:var(--primary);color:#fff;border:none;border-radius:12px';
    btn.onclick = async function(){
      try {
        if (CALL.lc && typeof CALL.lc.startAudio === 'function') await CALL.lc.startAudio();
      } catch(e){}
      try { btn.remove(); } catch(e){}
    };
    document.body.appendChild(btn);
    setTimeout(function(){ try{ if (btn.parentNode) btn.remove(); }catch(e){} }, 10000);
  } catch(e){}
}
var _ringCtx=null,_ringInterval=null;
function startCallRingtone(isIncoming){try{stopCallRingtone();var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;_ringCtx=new AC();if(_ringCtx.state==='suspended'){try{var p=_ringCtx.resume(); if(p&&p.catch)p.catch(function(){});}catch(e){}}function beep(){try{if(!_ringCtx||_ringCtx.state==='closed')return;var osc=_ringCtx.createOscillator();var g=_ringCtx.createGain();osc.frequency.value=isIncoming?880:440;osc.type='sine';g.gain.setValueAtTime(0,_ringCtx.currentTime);g.gain.linearRampToValueAtTime(0.04,_ringCtx.currentTime+0.01);g.gain.exponentialRampToValueAtTime(0.0001,_ringCtx.currentTime+0.35);osc.connect(g);g.connect(_ringCtx.destination);osc.start(_ringCtx.currentTime);osc.stop(_ringCtx.currentTime+0.35);}catch(e){}}beep();_ringInterval=setInterval(beep,isIncoming?1200:2000);}catch(e){}}
function stopCallRingtone(){try{if(_ringInterval){clearInterval(_ringInterval);_ringInterval=null;}}catch(e){}try{if(_ringCtx){var c=_ringCtx;_ringCtx=null;try{if(c.state!=='closed'){var p=c.close(); if(p&&p.catch)p.catch(function(){});}}catch(e){}}}catch(e){}}


// ——— Vortex Auth Ambient (signature effect) ———
(function(){
  const canvas = document.getElementById('vortex-auth-canvas');
  const host = document.getElementById('auth-screen');
  if (!canvas || !host) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let w = 0, h = 0, dpr = 1, raf = 0, t0 = 0, running = false;
  let particles = [], rings = [], streams = [];
  const rand = (a,b)=>a + Math.random()*(b-a);

  function prefersReduced(){
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){ return false; }
  }
  function powerSaver(){
    try { return document.documentElement.getAttribute('data-power') === 'saver'; } catch(e){ return false; }
  }

  function resize(){
    const rect = host.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
    seed();
  }

  function seed(){
    const cx = w * 0.54, cy = h * 0.46;
    const baseR = Math.min(w,h) * 0.12;
    const count = Math.round(Math.min(140, Math.max(60, (w*h)/14000)) * (powerSaver()?0.55:1));
    particles = Array.from({length: count}, (_,i)=>{
      const a = rand(0, Math.PI*2);
      const r = rand(baseR*0.6, Math.min(w,h)*0.62);
      return {
        a, r,
        s: rand(0.4, 1.8),
        sp: rand(0.00018, 0.00055) * (i%3===0?1.7:1) * (Math.random()<0.5?-1:1),
        drift: rand(-0.012, 0.012),
        hue: Math.random()<0.72 ? 165 : (Math.random()<0.6 ? 210 : 18),
        al: rand(0.08, 0.42),
        pulse: rand(0, Math.PI*2),
        depth: rand(0.3, 1)
      };
    });
    rings = Array.from({length: 7}, (_,i)=>({
      r: baseR * (1.1 + i*0.95),
      a: rand(0, Math.PI*2),
      sp: rand(0.00008, 0.00022) * (i%2?1:-1),
      w: rand(0.6, 1.4),
      al: rand(0.05, 0.16),
      arc: rand(0.8, 2.2),
      hue: i%3===0 ? 165 : (i%3===1 ? 210 : 18)
    }));
    streams = Array.from({length: powerSaver()?10:18}, ()=>({
      a: rand(0, Math.PI*2),
      r1: rand(baseR*0.8, Math.min(w,h)*0.15),
      r2: rand(Math.min(w,h)*0.25, Math.min(w,h)*0.7),
      sp: rand(0.00025, 0.0007) * (Math.random()<0.5?-1:1),
      tw: rand(0.8, 2.2),
      al: rand(0.03, 0.09),
      hue: Math.random()<0.5?165:210
    }));
  }

  function clear(){
    ctx.clearRect(0,0,w,h);
  }

  function draw(now){
    if (!running) return;
    if (host.classList.contains('hidden') || document.hidden) { raf = requestAnimationFrame(draw); return; }
    const reduce = prefersReduced();
    const saver = powerSaver();
    const t = (now - t0) || 0;
    const cx = w * 0.54, cy = h * 0.46;
    const coreR = Math.min(w,h) * 0.11;
    clear();

    // deep ambient wash
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w,h)*0.75);
    bg.addColorStop(0, 'rgba(65,255,214,0.06)');
    bg.addColorStop(0.35, 'rgba(122,162,255,0.04)');
    bg.addColorStop(0.7, 'rgba(255,122,89,0.025)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0,0,w,h);

    // vortex streams (arcs)
    ctx.globalCompositeOperation = 'screen';
    for (let i=0;i<streams.length;i++){
      const s = streams[i];
      if (!reduce) s.a += s.sp * (saver?0.35:1) * 16;
      const wob = Math.sin(t*0.00035 + i) * 0.18;
      ctx.beginPath();
      ctx.strokeStyle = `hsla(${s.hue} 90% 70% / ${s.al})`;
      ctx.lineWidth = s.tw;
      ctx.arc(cx, cy, (s.r1+s.r2)/2, s.a + wob, s.a + wob + 1.15);
      ctx.stroke();
    }

    // rings
    for (let i=0;i<rings.length;i++){
      const r = rings[i];
      if (!reduce) r.a += r.sp * (saver?0.3:1) * 16;
      const rr = r.r + Math.sin(t*0.0004 + i*0.9) * (reduce?0: (2 + i*0.6));
      ctx.beginPath();
      ctx.lineWidth = r.w;
      ctx.strokeStyle = `hsla(${r.hue} 95% 72% / ${r.al})`;
      ctx.arc(cx, cy, rr, r.a, r.a + r.arc);
      ctx.stroke();
      // faint counter arc
      ctx.beginPath();
      ctx.strokeStyle = `hsla(${r.hue===18?210:165} 85% 70% / ${r.al*0.45})`;
      ctx.arc(cx, cy, rr*0.985, r.a + Math.PI, r.a + Math.PI + r.arc*0.55);
      ctx.stroke();
    }

    // particles orbiting inward/outward
    for (let i=0;i<particles.length;i++){
      const p = particles[i];
      if (!reduce) {
        p.a += p.sp * (0.7 + p.depth*0.8) * (saver?0.35:1) * 16;
        p.r += p.drift * (saver?0.4:1) * 0.35;
        if (p.r < coreR*0.7) p.r = Math.min(w,h)*rand(0.35,0.62);
        if (p.r > Math.min(w,h)*0.7) p.r = coreR*rand(1.2,2.2);
      }
      const x = cx + Math.cos(p.a) * p.r;
      const y = cy + Math.sin(p.a) * p.r * 0.92;
      const tw = 0.55 + 0.45*Math.sin(t*0.0012 + p.pulse);
      const alpha = p.al * tw * (0.6 + 0.4*p.depth);
      const size = p.s * (0.7 + 0.5*p.depth);
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue} 95% 72% / ${alpha})`;
      ctx.arc(x,y,size,0,Math.PI*2);
      ctx.fill();
      if (!saver && size > 1.1) {
        ctx.beginPath();
        ctx.fillStyle = `hsla(${p.hue} 100% 85% / ${alpha*0.35})`;
        ctx.arc(x,y,size*2.2,0,Math.PI*2);
        ctx.fill();
      }
    }

    // core / singularity
    ctx.globalCompositeOperation = 'lighter';
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR*2.4);
    core.addColorStop(0, 'rgba(255,255,255,0.10)');
    core.addColorStop(0.18, 'rgba(65,255,214,0.18)');
    core.addColorStop(0.45, 'rgba(122,162,255,0.10)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(cx,cy,coreR*2.4,0,Math.PI*2); ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(65,255,214,0.22)';
    ctx.lineWidth = 1;
    ctx.arc(cx,cy,coreR*0.95, t*0.00025, t*0.00025 + Math.PI*1.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,122,89,0.18)';
    ctx.arc(cx,cy,coreR*1.18, -t*0.00018, -t*0.00018 + Math.PI*1.1);
    ctx.stroke();

    raf = requestAnimationFrame(draw);
  }

  function start(){
    if (running) return;
    running = true;
    t0 = performance.now();
    resize();
    raf = requestAnimationFrame(draw);
  }
  function stop(){
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  window.__vortexAuthAmbient = { start, stop, resize };
  window.addEventListener('resize', ()=>{ if(running) resize(); }, { passive:true });
  document.addEventListener('visibilitychange', ()=>{ if(!running) return; /* loop self-throttles when hidden */ });
  // auto start if auth visible
  if (!host.classList.contains('hidden')) start();
})();


// Live-update "اکنون: ..." label in theme preference UI
(function(){
  if (window.__vxThemeNowHook) return;
  window.__vxThemeNowHook = true;
  window.addEventListener('vx-design', function(e){
    try {
      var d = e && e.detail || {};
      if (d.key !== 'theme' && d.key !== 'pref') return;
      var D = window.VXDesign; if (!D) return;
      var btn = document.querySelector('[data-themepref="system"]');
      if (!btn) return;
      var sub = btn.querySelector('.chip-sub');
      var now = (D.resolvedMode === 'light') ? 'روشن' : 'تیره';
      if (D.pref === 'system') {
        if (!sub) { sub = document.createElement('small'); sub.className = 'chip-sub'; btn.appendChild(sub); }
        sub.textContent = 'اکنون: ' + now;
      } else if (sub) {
        sub.remove();
      }
      // also update aria-pressed states if pref changed externally
      if (d.key === 'pref' || d.key === 'theme') {
        var curPref = D.pref;
        var curConcrete = D.theme;
        var isAmoled = (curPref === 'dark' && curConcrete === 'amoled');
        var isDark = (curPref === 'dark' && !isAmoled);
        document.querySelectorAll('[data-themepref]').forEach(function(b){
          var v = b.dataset.themepref;
          var on = (v === 'system' && curPref === 'system') || (v === 'light' && curPref === 'light') || (v === 'dark' && isDark) || (v === 'amoled' && isAmoled) || (v === 'schedule' && curPref === 'schedule');
          b.classList.toggle('on', !!on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
    } catch(err) {}
  });
})();

/* CALL SKIN v2 — live waveform bars (visual only) */
(function vxCallWaveInit(){
  function fill(){
    try {
      const w = document.getElementById('call-wave');
      if (w && !w.children.length) {
        let h = '';
        for (let i = 0; i < 28; i++) { const pct = 18 + Math.round(Math.abs(Math.sin(i * 0.62)) * 72); h += '<i style="--i:' + i + ';height:' + pct + '%"></i>'; }
        w.innerHTML = h;
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
