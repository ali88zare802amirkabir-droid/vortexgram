# VortexGram — Backlog

This file is the **honesty ledger** for the "Liquid Glass 2.0 + Telegram-grade
Settings" work. Per the product brief, nothing is shown in the UI as a fake
toggle: if a setting cannot yet change real behaviour (client **and**, where it
matters, server), it is either not rendered at all or an explicit row points at
this document.

Shipped so far: 5A (tokens/themes/fonts), 5B (resizable panes + command
palette), 5C (bubbles/grouping/composer morph), 5E (server-backed settings +
active sessions), 5F (settings search, folders, help/about). See `CHANGELOG.md`.

Status legend: **[wip]** in progress · **[todo]** not started · **[blocked]**
needs infrastructure we don't have locally.

---

## Settings — feature parity with Telegram

### My Account
- [todo] Profile **QR code** (share your `@username` as a QR) — needs a QR
  renderer; no dependency added yet.
- [done] **Emoji status** — `POST /api/profile/emoji-status` (emoji-only
  validation) + profile-edit input + `profile-updated` broadcast over WS. It was
  already open to everyone, so no new gate was added in Phase 1/2.
- [todo] **Birthday** + privacy — needs a `users.birthday` column + a privacy
  rule.
- [wip] **Phone number** — city/phone fields exist partially; changing requires
  an OTP flow we do not have.
- [todo] **Call connect to your phone number** — out of scope (no telephony).

### Chat Folders
- [todo] **Include/exclude chat *types*** (Contacts, Non-contacts, Groups,
  Channels, Bots) — today folders hold an explicit chat list only
  (`includeFor`/`excludeFor` rule sets are not modelled).
- [done] Folders **sync across devices** — Phase 2 stores them per account with
  `GET/POST /api/folders`; localStorage is an offline cache that is migrated to
  the server once.
- [todo] Folder **share link**.
- [done] Folder cap enforced (`foldersMax`: 5 free / 10 full) on the server and
  pre-checked in the client.

### Notifications and Sounds
- [todo] Named **notification profiles** (Default / Silent / …) assignable
  per-chat.
- [todo] Per-chat **exceptions** (mute duration, custom sound).
- [todo] **Custom sound picker** + **vibration** pattern
  (`navigator.vibrate` is Capacitor-only on our targets).
- [todo] **Notification exceptions list** UI (the "Add exception" flow).
- Note: the on/off, sound, and message-preview toggles that *are* present are
  wired through `VXSettings` and enforced on the client; browser **permission**
  is the real gate on desktop.

### Privacy and Security (server-enforced where it matters)
- [done] `privacy.lastSeen` / `privacy.profilePhoto` / `privacy.presence`
  enforced server-side in `GET /api/users/exists/:username`.
- [todo] **Full per-item matrix** (Phone number, Bio, Birthday, Voice messages,
  Forwarded messages, Calls, Groups & Channels) — each needs its own server
  rule at the read point, not a client hide.
- [todo] **Block list** management UI (block/unblock) — block exists in places
  but there is no central "Blocked users" screen.
- [blocked] **Passcode / biometric app lock** — needs a device keystore
  (Capacitor Secure Storage / WebAuthn); not verifiable in this environment.
- [blocked] **Two-Step Verification (2FA)** — needs SMS/email OTP delivery.
- [blocked] **QR / link desktop login** — needs a device-linking handshake.
- [todo] **Auto-delete messages** (24h/7d/…) — server timer + storage.
- [todo] **Contacts sync** onboarding.
- [todo] **Data export** (JSON/HTML) + last-export timestamp.
- [wip] **Active Sessions** — list + per-device revoke + revoke-others **done**;
  session *auto-terminate* setting still [todo].
- [done] Terminate-all-other-sessions.

### Data and Storage
- [todo] Real **storage usage** breakdown (by media type) — needs a scan/summary
  endpoint.
- [todo] **Network usage** stats — needs byte accounting per category.
- [todo] **Keep media** duration, **max cache size**, per-network
  (Wi-Fi/mobile) auto-download rules.
- [done] Master auto-download toggles (photos/videos/save-data) persisted via
  `VXSettings`.
- [todo] **Storage cache clear** wired to real cache APIs (today it clears the
  service-worker cache only).

### Chat Settings / Appearance / Stickers
- [done] Theme (10 presets incl. AMOLED/Light), accent (12 + custom), aurora,
  bubble radius, glass quality, font family/scale, self-hosted Vazirmatn.
- [todo] **Chat background per-chat** (only a global background exists).
- [todo] **Dynamic color from wallpaper/avatar** (canvas dominant color).
- [todo] **Sticker / emoji pack** install & reorder UI (packs are static today).
- [todo] **Animated emoji** size/quality preference.

### Language / Accessibility
- [done] App language select + translate-button toggle.
- [todo] **Persian-digit** formatting option.
- [todo] **Text size**, **high contrast**, **reduce motion** as explicit
  Settings rows (they respect the OS setting but have no in-app switch yet).
- [todo] Language-pack completeness for `ar/tr/ru` (translation coverage).

### Devices / Premium / AI / More
- [wip] **Devices** — see Active Sessions.
- [done] **Premium (Phase 2)** — `server/entitlements.js` is the single source of
  truth; with `PREMIUM_FOR_ALL` unset every registered account gets the full
  premium set (no badge, no price), and Settings → «پرمیوم — رایگان برای همه»
  lists only the limits the server enforces for that account. Legacy `isPremium`
  still works with `PREMIUM_FOR_ALL=false`.
