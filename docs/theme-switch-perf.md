# Theme switch performance — diagnosis and fix report

Date: 2026-11-14

## 1) Cause (Step 0 diagnosis)

Theme switching was **not atomic** and rendered **piece-by-piece** with lag because:

1. **Non-atomic per-element color transitions (primary cause):** `html.vx-theme-transition` applied a 200ms transition to a small set of containers, but hundreds of other elements across `style.css/shell.css/group-settings.css/telegram-tokens.css/vortex.css` had their own `transition` rules on `background-color`, `color`, `border-color`, `box-shadow` (typically 120–320ms, various easings). When `data-theme` changed, CSS variables flipped globally and each element animated independently at its own timing → staggered, piecemeal visual updates (some parts still dark while others already light).
2. **Expensive repaint/composite during transition:** ~37 live DOM nodes with `backdrop-filter` (blurs up to 24–28px on nav/sidebar/chat-list/header/auth/panels/sheets) were recomposited as underlying colors changed over the transition window.
3. **No atomic primitive:** switch relied on CSS property interpolation per element instead of a single-frame update or View Transition cross-fade.
4. **Extra JS churn:** redundant storage writes/attribute updates and multiple `vx-design` event emissions per switch; `auth-neural` canvas redrew immediately on each event.
5. **Background layers:** body/grid/aurora backgrounds repainted broadly on theme change without isolation/containment.

Baseline evidence: `docs/theme-switch-perf-baseline.json` (5× per view, Playwright Chrome headless, 1440×900, rAF DOM sampling 800ms + `PerformanceObserver(longtask)`).

## 2) Fix (Steps 1–2)

### 2.1 Atomic switch (`public/design.js`, `public/design-system.css`)
- **View Transitions (supported browsers, motion allowed):** theme/appearance DOM mutations run synchronously inside `document.startViewTransition(...)`. Browser snapshots old/new states and cross-fades uniformly (`::view-transition-old/new(root)` 280ms ease, `mix-blend-mode: normal`, no flicker). During the callback `html.vx-theme-no-trans` suppresses all CSS transitions/animations so no per-element interpolation occurs.
- **Fallback (no VT support or `prefers-reduced-motion: reduce`):** instant single-frame switch. All transitions/animations suppressed via `html.vx-theme-no-trans` (`transition:none !important; animation-duration:0s !important` on `*, ::before, ::after`), apply mutations, force reflow, remove suppression after two `requestAnimationFrame`s → theme changes completely in one frame (no stagger).
- **Rapid/overlapping switches:** previous active View Transition is `skipTransition()`-ed; only latest state applies. VT promises (`ready/updateCallbackDone/finished`) are caught to avoid unhandled AbortError rejections. Fallback uses a generation token so only the latest scheduled unsuppress removes the class.
- **Removed** the old `html.vx-theme-transition` per-element 200ms color-transition block. No per-element theme color transition remains during switch (global suppression covers hover/active transitions during the atomic update). Normal hover/active transitions outside switches are unchanged.
- **First paint:** `vx-no-theme-transition` suppression retained; bootstrap/boot never resets theme.

### 2.2 JS work reduction
- `public/auth-neural.js`: theme-change redraw coalesced to a single `requestAnimationFrame` (deduped) and skipped when the animation loop is already running (palette read per frame); prevents multiple immediate redraws from burst `vx-design` events.
- DOM mutations remain the minimal set required (single `data-theme`/`data-theme-pref`/`color-scheme`/meta + existing look attributes). Pref/resolved persistence, storage keys, server-sync guards, and event semantics preserved (scripts/test-theme.js 11/11).

### 2.3 Render-cost reduction (`public/design-system.css`, `public/style.css`, `public/shell.css`, `public/group-settings.css`, `public/telegram-tokens.css`, `public/vortex.css`, `public/user-profile.css`)
- **`backdrop-filter` trimmed/capped:** large surfaces reduced from 24–28/40px to ~16px (auth card, chat header/composer/list head, panels/modals/sheets/toasts/menus); secondary surfaces to ~10–12px (dock/banner/AI/msg surfaces). Repeated chat elements: day separators no longer use backdrop blur (semi-transparent background/border retained). Appearance kept approximately the same.
- **Background isolation:** aurora radial gradients + base gradient moved onto the fixed `#vx-aurora` layer (`contain: strict; will-change: opacity; position: fixed; z-index: 0`); body uses a solid `var(--bg-0)` base; grid overlay kept on fixed `body::before` with `contain: strict` (isolated repaint). Theme change updates vars/layers without repainting the whole body background.
- **Containment:** `contain: paint` added to large fixed shell surfaces (`#nav-sidebar`, `.cl-head`, `.conv-head`, `.composer`) to limit repaint area.

