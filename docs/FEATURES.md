--- Phase 3 Audit Note ---
DB: embedded (dbStore.save in server/db/repositories.js or server.js)
Message: array (db.messages[roomId] = [])
Realtime: WebSocket (ws)
Search: /api/users/search exists; /api/users/exists; no full-text on messages yet
Composer: exists in app.js (sendMessage, message input)
Media: durableUpload (local + R2); /uploads auth-gated; resize via server?
Notification: /api/user/notifications (added in previous phase)
Auth: auth middleware with session token; permissions enforced server-side
Features classification (READY / BUILD / DEFER):
2.1 Smart Persian-aware search: BUILD (search endpoint exists; needs Persian normalization + filters + message search)
2.2 Translation: BUILD (needs AIProvider + per-message menu + per-chat banner + cache)
2.3 Voice superpowers: BUILD (message kind 'voice' exists; needs speed, skip, scrub, transcription)
2.4 Catch-up summaries: BUILD (needs AIProvider + unread range logic)
2.5 Reminders / saved / undo / edit / schedule / draft: BUILD (needs DB fields, flags, UI)
2.6 Rich composer: BUILD (exists basic; needs markdown preview, AI helper, smart replies)
3.1 Roles / topics / threads: DEFER (too heavy for free tier; needs group schema change + thread storage)
3.2 Moderation: BUILD (rules engine + moderation log; AI spam DEFER due to AI quota)
3.3 Productivity (to-do, notes, polls 2.0, events, pins): BUILD (DB fields needed)
3.4 Channel analytics: DEFER (needs analytics DB/store + time-series; free tier too limited)
4 PWA / outbox / transport / data-saver / resumable: BUILD (PWA exists; outbox needs localStorage + queue; resumable upload needs chunked upload)
5 Privacy (hide receipts, self-destruct, view-once, app lock): BUILD / partial (privacy endpoints exist; view-once needs message flag; self-destruct timer needs scheduler which is DEFER for free tier background workers; screenshot warning best-effort)
5 E2EE chat: DEFER (too large for phase; WebCrypto key exchange + fingerprint verification)
6 P2 items (emoji, folders, focus, multi-account, previews, quick actions, gamer): DEFER or partial BUILD
7 Webhooks / Bot API: BUILD (new endpoints; simple webhook + bot token; no heavy background needed)
---

---
## Phase 3 — Shipped status (P0)

Feature flags live in `server.js` ? `FEATURE_FLAGS`, each toggleable by env var without a deploy.
All AI routes require stored per-user consent (`/api/ai/consent`) and degrade gracefully.

### 2.1 Smart Persian-aware search — SHIPPED
- `server/search-util.js`: normalization (`???`, `???`, `???`, strip tashkeel/tatweel, ZWNJ/space unify, Persian/Arabic/Latin digit equivalence) + match highlighting.
- `GET /api/search/messages` with filters (room, from, kind, date range, has-reaction, pinned, mentions-me) and grouped results.
- Flag: `FEATURE_SMART_SEARCH` (default on).
- Limit: in-memory scan over `db.messages` (no tsvector); fine for current data sizes on free tier.
- Privacy: search runs server-side on data the user can already access (`canAccess` enforced).

### 2.2 Message translation — SHIPPED (free for all)
- `POST /api/ai/translate` (AIProvider, rate-limited 20/min/user, consent-gated, cached).
- Per-message «?????? ??????» in the long-press menu; inline translation under the bubble.
- Per-chat auto-translate: chat context menu ? «????? ??????» ? target language; banner in chat header; opt-in per chat, stored locally.
- Composer «?????» button: target language, diff preview, replace or send both.
- Flag: `FEATURE_TRANSLATION`. Requires `AI_*` provider keys; otherwise graceful "AI busy" message.
- Privacy: only the explicitly selected message/draft is sent, after consent.

### 2.3 Voice superpowers — PARTIAL
- Playback speed 1× / 1.5× / 2× on voice bubbles.
- `POST /api/ai/transcribe` + «????? ?? ???» in the message menu (cached per message).
- Flag: `FEATURE_VOICE_SUPERPOWERS`.
- Not yet: ±10s skip buttons, waveform scrubbing, continuous play, record lock/pause/preview/trim.

### 2.4 Catch-up summaries — SHIPPED (endpoint + sheet)
- `POST /api/chat/summary` (unread/selected range, AIProvider, consent, graceful).
- Existing digest sheet (`/api/ai/digest`) covers "?????? ?????".
- Flag: `FEATURE_CATCH_UP_SUMMARY`.
- Privacy: only the selected range is sent; UI states it is AI-generated and may be inaccurate.

### 2.5 Reminders & message tools — SHIPPED (core)
- Undo send snackbar + `POST /api/messages/undo`.
- Edit history: versions stored in `msg.edits`, `GET /api/messages/edits`, in-chat «??????? ??????» sheet (viewable by all chat members).
- Remind me: message menu ? «???????» (1h / now / tomorrow / custom) ? `POST /api/reminders`.
- Saved messages 2.0: «??????? ????????» page in the sidebar nav; list, tags, notes, edit via `GET/POST /api/saved`.
- Schedule send + silent send: long-press the send button (or right-click) ? «????? ?????» / «????? ???????????». Scheduled items persist in localStorage and fire while the app is open.
- Draft sync: per-chat drafts saved in localStorage and restored on room open (same device).
- Flag: `FEATURE_REMINDERS` (default on).
- Limit: reminder notifications are in-app (no push worker); scheduled sends need the tab open (free-tier constraint).
- Privacy: reminders/saved items are per-user server data, never shared.

### 2.6 Rich composer — SHIPPED (core)
- Toolbar: B / I / S / code, AI writing helper, translate, live Markdown preview.
- Shortcuts: Ctrl/Cmd + B / I / E / K.
- AI writing helper: «???? / ??????? / ??????? / ????? ????» ? diff preview ? explicit confirm before replacing the draft.
- Flag: `FEATURE_RICH_COMPOSER`.
- Not yet: smart replies (opt-in), paste-image annotate, multi-file drag-and-drop with cancel.

## Deferred (with reasons)
- 3.1 Roles / topics / threads — needs group schema migration + thread storage; too heavy for this phase.
- 3.4 Channel analytics — needs a time-series store; free-tier DB limits.
- 5 E2EE private chats — WebCrypto X25519 + AES-GCM + fingerprint verification is a large standalone effort; never claim E2EE until shipped.
- 5 Per-message self-destruct timer — needs a scheduler/background worker; free tier disallows always-on workers.
- 6 P2 delighters — postponed by owner.
- P1 items (moderation, productivity, PWA outbox, transport fallback, privacy suite, webhooks/bot API) — planned for the next phase.

## Known limitations on free tier
- No background workers: scheduled sends, reminders and self-destruct run only while a client is open.
- AI depends on free provider quotas; all AI surfaces fail gracefully and are rate-limited per user.
- Message storage is capped (`HISTORY_LIMIT`), and search scans in memory.
