# API

منبع کامل: `server.js`. تمام endpointها/لایانسها توسط `auth` محافظت میشوند مگر آنهایی که `public` علامت خوردهاند.

> خطوط `server.js` در جدول، محل تعریف را نشان میدهد (برای یافتن سریع).

## صفحات

| Method | Path | Auth | منبع |
|---|---|---|---|
| GET | `/` | عمومی | `server.js:1234` |
| GET | `/app` | عمومی | `server.js:1238` |
| GET | `/join/:token` | عمومی | `server.js:1244` |
| GET | `/landing` | عمومی | `server.js:1248` |
| GET | `/privacy` | عمومی | `server.js:1252` |
| GET | `/terms` | عمومی | `server.js:1256` |
| GET | `/robots.txt` | عمومی | `server.js:1260` |
| GET | `/sitemap.xml` | عمومی | `server.js:1264` |
| GET | `/invite` | عمومی | `server.js:1285` |

## پیامها و عمومی API

| Method | Path | Auth | منبع |
|---|---|---|---|
| POST | `/api/register` | عمومی | `server.js:1292` |
| POST | `/api/login` | عمومی | `server.js:1315` |
| POST | `/api/logout` | عمومی | `server.js:1332` |
| POST | `/api/send-code` | عمومی | `server.js:1346` |
| POST | `/api/verify-code` | عمومی | `server.js:1380` |
| POST | `/api/complete-register` | عمومی | `server.js:1417` |
| GET | `/api/me` | عمومی | `server.js:1489` |
| POST | `/api/password-change` | عمومی | `server.js:1496` |
| POST | `/api/skin` | عمومی | `server.js:1961` |
| POST | `/api/security/two-factor` | عمومی | `server.js:2292` |
| POST | `/api/rename` | عمومی | `server.js:2346` |
| POST | `/api/block` | عمومی | `server.js:2383` |
| POST | `/api/unblock` | عمومی | `server.js:2394` |
| GET | `/api/blocked` | عمومی | `server.js:2403` |
| GET | `/api/search/messages` | عمومی | `server.js:2410` |
| POST | `/api/contacts/match` | عمومی | `server.js:2546` |
| POST | `/api/reminders` | عمومی | `server.js:2735` |
| GET | `/api/messages/edits` | عمومی | `server.js:2793` |
| POST | `/api/messages/undo` | عمومی | `server.js:2805` |
| POST | `/api/chat/summary` | عمومی | `server.js:2830` |
| GET | `/api/react-config` | عمومی | `server.js:2973` |
| GET | `/api/map-config` | عمومی | `server.js:2984` |
| GET | `/api/version` | عمومی | `server.js:3002` |
| GET | `/api/health` | عمومی | `server.js:3003` |
| GET | `/api/map-search` | عمومی | `server.js:3026` |
| GET | `/api/map-buildings` | عمومی | `server.js:3100` |
| POST | `/api/reactions` | عمومی | `server.js:3161` |
| GET | `/api/reactions/:msgId` | عمومی | `server.js:3190` |
| GET | `/api/reactions/:msgId/counts` | عمومی | `server.js:3209` |
| POST | `/api/report` | عمومی | `server.js:3226` |
| POST | `/api/forward` | عمومی | `server.js:3282` |
| POST | `/api/pin` | عمومی | `server.js:3328` |
| POST | `/api/poll/vote` | عمومی | `server.js:3382` |
| POST | `/api/checklist/toggle` | عمومی | `server.js:3398` |
| POST | `/api/schedule` | عمومی | `server.js:3414` |
| GET | `/api/link-preview` | عمومی | `server.js:3431` |
| POST | `/api/upload` | عمومی | `server.js:4003` |
| POST | `/api/gif/ingest` | عمومی | `server.js:4063` |
| GET | `/api/images` | عمومی | `server.js:4121` |
| POST | `/api/bot/post` | عمومی | `server.js:5033` |
| POST | `/api/chats/state` | عمومی | `server.js:5132` |
| POST | `/api/chats/read` | عمومی | `server.js:5179` |
| POST | `/api/chats/delete` | عمومی | `server.js:5199` |

## پروفایل و کاربر

