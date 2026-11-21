# VortexGram / URIDOX Messenger — Real-production smoke test (2026-11-21)

Target: `https://vortexgram.onrender.com` · Browser: Playwright (Chrome headless), 2 independent contexts — A: 1440×900 dark, B: 390×844 light · Media: fake Chromium camera/mic · All times Iran local (UTC+3:30).

## 0. Version confirmation (required first)

`/api/health` → `{"status":"ok","version":"1.0.0","build":"a65ddf1","mediaStorage":"local-filesystem","durableMedia":false,"uploadsDir":"/app/public/uploads"}` (HTTP 200, `Cache-Control: no-store`).

- **No dedicated `/api/version` endpoint exists** — version/build are exposed via `/api/health`, so that was used.
- At test start local `HEAD` was `a65ddf1` (2026-11-21 06:52), i.e. production matched the checkout. During the run local `HEAD` moved to `f609ee9` (16:07); production still reports `a65ddf1` and serves `style.css?v=212`, `app.js?v=253`, `sw.js` cache `vortex-v317` (local files are `v213` / `v254` / `v318`). **The latest editor-polish commit is not live in production.** No commit was made by this test.

## Scenario results

| # | Scenario | Result | Evidence | Time |
|---|---|---|---|---|
| 1 | Server wake (first load after idle) | **PASS (with caveat)** | `01-landing-dark.png`; warm `/app` domcontentloaded 1.77–2.64 s, networkidle +0.9 s. One cold load measured **18.16 s** to domcontentloaded; before HTML arrives the browser shows no custom spinner/placeholder. Repeated `net::ERR_CONNECTION_CLOSED` from this host; local DNS pins to a working Cloudflare edge were needed. | 16:23 / 17:13 |
| 2 | Register / login / logout / session | **PASS** | `02-auth-screen.png`, `02-after-login.png`, `02-after-logout.png`; register 3 `smoke_*` accounts → 200; UI login 2.58 s; token survives reload and tab close; `POST /api/logout` → 200 and same token thereafter `/api/me` → **401**. Cookie flags verified in source (`HttpOnly; Secure; SameSite=Strict; Max-Age`) but not observable in browser `response.headers` (forbidden header) → WARN. | 16:12, 17:14–17:17 |
| 3 | Text A→B / B→A, order, time, seen, typing | **PASS** | `04-B-recv-A.png`, `04-A-recv-B.png`, `04-A-seen.png`, `04-A-typing.png`; delivery ~2.7 s each direction; order preserved; `HH:MM` timestamps; double-check tick after receiver opened room; `sendTyping(true)` → «کاربر در حال نوشتن…». | 16:52–16:59 |
| 3 | Edit / reaction / delete | **PASS** | `04-B-edited.png` (edit propagated), `04-B-reaction.png` (👍 + count 1), `04-B-after-delete.png` (deleted for both). | 16:59–17:00 |
| 3 | Reply | **NOT VERIFIED** | The inline `[data-a=reply]` button is `display:none` in `style.css`; the hover rail click could not be completed reliably (see `04-reply-fixed.png`, note `forward-items`). Message itself did deliver. | 18:45 |
| 3 | Forward | **PARTIAL** | Send dialog opened with recipient list (`note forward-modal`: «ارسال به…» → URIDOX AI / smoke_b_…), `04-forward-modal.png`, but final recipient selection could not be automated → end-to-end forwarding NOT VERIFIED. | 17:00 |
| 4 | Files: vertical/horizontal/5 MB image, video, PDF, MP3, WAV | **PASS** | `04-file-*.png` (7 screenshots) — all uploaded (HTTP 200) and rendered as message cards in the receiver, sizes shown in Persian (۱۴ کیلوبایت, ۵۳۲ کیلوبایت, …). | 17:43–17:44 |
| 4 | Album / caption-above / spoiler received | **PASS** | `05-B-album-confirmed.png` and `04-file-voice.wav.png` show the two-image album with caption above and spoiler (eye-off) on receiver. | 17:43 / 17:49 |
| 4 | Open / download / play in second browser | **NOT VERIFIED** | File cards expose `.file-dl`, but click was intercepted / outside viewport in headless; video playback evaluate crashed the Playwright driver. Media had to be sent via gallery for inline player; fresh context did not render those messages inline. | 17:44–17:57 |
| 4 | 5-minute idle durability | **PASS (same process)** | Upload `/uploads/1795271369222-58b476c9e0474fc389fdfcf68ec617af.png` → 200/13,907 B at t0 and **200/13,907 B after 519 s**; `/api/health` still `local-filesystem`, `durableMedia:false`. | 17:59 → 18:08 |
| 5 | Send dialog: original/compressed, album/single, caption, spoiler, silent | **PASS** | `05-send-dialog.png`, `05-dialog-options.png`, note `send-options-default`: compress=true, album=true, captionAbove=false, silent=false, spoiler=false. Toggled captionAbove/silent/spoiler and sent; receiver got caption-above + spoiler. | 17:43 |
| 5 | Editor (crop / rotate / pen / censor) | **NOT TESTED** | Edit button exists in the preview modal (`[data-edit-id]` / aria-label «ویرایش») but interactions were not driven. Production build predates the latest editor polish commit. | — |
| 6 | Media viewer / video player (play + seek) | **NOT VERIFIED** | Attempts logged `6-media-viewer` / `6-video-play-seek` FAIL; headless driver crashed on video evaluate. See `06-lightbox-min.png` (no inline image in restored history). | 17:44–17:57 |
| 7 | Calls: ring → accept → media → hangup | **PARTIAL / media FAIL** | `07-outgoing.png`, `07-incoming.png`, `07-connected.png`; `/api/calls/config` → `enabled:true`, `wss://meet-jdv715vs.livekit.cloud`. Ring and accept PASS; caller once reached `state:"connected"`, `peerJoined:true`, 1 participant. Callee stayed `signalReconnecting`; console: `WebSocket connection to wss://meet-jdv715vs.livekit.cloud/rtc/v1?...` → `net::ERR_TIMED_OUT`. Direct `curl` to that host also times out (40 s). `getStats` unavailable (no RTCPeerConnection exposed) → **audio stream NOT VERIFIED**. | 18:08–18:22 |
| 8 | Privacy matrix (number / last seen / photo) | **PARTIAL** | `GET /api/user/privacy/{phone,lastSeen,profilePhoto}` → all 200 with defaults `everyone` (16:54). Full two-user UI matrix (what B sees about A and vice versa, before/after setting `nobody`/`contacts`) NOT TESTED. | 16:54 |
| 9 | Reconnect after `context.setOffline(true)` | **PASS (with caveat)** | `09-offline.png`, `09-after-reconnect.png`; message sent while offline appeared locally, and after reconnect the receiver got it. No explicit persistent-queue indicator was observed, so "queued vs optimistic resend" is not distinguished. | 16:54 / 17:00 |
| 10 | Notifications, PWA, RTL | **PASS (partial)** | `10-pwa-dark.png`, `10-app-light.png`; SW registered/activated/controlling; manifest 200; `dir=rtl`, `lang=fa`; `Notification.requestPermission()` → granted. `beforeinstallprompt` did not fire (normal in desktop headless) → install flow NOT TESTED; SW update flow NOT TESTED. | 18:25 |
| 11 | Console / network / 4xx-5xx / CSP / speed | **PASS with notes** | HARs: `A.har` 122 entries, `B.har` 158 entries, **0 responses ≥400**, all hosts same-origin + WSS. Only console error: **CSP blocked inline script on landing** (details in bugs). Lighthouse: **NOT AVAILABLE** (no CLI/DevTools access in this environment). | 16:32–17:13 |
| 12 | Security headers & XSS input | **PASS** | Notes `headers-landing`, `headers-app`, `csp-full`: HSTS `max-age=31536000; includeSubDomains`, CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` all present. XSS payload `<script>window.__smokeXSS=1</script>` in a message rendered as `&lt;script&gt;…`, no script node, `window.__smokeXSS` undefined → `12-xss.png`. Display-name XSS NOT TESTED. | 17:13, 17:00 |
| 13 | Cleanup | **PASS** | All three `smoke_a/b/c_11211612` accounts deleted; login attempt for each now → 401 (`13-verify-gone-*`). No real user data touched. | 18:47 / 18:51 |

**Rate limiting:** no HTTP 429 was observed anywhere (all requests paced ≥2.2 s; three requests returned 0/transport errors due to the local TLS/DNS issue, not 429). No retries were performed against 429 responses (none occurred).

## Bugs / issues (with severity and reproduction)

1. **مهم — LiveKit media path not established from production client (environment-dependent).** Ringing and invite/accept work, but one peer stayed in `signalReconnecting` and the signaling WebSocket to `wss://meet-jdv715vs.livekit.cloud/rtc/v1` timed out (`net::ERR_TIMED_OUT`); direct TCP/HTTPS to that host also timed out from this machine. Reproduce: log in as two users, open the same DM, call, accept, wait 30 s → no stable two-way media; console shows the timeout. Likely local network/CDN reachability rather than a server defect (caller connected once), **but two-way audio could not be proven**. If reproducible from another network, check TURN credentials and LiveKit deploy.

