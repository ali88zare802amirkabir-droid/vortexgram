# Unified UI rebuild — report (1.0.0)

Scope: rebuild the VortexGram interface as **one design system** that mirrors
Telegram iOS, without touching API, socket or data logic. Every screen, both
themes, both directions. Dates: work delivered against `public/` on top of
commit `08a6efd`.

## What was done

| Phase | Deliverable | Where |
|---|---|---|
| A | Inventory of every colour, gradient, glow, radius, type size and dashed border **before** any fix | `docs/parity/audit-before.md` · `scripts/audit-styles.js` |
| B | One value source: `public/tg/tokens.css` (Night / Day / Auto) is the only file allowed to hold hex/rgb. Flatten pass on cards, rows, page backgrounds; no coloured/glow shadows, no dashed borders, no navy/gradient page backgrounds. Lint gate | `public/tg/tokens.css` · `scripts/lint-theme.js` · `scripts/build-tokens.js` · `scripts/tokenize-css.js` · `scripts/flatten-surfaces.js` |
| C | Shared components: section/row list, profile hero, action row, segmented tabs, media grid, member row, empty state. One switch control, one source-backed shape | `public/tg/unify.css` · `public/style.css` · `public/group-settings.css` |
| D | Screens rebuilt: settings root + sub-pages, own profile, other-user profile, group info, channel info, bot/user sheets, channel bottom bar (Mute/Unmute replaces the composer when the viewer cannot post) | `public/tg/unify.css` · `public/tg/user-info.js` · `public/tg/group-info.js` · `public/app.js` |
| E | 52-shot matrix (13 screens × Night/Day × RTL/LTR × 390×844 @2), token-membership + clipping + contrast gates, re-audit, zip | `screenshots/unify-1.0.0/` · `docs/parity/consistency.json` · `docs/parity/contrast.md` · `docs/parity/audit-after.md` |

Versions bumped so the service worker cannot serve stale assets:
`vortex-v438`, every `?v=` query in `public/index.html` incremented.

## Measured evidence

`node scripts/verify-consistency.js` → `docs/parity/consistency.json`

| Gate | Result |
|---|---|
| screens rendered | 52 / 52 clean |
| computed colours not in `tokens.css` | 0 |
| radii outside the token scale | 0 |
| font sizes / weights outside the scale | 0 / 0 |
| gradients on page, card or row surfaces | 0 |
| glow shadows | 0 |
| dashed borders | 0 |
| list rows measured / clipped | 164 / **0** |
| page errors | 0 |

`node scripts/lint-theme.js` → 19 files, **0 violations** (no colour literal
outside `tokens.css`, no banned gradient/glow/dash).

`node scripts/audit-styles.js` before → after:

| Metric | Before | After |
|---|---|---|
| colour literals | 887 (2988 uses) | 907 (1314 uses) |
| gradients | 266 | 100 |
| glows | 247 | 26 |
| radii | 47 | 34 |
| font sizes | 45 | 30 |
| font weights | 10 | 7 |
| dashed borders | 14 | 0 |

The colour-literal count went **up** inside `tokens.css` (the palette now lives
there once) while its *uses* across the app dropped by more than half; every
other metric fell. The 100 gradients include mask-image fades for scroll edges,
which are not surface fills (`gradientsOffSurface = 0`).

Other suites: `verify-final-panels` 138/138 · `test-telegram-native` 111/111 ·
`verify-glass-chrome` 65/65 · `node --check` clean on all public/scripts/server
JS. Pre-existing failures in `npm test` (security/.env, db, aifeatures, calls)
are unrelated and were not touched.

## Provenance — what is exact and what is not

| Kind | Examples | Confidence |
|---|---|---|
| **Source-exact** | Night palette (`#000`, `#1c1c1d`, `#2c2c2e`, `#98989e`, `#3e88f7`, `#eb5545`, `#545458` @ .55, outgoing `#61bcf9→#0088ff`, incoming `#1d1d1d` @ .9), Day palette (`#0088ff`, `#efeff4`, `#f2f2f2` @ .9, `#c8c7cc`, `#ff3b30`, `#8e8e93`, `#6d6d72`, `#e1ffc7`, `#ffffff`, `#004bad`, switch `#e9e9ea`/`#35c759`), segmented-control geometry, 56 px top bar, 51×31 switch | `tokens.css` carries a `DefaultDark/DayPresentationTheme.swift` `file:line` next to each value |
| **Photo-sampled** | Channel bottom-bar geometry: circle = capsule height, gap ≈ 0.27 × diameter, side inset ≈ 0.4 × diameter, bottom inset ≈ 0.2 × diameter, implemented at 44 px | measured from `docs/parity/ref/ref-bottom.png`; no source line |
| **Approximate** | Glass material: `rgba(44,48,62,.56)` Night / `rgba(255,255,255,.64)` Day, `blur(24px) saturate(1.8)`, border `rgba(255,255,255,.13)`, shadow `0 8px 22px` | Telegram iOS exposes no blur/alpha constants; values tuned against the screenshots |
| **Approximate** | Row heights (76 px chat row, 44/64 px info rows), avatar sizes, pill insets | derived layout, marked "derived" in the spec files |
| **Not in the source** | Own-profile action row (one card, three equal columns), profile-edit form layout, settings profile block, channel facts rows (`N مشترک`, link, description) | the iOS checkout used for provenance contains themes and geometry, not these screen layouts; built from the photo references and Telegram UI conventions |
| **Not available** | Call screen (`LIVEKIT_ENABLED` off), any OTP/SMS screen | outside this scope |

## Deliberate deviations

- **Capsule chrome instead of full-width bars** — requested in review; recorded
  in `docs/parity/unify.spec.md`.
- **Chat-list tab fade** only at the scroll-end edge, so a partially visible
  next chip dissolves instead of being sliced mid-word while the active tab
  stays fully opaque.
- **Day palette is left source-locked.** Eight body-size pairs are below WCAG
  AA because Telegram ships those exact values. `docs/parity/contrast.md`
  reports the true ratios and a compliant alternative for each (e.g. Day
  secondary `#6c6c71`, Day accent label `#004bad`, destructive `#cf3030`,
  outgoing bubble gradient). Nothing was darkened silently.
- **Avatar gradients, canvas-drawn colours, map tiles** are runtime values and
  exempt from the token gate; skin-preview swatches are whitelisted because
  they *are* the preview.

## Reproduce

```bash
node scripts/lint-theme.js
node scripts/audit-styles.js --out docs/parity/audit-after.md --json docs/parity/audit-after.json
node scripts/verify-consistency.js        # writes screenshots/unify-1.0.0 + consistency.json
node scripts/contrast-report.js           # writes docs/parity/contrast.md
node scripts/verify-final-panels.js && node scripts/test-telegram-native.js && node scripts/verify-glass-chrome.js
```

Screens: `screenshots/unify-1.0.0/<theme>-<dir>-<screen>.png`
(`theme` = day|night, `dir` = rtl|ltr, 390×844 @ DPR 2).

## Out of scope (unchanged on purpose)

OTP/SMS, voice and video calls, mini-games, voice rooms, no new features;
server routes, socket protocol and stored data are untouched. The only
behavioural change is that the channel Mute/Unmute control now really flips
`state.chatState`, the pill label and the chat-list mute flag.