## 3) Before/After measurements (5× average, Playwright Chrome headless, 1440×900)

| View | Metric | Before | After |
|---|---|---:|---:|
| Login | DOM settle/final (ms) | 209.5 / 259.5 | 82.7 / 82.7 |
| Login | Intermediate frames (inconsistent/stagger) | 6.0 | 0.0 |
| Login | Visual sample changes | 7.0 | 1.0 |
| Login | Max long task (ms, avg) | 0.0 | 0.0 |
| Login | Long tasks > 50ms (total, 5 runs) | n/a | 0 |
| Settings (نمایش و تم, logged-in) | DOM settle/final (ms) | 254.5 / 305.4 | 107.1 / 107.1 |
| Settings (نمایش و تم, logged-in) | Intermediate frames (inconsistent/stagger) | 5.4 | 0.0 |
| Settings (نمایش و تم, logged-in) | Visual sample changes | 6.4 | 1.0 |
| Settings (نمایش و تم, logged-in) | Max long task (ms, avg) | 15.6 | 19.6 |
| Settings (نمایش و تم, logged-in) | Long tasks > 50ms (total, 5 runs) | n/a | 1 |

**Notes:** DOM-state sampling shows the atomic update (0 intermediate/stagger frames, 1 state change). With View Transitions the visual presentation is a uniform whole-view cross-fade (~280ms) — no frame where part of the page is light and part dark. FPS during VT cross-fade window (~350ms, 5× login 1440): ~58.8 FPS avg (frames 16–23, 45.7–62.9 FPS) in headless Chrome. `prefers-reduced-motion: reduce` (and no-VT fallback) performs an instant single-frame switch (verified: no transition class left, DOM settles immediately, no errors). Console errors after fix: **0** (VT skip abort promises handled).

## 4) Visual/frame verification (no half-light/half-dark)

Interval screenshots captured at **0, 60, 120, 200, 300 ms** after switch (+ final) via Playwright (`page.screenshot`) — uniform cross-fade / no split frame:

- **login-1440**: screenshots\theme-switch-perf\login-1440-0ms.png, screenshots\theme-switch-perf\login-1440-60ms.png, screenshots\theme-switch-perf\login-1440-120ms.png, screenshots\theme-switch-perf\login-1440-200ms.png, screenshots\theme-switch-perf\login-1440-300ms.png, final: screenshots\theme-switch-perf\login-1440-final.png
- **login-390**: screenshots\theme-switch-perf\login-390-0ms.png, screenshots\theme-switch-perf\login-390-60ms.png, screenshots\theme-switch-perf\login-390-120ms.png, screenshots\theme-switch-perf\login-390-200ms.png, screenshots\theme-switch-perf\login-390-300ms.png, final: screenshots\theme-switch-perf\login-390-final.png
- **chatlist-1440**: screenshots\theme-switch-perf\chatlist-1440-0ms.png, screenshots\theme-switch-perf\chatlist-1440-60ms.png, screenshots\theme-switch-perf\chatlist-1440-120ms.png, screenshots\theme-switch-perf\chatlist-1440-200ms.png, screenshots\theme-switch-perf\chatlist-1440-300ms.png, final: screenshots\theme-switch-perf\chatlist-1440-final.png
- **chat-1440**: screenshots\theme-switch-perf\chat-1440-0ms.png, screenshots\theme-switch-perf\chat-1440-60ms.png, screenshots\theme-switch-perf\chat-1440-120ms.png, screenshots\theme-switch-perf\chat-1440-200ms.png, screenshots\theme-switch-perf\chat-1440-300ms.png, final: screenshots\theme-switch-perf\chat-1440-final.png
- **panel-1440**: screenshots\theme-switch-perf\panel-1440-0ms.png, screenshots\theme-switch-perf\panel-1440-60ms.png, screenshots\theme-switch-perf\panel-1440-120ms.png, screenshots\theme-switch-perf\panel-1440-200ms.png, screenshots\theme-switch-perf\panel-1440-300ms.png, final: screenshots\theme-switch-perf\panel-1440-final.png
- **settings-1440**: screenshots\theme-switch-perf\settings-1440-0ms.png, screenshots\theme-switch-perf\settings-1440-60ms.png, screenshots\theme-switch-perf\settings-1440-120ms.png, screenshots\theme-switch-perf\settings-1440-200ms.png, screenshots\theme-switch-perf\settings-1440-300ms.png, final: screenshots\theme-switch-perf\settings-1440-final.png
- **settings-390**: screenshots\theme-switch-perf\settings-390-0ms.png, screenshots\theme-switch-perf\settings-390-60ms.png, screenshots\theme-switch-perf\settings-390-120ms.png, screenshots\theme-switch-perf\settings-390-200ms.png, screenshots\theme-switch-perf\settings-390-300ms.png, final: screenshots\theme-switch-perf\settings-390-final.png
- **chatlist-390**: screenshots\theme-switch-perf\chatlist-390-0ms.png, screenshots\theme-switch-perf\chatlist-390-60ms.png, screenshots\theme-switch-perf\chatlist-390-120ms.png, screenshots\theme-switch-perf\chatlist-390-200ms.png, screenshots\theme-switch-perf\chatlist-390-300ms.png, final: screenshots\theme-switch-perf\chatlist-390-final.png