2. **مهم — media is ephemeral on Render (`durableMedia:false`).** `/api/health` reports `mediaStorage:"local-filesystem"`. In a fresh session, a restored message rendered «فایل در دسترس نیست» (`6-history`, `06-lightbox-min.png`) — consistent with a process restart wiping `public/uploads`. Reproduce: upload a file, force a service restart/redeploy, reopen the chat → file unavailable. Fix: set `R2_*` **and** `R2_PUBLIC_BASE` as described in AGENTS.md. (The 5-minute no-restart test itself passed.)

3. **جزئی — CSP blocks an inline script on the landing page on every load.** Console error: `Executing inline script violates … script-src 'self' 'sha256-lcnoben…'`; the browser suggests hash `sha256-MjnHriIIh7vDrL3Sm8sEV2NFDv13jAfy+aMRbAev7cY=`. Source: `public/landing.html:21` theme-preference migration. Reproduce: open `https://vortexgram.onrender.com/` in a fresh incognito page → one console error. Fix: move the bootstrap into `theme-boot.js` or add the correct hash to `script-src`.

4. **جزئی — PWA install banner overlays the composer send button at 390 px.** Playwright could not click `#composer-send` because `#pwa-banner .pwa-banner-close` intercepted pointer events; visible in `04-B-recv-A.png`. Reproduce: log in at 390×844, try to send without dismissing the banner. Fix: reserve bottom space or make the banner non-blocking/dismiss automatically.