| Method | Path | Auth | منبع |
|---|---|---|---|
| POST | `/api/profile/bio` | عمومی | `server.js:1511` |
| POST | `/api/profile/birthday` | عمومی | `server.js:1523` |
| POST | `/api/profile/emoji-status` | عمومی | `server.js:1541` |
| GET | `/api/profile/settings` | عمومی | `server.js:1797` |
| POST | `/api/profile/settings` | عمومی | `server.js:1804` |
| GET | `/api/profile/devices` | عمومی | `server.js:1920` |
| POST | `/api/profile/devices/revoke` | عمومی | `server.js:1942` |
| POST | `/api/profile/devices/revoke-others` | عمومی | `server.js:1952` |
| POST | `/api/profile-effect` | عمومی | `server.js:1969` |
| POST | `/api/profile/avatar` | عمومی | `server.js:2023` |
| DELETE | `/api/profile/avatar` | عمومی | `server.js:2043` |
| POST | `/api/profile/background` | عمومی | `server.js:2052` |
| POST | `/api/profile/background/url` | عمومی | `server.js:2073` |
| POST | `/api/profile/avatar/url` | عمومی | `server.js:2083` |
| GET | `/api/profile/username-available` | عمومی | `server.js:2172` |
| POST | `/api/profile/username` | عمومی | `server.js:2178` |
| POST | `/api/profile/phone/send-code` | عمومی | `server.js:2194` |
| POST | `/api/profile/phone` | عمومی | `server.js:2209` |
| POST | `/api/profile/delete-account/send-code` | عمومی | `server.js:2235` |
| POST | `/api/profile/delete-account` | عمومی | `server.js:2247` |
| GET | `/api/users/search` | عمومی | `server.js:2570` |
| GET | `/api/user/sessions` | عمومی | `server.js:2596` |
| POST | `/api/user/sessions/:id/terminate` | عمومی | `server.js:2605` |
| POST | `/api/user/sessions/terminate-others` | عمومی | `server.js:2606` |
| GET | `/api/user/:username` | عمومی | `server.js:2607` |
| GET | `/api/user/:username/media` | عمومی | `server.js:2619` |
| GET | `/api/user/:username/common-groups` | عمومی | `server.js:2653` |
| POST | `/api/user/:username/block` | عمومی | `server.js:2656` |
| POST | `/api/user/:username/unblock` | عمومی | `server.js:2664` |
| PATCH | `/api/user/:username/contact` | عمومی | `server.js:2671` |
| DELETE | `/api/user/:username/contact` | عمومی | `server.js:2681` |
| POST | `/api/user/:username/report` | عمومی | `server.js:2689` |
| POST | `/api/user/:username/clear-history` | عمومی | `server.js:2690` |
| DELETE | `/api/user/:username` | عمومی | `server.js:2691` |
| PATCH | `/api/user/me` | عمومی | `server.js:2694` |
| GET | `/api/user/username-available` | عمومی | `server.js:2760` |
| GET | `/api/user/me/avatars` | عمومی | `server.js:2765` |
| GET | `/api/user/privacy/:key` | عمومی | `server.js:2766` |
| POST | `/api/user/privacy/:key` | عمومی | `server.js:2770` |
| GET | `/api/user/notifications` | عمومی | `server.js:2775` |
| PATCH | `/api/user/notifications` | عمومی | `server.js:2778` |
| GET | `/api/user/auto-delete` | عمومی | `server.js:2783` |
| POST | `/api/user/auto-delete` | عمومی | `server.js:2784` |
| GET | `/api/user/storage` | عمومی | `server.js:2785` |
| POST | `/api/user/cache/clear` | عمومی | `server.js:2786` |
| GET | `/api/user/chat-settings` | عمومی | `server.js:2787` |
| PATCH | `/api/user/chat-settings` | عمومی | `server.js:2788` |
| GET | `/api/user/language` | عمومی | `server.js:2789` |
| POST | `/api/user/language` | عمومی | `server.js:2790` |
| GET | `/api/users/exists/:username` | عمومی | `server.js:3723` |

## تماسها

| Method | Path | Auth | منبع |
|---|---|---|---|
| GET | `/api/calls/config` | عمومی | `server.js:1843` |
| POST | `/api/calls/token` | عمومی | `server.js:1847` |
| POST | `/api/calls/log` | عمومی | `server.js:1897` |

## مدیریت

| Method | Path | Auth | منبع |
|---|---|---|---|
| POST | `/api/admin/premium` | عمومی | `server.js:2320` |
| POST | `/api/admin/displayname` | عمومی | `server.js:2332` |
| GET | `/api/admin/requests` | عمومی | `server.js:2362` |
| POST | `/api/admin/requests/:id` | عمومی | `server.js:2367` |
| GET | `/api/admin/stats` | عمومی | `server.js:2466` |
| GET | `/api/admin/users` | عمومی | `server.js:2480` |
| GET | `/api/admin/reports` | عمومی | `server.js:2485` |
| POST | `/api/admin/reports/:id/ignore` | عمومی | `server.js:2494` |
| POST | `/api/admin/reports/:id/delete-message` | عمومی | `server.js:2505` |
| POST | `/api/admin/restrict` | عمومی | `server.js:2523` |
| POST | `/api/admin/impersonate` | عمومی | `server.js:2871` |
| POST | `/api/admin/promote` | عمومی | `server.js:2886` |
| GET | `/api/admin/user/:username/files` | عمومی | `server.js:2910` |
| POST | `/api/admin/ban` | عمومی | `server.js:2934` |
| POST | `/api/admin/reset-password` | عمومی | `server.js:2950` |
| GET | `/api/admin/user/:username/rooms` | عمومی | `server.js:3851` |
| GET | `/api/admin/room/messages` | عمومی | `server.js:3878` |
| GET | `/api/admin/audit` | عمومی | `server.js:3886` |
| GET | `/api/admin/bots` | عمومی | `server.js:4911` |
| POST | `/api/admin/bots` | عمومی | `server.js:4926` |
| POST | `/api/admin/bots/:username/rotate-key` | عمومی | `server.js:4970` |
| POST | `/api/admin/bots/:username/revoke-keys` | عمومی | `server.js:4987` |
| POST | `/api/admin/bots/seed-channels` | عمومی | `server.js:5005` |