- [done] **AI assistant** entry point (existing `/api/ai` layer, explicit
  action only — never reads private content automatically).
- [done] **Help / About** (version, status, FAQ, policy links).
- [done] **Log out**.

---

## Premium for all (three phases)

Phase 1 (shipped): one entitlement layer, every premium gate migrated, client
limits derived from it, and tests for both modes.
- [done] `server/entitlements.js`: free/premium sets, `getEntitlements(user)` and
  `premiumForAll()`. `PREMIUM_FOR_ALL` unset/empty → true; `false`/`0`/`no`/`off`
  restores the legacy per-user `isPremium` behaviour.
- [done] Server gates: 100MB uploads (multer cap + per-user check), 200-char bio,
  10 owned groups, 4000-char messages, owned-skin enforcement; `premium-changed`
  carries the fresh entitlements. **Emoji status is not gated** — it was already
  open to everyone and is documented as free.
- [done] **Phase 2 enforcement**: `reactionsPerMsg` (1 free / 3 full) and
  `aiDailyBoost` (×1 / ×4, multiplying the per-user AI quota) follow the tier in
  both modes; `pinnedChatsMax` and `foldersMax` are enforced **only with
  premium-for-all on** (10 each), because they are new limits — legacy mode keeps
  the old unlimited behaviour. Client pre-checks mirror the same rule and roll
  back on failure.
- [todo] `customEmoji`, `nameColor` and `profileColor` remain **defined but
  unenforced and unimplemented**: there is no emoji-pack pipeline and no
  name-colour rendering. Nothing in the UI offers them. See
  `docs/PREMIUM_PARITY.md`.
- [done] Client: upload cap from `entitlements.uploadMB`, paid skins shown as
  «رایگان» and applied without purchase, no «پرمیوم» badges, bio counter uses
  `bioMax`.
- [done] Tests: `tests/entitlements.test.js` covers the unit layer plus a spawned
  server in both modes, multi-reaction eviction and replacement, the premium-for-all
  pin cap, the legacy no-cap path, personal message pins vs chat pins, and folder
  sync/sanitization/grandfathering/caps.
- [done] Phase 2 shipped: multi-reactions, server-synced folders with a real cap,
  pinned-chat cap, AI quota boost, an honest Premium settings page and
  `docs/PREMIUM_PARITY.md`. Pre-existing and verified: emoji status (UI + WS),
  saved-message tags, DM/call/voice privacy rules, transcription/translation.
- [todo] Not implemented (honestly absent, not advertised): custom emoji packs,
  name colours, rule-based folders, folder share links, whole-chat translation.
- [blocked] Phase 3: optional chunked direct-to-R2 uploads. نه اعتبارنامهٔ `R2_*`
  در این محیط هست و نه S3/MinIO جایگزین، پس جریان presigned را نمی‌توان سرتاسری
  تأیید کرد؛ ساختِ کدی که کسی اجرا نکرده ریسک از‌دست‌رفتن بی‌صدای فایل است.
  **پیشنهاد برای شروع:** یک باکت staging + سرویس MinIO محلی، سپس
  `POST /api/uploads/presign` و تستِ یکپارچه که فقط وقتی `R2_ENDPOINT` تنظیم شده
  اجرا می‌شود؛ تا آن زمان مسیر تأییدشدهٔ multer → disk → `durableUpload` می‌ماند.

### Environment notes (not product gaps)
- `npm test` runs files with `--test-concurrency=1`: several files share fixed
  ports and the parallel run produced false boot timeouts.
- `tests/db.test.js` needs a local PostgreSQL on `127.0.0.1:55432` initialised as
  UTF-8 (`initdb --encoding=UTF8 --locale=C`); the Windows default WIN1252 cannot
  store the Persian text in migration `0004_bot_accounts`. The fixture
  `data/db.json.migrated` is gitignored.
- The local `.env` keeps `ALLOW_DEV_OTP=1` for phone login in development;
  `tests/security.test.js` clears it so it asserts the real default (hidden).
## Design system — remaining brief items

- [todo] **True list virtualisation** for chat list + long histories (today a
  `MSG_RENDER_LIMIT = 100` window plus incremental append).
- [todo] Living **aurora / mesh** movement tied to time-of-day and paused on low
  battery (there is a static aurora + power-saver fallback).
- [todo] **Spring/haptics** parity via Capacitor Haptics on native builds.
- [todo] **Story rings / presence dot / animated badges / verified badges**
  polish pass.
- [todo] Link-preview cards, voice-waveform scrubbing, media-viewer
  swipe-dismiss, round video notes.
- [todo] **Unified search** across chats/messages/contacts with filters.
- [todo] **Focus mode**, per-chat **"vibe"**, scheduled send UI, quick-reaction
  bar, message effects on send.

## Engineering
- [todo] Split `public/app.js` into modules (ES modules or a light bundler) —
  still a monolith.
- [done] `tests/db.test.js` runs against a real local Postgres; the embedded
  cluster must be initialised with UTF-8 (see “Premium for all” environment notes).
- [todo] Per-chat / rule-based folder model (see Chat Folders).