5. **جزئی — production deployment lags local HEAD.** Health build `a65ddf1`, production static assets `style.css?v=212` / `app.js?v=253` / SW `vortex-v317`; local HEAD after 16:07 is `f609ee9` with `v213` / `v254` / `v318`. Reproduce: compare `/api/health` with `git rev-parse HEAD` and fetched asset versions. The newest editor-polish work is therefore not covered by this production smoke test.

6. **اطلاعاتی (not an app bug) — unstable egress from the test host.** DNS for `vortexgram.onrender.com` returned an edge IP whose TLS handshake failed (`ERR_CONNECTION_CLOSED`); pinning to the earlier working edge (`216.24.57.18`) made the browser stable. Several early script failures and Playwright driver crashes (`EPIPE`) came from this, not from the application.

## Explicitly not tested / not provable here

- Lighthouse performance score (no Lighthouse CLI/DevTools bridge).
- Actual bidirectional audio quality and `getStats` byte counters in the call (LiveKit signaling unreachable from this host).
- Media viewer / inline video play + seek after a fresh page load (browser driver crashes; restored history rendered a "file unavailable" placeholder).
- Reply end-to-end, forward end-to-end, download event, display-name XSS, full privacy matrix UI, editor crop/rotate/pen/censor interactions.
- PWA install prompt, service-worker update, push-notification delivery (only permission state was checked).
- File-size quota / 429 behaviour (no 429 was triggered; no deliberate probing was done, as instructed).

## Evidence

All artifacts are in this folder: `results.jsonl` (170 timestamped records), `notes.jsonl` (DOM/header/HAR/call diagnostics), `A.har`, `B.har`, `recon*.har`, ~45 PNG screenshots, `accounts.json` (credentials of deleted test accounts), and the Python harness files are in `C:\Users\PC-ali\AppData\Local\Temp\opencode\`. No commit was created.