Additional: `screenshots/theme-switch-perf/reduced-motion-light.png` (instant fallback with `prefers-reduced-motion: reduce`).

## 5) Views exercised

- Login (1440×900, 390×844)
- Chat list (1440×900, 390×844, logged-in)
- Chat with messages/open conversation (1440×900, logged-in)
- Info panel (1440×900, logged-in, best-effort open)
- Settings → نمایش و تم (1440×900, 390×844, logged-in)

## 6) Regression & quality checks

- `scripts/test-theme.js`: **11/11 PASS, 0 FAIL** (persistence, pref/resolved, system follow, live auto, legacy migration, blocked storage fallback, cross-tab sync, no FOUC, logged-in local-not-overwritten-by-server). Results: `screenshots/theme-final/results.json`.
- Console errors (after VT-abort handling fix): **0** (clean perf run).
- `prefers-reduced-motion`: respected — instant single-frame switch, no animated VT.
- No API/business logic/ID changes.

## 7) Files changed (this fix)

- `public/design.js` — atomic theme/appearance switch (View Transitions cross-fade with sync mutations; instant fallback with transition suppression + forced reflow + 2×rAF; skip/last-wins; VT promise abort handling; generation-guarded unsuppress).
- `public/design-system.css` — removed per-element `vx-theme-transition`; added `vx-theme-no-trans` suppression and `::view-transition-old/new(root)` cross-fade; isolated aurora/background layers (`#vx-aurora`/`body::before`) with containment; simplified body base; added `contain: paint` to key shell surfaces; reduced backdrop blurs on unified surfaces.
- `public/auth-neural.js` — coalesced theme-change canvas redraw to single rAF (deduped, avoids redundant draws when animating).
- `public/style.css` — reduced/capped backdrop-filter blur on headers/composer/dock/banner/sheets/context/auth/ai surfaces; removed blur on repeated day separators.
- `public/shell.css` — capped glass blur via `min(...)`.
- `public/group-settings.css` — reduced backdrop-filter blur values; removed backdrop-filter transition on animated selector.
- `public/telegram-tokens.css` — reduced backdrop-filter blur values.
- `public/vortex.css` — reduced backdrop-filter blur values.
- `public/user-profile.css` — reduced backdrop-filter blur value.
- `docs/theme-switch-perf.md` — diagnosis + fix + before/after report.
- `docs/theme-switch-perf-baseline.json` — baseline measurements (before).
- `screenshots/theme-switch-perf/after.json` — after measurements + frame/screenshot manifest.

## 8) Encoding check

```
Scanned: 37 files in public
Files with issues: 0
Total issues: 0
OK: no BOM, no U+FFFD, no '???' sequences found.
```