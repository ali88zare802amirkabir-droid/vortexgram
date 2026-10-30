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
