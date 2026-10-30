/* AIProvider — single abstraction for all AI features (Phase 3 P0) */
const crypto = require('crypto');

/* ----- Config / environment ----- */
const PROVIDERS = [
  { name: 'groq', url: process.env.AI_GROQ_URL || 'https://api.groq.com/openai/v1/chat/completions', key: process.env.AI_GROQ_KEY },
  { name: 'gemini', url: process.env.AI_GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent', key: process.env.AI_GEMINI_KEY },
  { name: 'openrouter', url: process.env.AI_OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions', key: process.env.AI_OPENROUTER_KEY },
];
const DEFAULT_TIMEOUT = 12000; // ms
const CACHE_MAX = 500; // max cached responses (in-memory, lightweight)
const GLOBAL_RATE_WINDOW = 60000; // 1 min
const GLOBAL_RATE_MAX = 20; // requests per window globally
const USER_RATE_WINDOW = 60000;
const USER_RATE_MAX = 5; // per user

/* ----- Kill switch ----- */
let KILL_SWITCH = false; // set by admin/env
function setKillSwitch(on) { KILL_SWITCH = !!on; }
function isKillSwitchOn() { return KILL_SWITCH; }

/* ----- Rate limit state (memory-only, resets with process; fine for free tier) ----- */
const globalHits = [];
const userHits = {}; // username -> array of timestamps

function rateOk(username) {
  const now = Date.now();
  // global
  const globalLive = globalHits.filter(t => now - t < GLOBAL_RATE_WINDOW);
  globalHits.length = 0; globalHits.push(...globalLive);
  if (globalLive.length >= GLOBAL_RATE_MAX) return false;
  // user
  const userArr = (userHits[username] || []).filter(t => now - t < USER_RATE_WINDOW);
  userHits[username] = userArr;
  if (userArr.length >= USER_RATE_MAX) return false;
  globalHits.push(now);
  userArr.push(now);
  return true;
}

/* ----- Cache (hash of input) ----- */
const cache = new Map(); // hexHash -> { text, time, provider }
function hashInput(inputObj) {
  return crypto.createHash('sha1').update(JSON.stringify(inputObj)).digest('hex');
}

function getCache(key) { return cache.get(key); }
function setCache(key, value) {
  if (cache.size > CACHE_MAX) { const first = cache.keys().next().value; cache.delete(first); }
  cache.set(key, value);
}

/* ----- Provider call ----- */
async function callProvider(providerName, messages, opts = {}) {
  const p = PROVIDERS.find(x => x.name === providerName && x.key);
  if (!p) return null;
  const body = {
    model: opts.model || (providerName === 'gemini' ? 'gemini-2.0-flash' : 'llama-3.3-70b-versatile'),
    messages: messages,
    temperature: opts.temperature != null ? opts.temperature : 0.3,
    max_tokens: opts.maxTokens || 1024,
  };
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), opts.timeout || DEFAULT_TIMEOUT);
  try {
    const res = await fetch(p.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + p.key },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : (data.candidates ? data.candidates[0].content.parts[0].text : null);
    return text ? String(text).trim() : null;
  } catch (e) {
    clearTimeout(timeoutId);
    return null;
  }
}

/* ----- Main abstraction ----- */
async function complete({ messages, username, provider = null, opts = {} }) {
  if (isKillSwitchOn()) return { ok: false, error: 'AI kill switch is on', graceful: true };
  if (!rateOk(username || 'anonymous')) return { ok: false, error: 'Rate limit exceeded — AI is busy, try again.', graceful: true };

  const key = hashInput({ messages: messages.map(m => (typeof m === 'string' ? m : m.content || m)).join(''), provider, opts: { model: opts.model, temperature: opts.temperature } });
  const cached = getCache(key);
  if (cached) return { ok: true, text: cached.text, cached: true, provider: cached.provider };

  // Provider chain
  const chain = provider ? [provider] : ['groq', 'gemini', 'openrouter'];
  for (const name of chain) {
    const text = await callProvider(name, messages, opts);
    if (text) {
      setCache(key, { text, provider: name, time: Date.now() });
      return { ok: true, text, cached: false, provider: name };
    }
  }
  return { ok: false, error: 'AI is unavailable — please try again in a moment.', graceful: true };
}

/* ----- Client-facing helpers ----- */
function buildConsentMessage(action) {
  // Per-action consent label required in UI
  return {
    label: 'این محتوا برای پردازش به سرویس هوش مصنوعی ارسال می‌شود.',
    actions: [
      { label: 'ادامه با رضایت', value: 'consent' },
      { label: 'انصراف', value: 'cancel' },
    ],
  };
}

function gracefulUIMessage(errorMsg) {
  return (errorMsg || 'AI is busy, try again').includes('Rate') ? 'هوش مصنوعی مشغول است — دوباره تلاش کنید.' : 'در حال حاضر در دسترس نیست.';
}

/* ----- Export ----- */
module.exports = {
  complete,
  setKillSwitch,
  isKillSwitchOn,
  rateOk,
  hashInput,
  buildConsentMessage,
  gracefulUIMessage,
  FEATURE_FLAGS: {
    // Re-export flags for server endpoints
    smart_search: process.env.FEATURE_SMART_SEARCH !== 'false',
    translation: process.env.FEATURE_TRANSLATION !== 'false',
    voice_superpowers: process.env.FEATURE_VOICE_SUPERPOWERS !== 'false',
    catch_up_summary: process.env.FEATURE_CATCH_UP_SUMMARY !== 'false',
    reminders_saved_undo_edit_schedule: process.env.FEATURE_REMINDERS_SAVED_UNDO !== 'false',
    rich_composer: process.env.FEATURE_RICH_COMPOSER !== 'false',
    moderation: process.env.FEATURE_MODERATION !== 'false',
    productivity_polls_events: process.env.FEATURE_PRODUCTIVITY_POLL_EVENTS !== 'false',
    pwa_offline_outbox: process.env.FEATURE_PWA_OFFLINE_OUTBOX !== 'false',
    transport_resilience_datasaver: process.env.FEATURE_TRANSPORT_DATASAVER !== 'false',
    privacy_read_receipts: process.env.FEATURE_PRIVACY_READ_RECEIPTS !== 'false',
    privacy_view_once_self_destruct: process.env.FEATURE_PRIVACY_VIEW_ONCE === 'true',
    privacy_app_lock_blur: process.env.FEATURE_PRIVACY_APP_LOCK !== 'false',
    webhooks_bot_api: process.env.FEATURE_WEBHOOKS_BOT !== 'false',
  },
};