## هوش مصنوعی

| Method | Path | Auth | منبع |
|---|---|---|---|
| POST | `/api/ai/translate` | عمومی | `server.js:2713` |
| POST | `/api/ai/transcribe` | عمومی | `server.js:2724` |
| POST | `/api/ai/action` | عمومی | `server.js:2746` |
| POST | `/api/ai` | عمومی | `server.js:3465` |
| GET | `/api/ai/config` | عمومی | `server.js:3516` |
| POST | `/api/ai/consent` | عمومی | `server.js:3535` |
| POST | `/api/ai/digest` | عمومی | `server.js:3568` |
| GET | `/api/ai/digest/schedules` | عمومی | `server.js:3670` |
| POST | `/api/ai/digest/schedules` | عمومی | `server.js:3675` |
| DELETE | `/api/ai/digest/schedules/:id` | عمومی | `server.js:3689` |

## ذخیرهها

| Method | Path | Auth | منبع |
|---|---|---|---|
| GET | `/api/saved` | عمومی | `server.js:2857` |
| POST | `/api/saved` | عمومی | `server.js:2861` |
| GET | `/api/bookmarks` | عمومی | `server.js:3626` |
| POST | `/api/bookmarks` | عمومی | `server.js:3635` |
| DELETE | `/api/bookmarks/:id` | عمومی | `server.js:3651` |
| POST | `/api/bookmarks/note` | عمومی | `server.js:3659` |

## گروهها

| Method | Path | Auth | منبع |
|---|---|---|---|
| POST | `/api/groups` | عمومی | `server.js:4179` |
| POST | `/api/groups/:id/join` | عمومی | `server.js:4215` |
| POST | `/api/groups/:id/leave` | عمومی | `server.js:4232` |
| POST | `/api/groups/:id/delete` | عمومی | `server.js:4242` |
| GET | `/api/groups/:id/members` | عمومی | `server.js:4253` |
| POST | `/api/groups/:id/members` | عمومی | `server.js:4268` |
| POST | `/api/groups/:id/role` | عمومی | `server.js:4285` |
| POST | `/api/groups/:id/kick` | عمومی | `server.js:4300` |
| POST | `/api/groups/:id/avatar` | عمومی | `server.js:4314` |
| GET | `/api/groups/:id/invite` | عمومی | `server.js:4330` |
| POST | `/api/groups/join/:token` | عمومی | `server.js:4338` |
| GET | `/api/groups/search` | عمومی | `server.js:4351` |
| GET | `/api/groups/explore` | عمومی | `server.js:4372` |
| PATCH | `/api/groups/:id` | عمومی | `server.js:4383` |
| GET | `/api/groups/:id/settings` | عمومی | `server.js:4488` |
| PATCH | `/api/groups/:id/settings` | عمومی | `server.js:4526` |
| GET | `/api/groups/:id/admins` | عمومی | `server.js:4566` |
| POST | `/api/groups/:id/admins/:username` | عمومی | `server.js:4588` |
| DELETE | `/api/groups/:id/admins/:username` | عمومی | `server.js:4619` |
| POST | `/api/groups/:id/restrict/:username` | عمومی | `server.js:4637` |
| GET | `/api/groups/:id/invite-links` | عمومی | `server.js:4665` |
| POST | `/api/groups/:id/invite-links` | عمومی | `server.js:4678` |
| DELETE | `/api/groups/:id/invite-links/:token` | عمومی | `server.js:4707` |
| GET | `/api/groups/:id/join-requests` | عمومی | `server.js:4721` |
| POST | `/api/groups/:id/join-requests/:username` | عمومی | `server.js:4737` |
| GET | `/api/groups/:id/banned` | عمومی | `server.js:4754` |
| POST | `/api/groups/:id/banned/:username` | عمومی | `server.js:4762` |
| GET | `/api/groups/:id/log` | عمومی | `server.js:4782` |
| GET | `/api/groups/:id/media` | عمومی | `server.js:4792` |
| POST | `/api/groups/:id/transfer` | عمومی | `server.js:4819` |
| GET | `/api/groups/username-available` | عمومی | `server.js:4840` |

## WebSocket

پیامها از طریق `type` در `server.js` هدایت میشوند: `message`, `history`, `delete-message`, `reaction`, `typing`, `call:invite|accept|decline|end|busy`, `ping` و غیره.
