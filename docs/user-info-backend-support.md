# User/Contact info panel — backend support audit (before changes)

Scope: `public/tg/user-info.js` only. Visual identity (glass, `#7C5CFC`, `#00D4FF`, `#0D0D0F`,
Vazirmatn, RTL) stays untouched; Telegram contributes structure/behavior only.

Legend: ✅ real backend support · ⚠️ partial/stub · ❌ absent

| # | Feature | Backend status | Evidence / action |
|---|---|---|---|
| 1 | Full-screen avatar with photo gallery | ⚠️ partial | `POST/DELETE /api/profile/avatar` stores one avatar (magic-byte validated, `durableUpload`). `GET /api/user/me/avatars` is a stub returning `{avatars: []}`. Client `window.openViewer(url,'image')` exists. → add migration + real avatar-history endpoints; wire full-screen viewer. |
| 2 | Mute 1h / 8h / 2d / forever / custom | ✅ supported | `POST /api/chats/state` accepts `mutedUntil` = epoch ms / `'forever'` / `null`; `chatStateOf()` persists it; WS bootstrap sends `chatState`. Settings already uses these presets (`public/app.js` ~11150). → wire the same real endpoint into the user panel UI; no backend change. |
| 3 | Contact edit: first name, last name, note | ❌ absent | Only `PATCH/DELETE /api/user/:username/contact` (add/remove by username). No per-contact fields. → migration + `GET/PATCH /api/user/:username/contact-details` scoped to the viewer. |
| 3b | Birthday | ✅ supported | `POST /api/profile/birthday` validates `YYYY-MM-DD`; server-side `canSeeField(...,'birthday')` enforces privacy (default `contacts`). → expose only server-returned value. |
| 3c | Private note | ❌ absent | Not stored anywhere. → store in the same viewer-scoped contact-details record; never returned to other viewers. |
| 4 | Share contact | ✅ supported (client) | Real profile URL `/user/:username` exists; `navigator.share`/clipboard are real actions. vCard can be built from server-returned data. No backend needed. |
| 4b | Block / unblock | ✅ supported | `POST /api/user/:username/block`, `/unblock`, `GET /api/blocked`. |
| 4c | Report | ⚠️ stub | `POST /api/user/:username/report` returns `{ok:true}` without persisting. `POST /api/report` writes a real row to `db.reports`. → make the user report real. |
| 4d | Delete contact | ✅ supported | `DELETE /api/user/:username/contact` (only removes the viewer's own entry). |
| 4e | Clear history | ⚠️ stub | `POST /api/user/:username/clear-history` returns `{ok:true}` without touching data. `POST /api/chats/delete` really clears DM messages/read/pinned/chatState. → implement real clear for the viewer's DM only. |
| 4f | Self-destruct timer | ❌ absent | Only account-wide `autoDeleteDays`. No per-chat TTL. → migration + per-DM TTL in chat state + real message pruning. |
| 5 | Tabs media/files/music/voice/links/GIF (+ contacts) | ✅ supported | `GET /api/user/:username/media?kind=` filters DM messages by kind; requires `canAccess(roomId, viewer)` so it never leaks non-contacts. |
| 5b | Common groups | ⚠️ stub | `GET /api/user/:username/common-groups` returns `{groups: []}` TODO. → implement real intersection of group memberships. |
| 5c | Tab counters | ❌ absent | No count endpoint. → real `/api/user/:username/media/counts` using the same privacy gate. |
| 6 | Copy username / mobile on click | ✅ supported | `copyWithToast()` already wired to real `data-copy` rows. Mobile is only shown when server permits (`canSeeField 'phone'`). |
| 6b | QR profile | ❌ absent | No generator or endpoint. → add a self-contained vanilla QR encoder (no CDN, no external API) that encodes the real profile URL. |

## Privacy constraints (must not be bypassed)
- `projectUserFor()` already hides phone, last seen, online, avatar, bio and birthday per the target's
  server-side privacy tiers (`canSeeField`). The panel must render **only** fields the server returned.
- Contact details and private notes are viewer-scoped: the server stores them keyed by the viewer's username
  and never returns another viewer's note.
- Media/common-groups endpoints must keep the `canAccess(roomId, viewer)` gate; no client-side widening.
- Mute/self-destruct/clear-history affect only the viewer's own chat state or DM room.

## Implementation order (one commit each)
1. Avatar gallery + full-screen viewer (migration 0009)
2. Mute presets (no migration)
3. Contact details + birthday + private note (migration 0010)
4. Real report + clear history + share contact (no migration; replace stubs)
5. Tab counters + real common groups (no migration)
6. Self-destruct timer (migration 0011)
7. QR profile (client-only, no migration)
