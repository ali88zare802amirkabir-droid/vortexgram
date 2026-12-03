# Entity panels polish report

Branch `feature/telegram-info-edit`. Scope: `public/tg/*.js`, `public/tg/telegram-native.css`,
`public/qr.js`, and only the asset wiring needed for those files. No shell, chat list, bubbles,
Settings, theme engine, auth, `.gitignore`, or backend business logic was changed. No files deleted.
No push performed.

## Design contract (locked before implementation)
Telegram supplies the information structure and interaction order. VortexGram supplies every visual
decision: glass surfaces, `#7C5CFC` violet, `#00D4FF` cyan, `#0D0D0F` background, Vazirmatn, RTL, and
existing `--vx-*` / `--surface-*` / `--primary-rgb` tokens. No Telegram blue and no flat white surface
was introduced. Only CSS transitions/keyframes and the Web Animations-free Web APIs (requestAnimationFrame,
pointer/touch events) were used — no animation library and no CDN.

## Phases, commits and verification
| Phase | Commit | Result |
|---|---|---|
| 0 — tabs overflow, bidi rows, alignment | `2bbf1bf` | `test-polish-phase0.js` 18/18 |
| 1 — live hero with dynamic colour and collapse | `ffd7a15` | `test-polish-phase1.js` 16/16 |
| 2 — glass depth tokens and light edges | `818c7a5` | `test-polish-phase2.js` 13/13 |
| 3 — micro-interactions, sheets drag-dismiss, skeletons | `5146b59` | `test-polish-phase3.js` 14/14 |
| 4 — sliding tab indicator, media grid, empty states | `c4176b4` | `test-polish-phase4.js` 11/11 |
| 5 — avatar gallery gestures, branded QR | `784133f`, `1c480dc` | `test-polish-phase5.js` 12/12, `test-user-qr.js` 10/10 |
| 6 — apply finish to group, channel, bot | `ca47a65` | `test-polish-phase6.js` 13/13 |
| 7 — a11y/perf floor | `0d7c236` | `test-polish-phase7.js` 10/10 |

Regression suite after the final phase: `test-telegram-native.js` 109/109, `test-profile-edit.js` 8/8,
`test-entity-info.js` 4/4, `test-group-management.js` 8/8, `test-bot-info.js` 4/4, and all seven
user-info feature suites green. eslint: 0 errors. Encoding check: 0 issues.

## What each phase changed
- **0:** smooth tab strip with snap + mask fades; active tab auto-centred; `<bdi dir=ltr>` isolation for
  username/phone/links; equal-height rows; short «کپی شد» flash on copy.
- **1:** 128/112px avatar with a slow violet→cyan conic ring and soft glow; local canvas sampling of the
  avatar tint drives a blurred, masked hero aura; scroll collapse drives one `--vx-c` variable for the
  hero, mini-avatar and header status line; badges are glass capsules with a restrained shine; online dot pulses.
- **2:** one token block for spacing, radius, shadow and a 1px light edge built with `mask-composite`;
  cards blur/saturate their backdrop; pointer position drives a radial highlight.
- **3:** spring press + ripple on buttons, gradient toggle knob, 30ms stagger, sheets open with
  blur+scale+slide, mobile drag-to-dismiss with velocity, shimmer skeletons, short vibration only on
  successful important actions (and only when the browser supports it).
- **4:** gradient sliding underline, count-up chips in gradient pills, square media grid with blur-up,
  horizontal swipe between tabs, long-press media preview, and a distinct local SVG empty state per tab.
- **5:** gallery pinch-zoom, double-tap zoom, drag-down close and swipe; QR modules rounded and filled
  with a brand gradient plus a small centre logo — independently decoded back to the real profile URL;
  real SVG download and native/copy share actions.
- **6:** the same finish on group, channel and bot heroes and management rows; group-only and channel-only
  field sets remain distinct (verified in both viewports).
- **7:** 44px minimum touch targets, visible focus rings, Tab trap inside user-panel sheets, 13.88:1 body
  contrast, transform-only shimmer, `@supports` fallback when backdrop-filter is unavailable, and
  reduced-motion opt-out for every authored animation.

## Screenshots
`artifacts/screenshots/polish/` contains before + phase0…phase7 captures at 1440×900 and 390×844 for
user info, more sheet, group info, group edit, channel info and bot info. Feature screenshots remain in
`artifacts/screenshots/user/`.

## Limitations / not done
- The bundled UIZZE detector was unavailable in this session (`bundled detector not found`), so the
  finish gate was run manually against the craft floor: rendered both breakpoints, inspected screenshots,
  and fixed objective issues (clipped tabs, misaligned bidi rows, stacked listeners, self-mute on a
  non-existent room, double-tap being closed by a second click handler, focus-jump in sheets).
- No reference image generation or paid UIZZE MCP was used; no external network was needed.
- The skill setup created `.agents/skills/frontend-design/` untracked; it is project-local skill cache
  and is not part of the deliverable. No tracked project file was deleted.

## Deliverable
`artifacts/VortexGram_Telegram_Interface_Final.zip` — Deflate level 9, **1,698,301 bytes**, 172 entries.
Includes the changed source files, tests, docs and compact WebP screenshots (one per unique capture, desktop
captures downscaled to 900px, mobile kept at 390px; `map.json` records the original hash mapping). Original
PNG screenshots remain on disk. Excludes `node_modules`, `.git`, `.env`, secrets, caches and temp DBs.
