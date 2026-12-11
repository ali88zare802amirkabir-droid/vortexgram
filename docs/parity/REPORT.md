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
| F | **One floating shell on every screen** — three glass pieces (leading / title capsule / trailing) over a page surface that scrolls underneath, plus the floating tab pill on root screens only. Replaces the full-width opaque headers, the grey search rectangle and the per-screen bars | `public/tg/screenshell.css` · `public/app.js` · `public/index.html` |

Versions bumped so the service worker cannot serve stale assets:
`vortex-v439`, the shell/chat-list stylesheets (`shell.css?v=31`,
`tg/screenshell.css?v=2`) and the SW precache list re-pointed at the real
`index.html` URLs.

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

`node scripts/lint-theme.js` → 20 files, **0 violations** (no colour literal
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

### Shell gate

`node scripts/measure-shell.js` writes `docs/parity/shell.spec.md` (normative
values + a machine-readable block) from the running build, and
`node scripts/verify-shell.js` re-measures every screen in Night and Day, RTL
and LTR — **44 runs, 0 failures**. Per run it asserts:

| Check | Contract |
|---|---|
| shell root | the page's header selector exists, is a flex row and floats (`absolute`/`fixed`, or inside an `absolute` layer for the chat list and thread) |
| header geometry | `x = 10`, `y = 8`, `w = viewport − 20`, `h = 44`, `gap = 8` (each ±0.5 px) |
| pieces | every visible leading/title/trailing piece is 44 px tall |
| page surface | painted exactly `--tg-bg` (the thread exactly `--tg-chat-bg`) |
| opaque chrome | no full-width opaque `absolute/fixed/sticky` band in the header or footer zone |
| tab bar | present with `h = 62`, `x = 10`, `bottom = 8` on roots; absent on every pushed screen |
| content | first row clears the header, scroll content clears the pill/footer, composer inside the viewport, thread messages padded past the header |
| info rows | label before value in the DOM **and** above it, same shell for every row, 13/16 type, single-line LTR values, wrapping descriptions |
| mirroring | back/actions swap sides between `dir=rtl` and `dir=ltr` |

Geometry from the running build:

| Slot | Value |
|---|---|
| header height / top / side inset / gap | 44 / 8 / 10 / 8 px |
| leading, title, trailing piece | 44 px tall |
| pill | 62 px tall, 10 px inset, 8 px above the safe area |
| Night | page `#000`, thread `#0b0b0c`, glass `rgba(44,48,62,.56)` + `blur(24px) saturate(1.8)`, hairline `rgba(255,255,255,.13)` |
| Day | page `#efeff4`, thread `#fff`, glass `rgba(242,242,247,.88)`, hairline `rgba(0,0,0,.08)` |

Screenshots: `node scripts/capture-shell.js` →
`screenshots/shell-1.0.0/<theme>-<dir>-<screen>.png` (11 screens × 2 themes ×
2 directions = 44), assembled by `python scripts/build-contact-sheet.py` into
`docs/parity/contact-night.png` and `docs/parity/contact-day.png`, which were
reviewed before writing this report.

Other suites: `verify-final-panels` 138/138 · `test-telegram-native` 111/111 ·
`verify-glass-chrome` 65/65 · `node --check` clean on all public/scripts/server
JS. Two earlier gates carried pre-shell constants and were re-pointed at the
live contract, not loosened: `verify-glass-chrome` now derives the chat-list
chrome height from the rendered `.cl-top` (+ the same 8 px gap) instead of hard
coding 152/162, and `test-telegram-native` accepts 44 px for the four entity
info headers (the shared shell header) while edit sheets keep 50–62 px.
Pre-existing failures in `npm test` (security/.env, db, aifeatures, calls) and
`test-sw-version` (expects an explicit update message; `pwa.js` reloads on
`controllerchange`) are unrelated and were not touched.

## Provenance — what is exact and what is not

| Kind | Examples | Confidence |
|---|---|---|
| **Source-exact** | Night palette (`#000`, `#1c1c1d`, `#2c2c2e`, `#98989e`, `#3e88f7`, `#eb5545`, `#545458` @ .55, outgoing `#61bcf9→#0088ff`, incoming `#1d1d1d` @ .9), Day palette (`#0088ff`, `#efeff4`, `#f2f2f2` @ .9, `#c8c7cc`, `#ff3b30`, `#8e8e93`, `#6d6d72`, `#e1ffc7`, `#ffffff`, `#004bad`, switch `#e9e9ea`/`#35c759`), segmented-control geometry, 51×31 switch. Info rows put the label above the value (`ItemListTextWithLabelItem.swift:274-276`) | `tokens.css` carries a `DefaultDark/DayPresentationTheme.swift` `file:line` next to each value |
| **Photo-sampled** | Channel bottom-bar geometry: circle = capsule height, gap ≈ 0.27 × diameter, side inset ≈ 0.4 × diameter, bottom inset ≈ 0.2 × diameter, implemented at 44 px | measured from `docs/parity/ref/ref-bottom.png`; no source line |
| **Approximate** | Glass material: `rgba(44,48,62,.56)` Night / `rgba(242,242,247,.88)` Day, `blur(24px) saturate(1.8)`, border `rgba(255,255,255,.13)`/`rgba(0,0,0,.08)`, shadow `0 8px 22px` | Telegram iOS exposes no blur/alpha constants; values tuned against the screenshots |
| **Approximate** | Header 44 px at 8 px + safe area with an 8 px gap, 10 px side inset, 62 px pill | the nav-bar height is the iOS platform value; the gaps/insets are matched to the Telegram screenshots, not extracted |
| **Approximate** | Row heights (76 px chat row, 44/64 px info rows), avatar sizes, pill insets | derived layout, marked "derived" in the spec files |
| **Not in the source** | Own-profile action row (one card, three equal columns), profile-edit form layout, settings profile block, channel facts rows (`N مشترک`, link, description) | the iOS checkout used for provenance contains themes and geometry, not these screen layouts; built from the photo references and Telegram UI conventions |
| **Not available** | Call screen (`LIVEKIT_ENABLED` off), any OTP/SMS screen | outside this scope |

## Deliberate deviations

- **Capsule chrome instead of full-width bars** — requested in review; recorded
  in `docs/parity/unify.spec.md`. Every screen now shares the same three floating
  pieces; no page paints an opaque bar top or bottom.
- **Chat-list tab fade** only at the scroll-end edge, so a partially visible
  next chip dissolves instead of being sliced mid-word while the active tab
  stays fully opaque.
- **Day palette is left source-locked.** Eight body-size pairs are below WCAG
  AA because Telegram ships those exact values. `docs/parity/contrast.md`
  reports the true ratios and a compliant alternative for each (e.g. Day
  secondary `#6c6c71`, Day accent label `#004bad`, destructive `#cf3030`,
  outgoing bubble gradient). Nothing was darkened silently.
- **Exception: Day active chat-list tab** uses `#004bad` instead of the Day
  accent so the selected label clears 4.5:1 on the 88 % glass capsule; Night
  keeps `#3e88f7`. Documented in `docs/parity/contrast.md`.
- **Info rows carry no coloured icon tile** — the Telegram row
  (`ItemListTextWithLabelItem`) has none; rows keep the 13 px label / 16 px
  value typography, descriptions wrap and machine-readable values (links,
  usernames) stay on one line with a copy affordance.
- **Avatar gradients, canvas-drawn colours, map tiles** are runtime values and
  exempt from the token gate; skin-preview swatches are whitelisted because
  they *are* the preview.
- **Outgoing/incoming bubbles stay physical** (mine right, theirs left, avatar
  captured in a 30 px gutter on the incoming side) in both directions; only
  the chrome mirrors. This is the existing thread contract, not a shell change.

## Reproduce

```bash
node scripts/lint-theme.js
node scripts/audit-styles.js --out docs/parity/audit-after.md --json docs/parity/audit-after.json
node scripts/verify-consistency.js        # writes screenshots/unify-1.0.0 + consistency.json
node scripts/contrast-report.js           # writes docs/parity/contrast.md
node scripts/measure-shell.js             # writes docs/parity/shell.spec.md
node scripts/verify-shell.js              # 44 shell runs
node scripts/capture-shell.js             # screenshots/shell-1.0.0/
python scripts/build-contact-sheet.py     # docs/parity/contact-night.png + contact-day.png
node scripts/verify-final-panels.js && node scripts/test-telegram-native.js && node scripts/verify-glass-chrome.js
```

Screens: `screenshots/unify-1.0.0/<theme>-<dir>-<screen>.png` and
`screenshots/shell-1.0.0/<theme>-<dir>-<screen>.png`
(`theme` = day|night, `dir` = rtl|ltr, 390×844 @ DPR 2). Both directories are
gitignored build output; the contact sheets in `docs/parity/` are the committed
review artifact.

## Out of scope (unchanged on purpose)

OTP/SMS, voice and video calls, mini-games, voice rooms, no new features;
server routes, socket protocol and stored data are untouched. The only
behavioural change is that the channel Mute/Unmute control now really flips
`state.chatState`, the pill label and the chat-list mute flag.
