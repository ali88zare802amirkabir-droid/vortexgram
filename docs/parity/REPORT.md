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
| G | **One menu / sheet component** — `VXMenu` replaces every ad-hoc popover: new-chat “+”, channel “…”, profile sheet, chat-row and contact menus, message context / send / attach / forward / pencil / avatar menus, group-info “more”, folder flyout. Desktop popover anchored to the trigger, mobile bottom sheet, one L3 glass surface | `public/tg/menu.js` · `public/tg/menu.css` |
| H | **Desktop layout** — `>=700px` icon rail + list + thread (no bottom pill), `>=1100px` 240 sidebar + 340 docked info, `>=1500px` capped/centred 1440; 56px glass toolbar per pane; settings master/detail max 720 | `public/tg/desktop.css` · `public/tg/tokens.css` |
| I | **Visual language** — L0–L3 surface ladder, 999/20/14/28 radii, one hairline spec, blue→indigo accent gradient only for the active row and primary actions; normative in the shell spec | `public/tg/tokens.css` · `docs/parity/shell.spec.md` |

Versions bumped so the service worker cannot serve stale assets:
`vortex-v442`, the shell/chat-list stylesheets (`shell.css?v=31`,
`tg/screenshell.css?v=2`, `tg/menu.css?v=3`, `tg/menu.js?v=3`,
`tg/desktop.css?v=3`) and the SW precache list rebuilt from the real
`index.html` URLs (it had drifted one version behind and was missing
`tg/menu.*` / `tg/desktop.css`, which makes `cache.addAll` reject and leaves
no offline shell).

## Phase 2 — menus, desktop, one visual language

### A. Every menu is the same component

`VXMenu.open({ id, anchor, point, rect, placement, ariaLabel, headerHTML,
prefixNode, bodyNode, className, items, onClose })` is the only menu API
(`public/tg/menu.js`). Items carry `icon`, `label`, `danger`, `primary`,
`checked`, `disabled`, `cancel`, `separatorBefore`, `children`/`onChildren` and
`onSelect`. Behaviour:

- desktop (`>=700px`): popover placed below the anchor, flipped above when
  there is no room, clamped 8px inside the viewport; RTL mirrors the inline
  edge; `placement:'side'` is used by the folder flyout; it scales in from the
  anchor origin (`scale(.96) → 1`, 140ms);
- mobile (`<700px`): bottom sheet with a 36×4 grabber, 28px top radius,
  drag-to-dismiss (>90px) and a scrim;
- one focus trap: `Tab`/`Shift+Tab` cycle, `↑`/`↓` move, `Home`/`End` jump,
  `Enter`/`Space` activate; `Esc`, outside `pointerdown` and a resize across
  the breakpoint close it; the panel is a programmatic focus target with no
  outline, so pointer-opened menus do not paint a ring on their first row;
- roles: `menu`/`menuitem` on desktop, `dialog`+`aria-modal` on the sheet;
- destructive rows are red text + icon with a tinted red hover; only a primary
  action may use the accent gradient; separators are hairlines, never
  per-item borders; every label is `text-align:start` with the icon at the
  inline start; reduced-motion disables the scale/slide.

Every previous menu builder was migrated (`openPencilMenu`, `openNewMenu`,
`openSendMenu`, `openChatMenu`, `openOwnProfileMenu`, `contactActionSheet`,
`openMsgCtx`, `openAvatarMenu`, `openAttachPop`, `openForward`,
`openAutoTranslatePicker`, `openMoreMenu`, group-info `anchoredMenu`,
`folder-flyout.js`, `bot-info.js`). The old `#pencil-menu`, `#attach-pop`,
`#av-pop`, `#av-backdrop` DOM and the legacy helper wiring were deleted.

Two real bugs were found by the new gate and fixed:

- a document-level `click` handler (and the `contextmenu` `else` branch) ran
  `closeMsgCtx(); closeCtxMenus();` on the same click that opened a menu, so
  the contact sheet, group “more” card and avatar menu closed immediately.
  Both handlers no longer close menus; `VXMenu`’s anchor-aware `pointerdown`
  is the only outside-click path.
- the branding mark (`.nav-logo .mark`, the “U” chip) survived in the 72px
  icon rail as a floating stray glyph. It is hidden in the rail and kept in
  the 240px sidebar where the wordmark is shown.

### B. Desktop

| Width | Grid | Verified |
|---|---|---|
| 768×1024 | `72 + 299 + 396` | no horizontal overflow, no pill, title capsules at content width |
| 1024×768 | `72 + 299 + 652` | same |
| 1280×800 | `240 + 332 + 707` | docked info panel 340px |
| 1440×900 | `240 + 359 + 840` | same |
| 1920×1080 | capped `1440`, centred at `x=241` | L0 surrounds the frame |

All widths/sizes are tokens (`--vx-rail`, `--vx-sidebar`, `--vx-list-w`,
`--vx-info-w`, `--vx-toolbar-h`, `--vx-content-max`); no magic numbers in the
layout rules. The `<700px` drawer is `min(300px,84vw)` with a scrim and a 3px
blur and never overlaps the list; the narrow desktop is a persistent 72px rail,
so it has no drawer to overlap. Each pane has a 56px glass toolbar; settings
is master/detail with the detail capped at 720px; the empty thread is the
ambient gradient plus the vortex mark.

### C. Visual language

- L0 `#000` page/thread, L1 `#1c1c1d` solid panels, L2 floating glass
  (`rgba(44,48,62,.56)` + `blur(24px) saturate(1.8)`), L3 menus
  (`rgba(20,22,30,.72)`); Day overrides `#efeff4` / `#fff` /
  `rgba(242,242,247,.88)` / `rgba(255,255,255,.78)`.
- Radii: 999 chrome, 20 menus, 14 rows, 28 sheet top. One hairline spec
  (`.08`, strong `.13`). The accent gradient is used only by the active nav
  row and primary actions.

### Gates

| Gate | Result |
|---|---|
| `node scripts/verify-menus.js` | **24 runs** (6 viewports × Night/Day × RTL/LTR), **288 menu opens**, **144 screenshots**; every menu fully inside the viewport, no horizontal overflow, no clipped menu, no pill `>=700`, header controls never overlap, source grep **0** legacy menu classes in `public/**/*.{js,html}`, runtime DOM has no legacy-class element |
| `node scripts/verify-shell.js` | 44 / 44 |
| `node scripts/verify-final-panels.js` | 138 / 138 |
| `node scripts/test-telegram-native.js` | 111 / 111 |
| `node scripts/verify-glass-chrome.js` | 65 / 65 |
| `node scripts/verify-consistency.js` | 52 screens, 0 off-token colour/radius/type, 0 clipped rows, 0 page errors |
| `node scripts/lint-theme.js` | 22 files, 0 violations |
| `node --check` (public + scripts + server) | clean |

Menu screenshots: `screenshots/phase2-menus/<viewport>-<theme>/<menu>.png`
(12 menus × 6 viewports × 2 themes) assembled by
`python scripts/build-menu-contact-sheet.py` into
`docs/parity/menu-contact-night.png` and `menu-contact-day.png`.

### Deliberate keep / known gaps

- **Reaction pickers and the attach grid kept their own CSS.** The live
  in-bubble reaction popover (`react-pop`, `rr-pop`, `emoji-pop`, `reac-pop`,
  `reacts-*`, `rs-*`) and the attach gallery (`attach-gallery`, `attach-gitem`,
  `attach-gcam`, `attach-thumb`) are not menus in the `VXMenu` sense; their
  rules were not deleted. Dead `.ctx-*`, `.pencil-menu*`, `.msg-ctx`,
  `.attach-pop`/`#attach-pop`, `.av-pop`, `.vx-more-menu*` rules were removed
  from `style.css`, `telegram-parity.css`, `tg-geometry.css`, `glass.css` and
  `design-system.css`; a final pass stripped the last 43 `.attach-pop`
  selectors (including the ones nested in `@media` blocks), so no stylesheet
  targets a legacy menu class any more.
- **The menu source gate scans JS/HTML only.** Any dead menu *CSS* that no
  longer matches a live class is reported here rather than failing the gate;
  the live DOM is asserted to contain no legacy class.
- **Contacts and settings still render as a full view.** On desktop they use
  the list + thread region as one page, so the thread pane is not shown beside
  contacts; a split contacts/preview layout was not part of this phase.
- **`verify-glass-chrome` needs its fixture.** It reads the `glaqrmsq` token
  from `seed-tokens.json` and expects the 8-user fixture on `:3100`; the run
  above used the saved `.tmp-glass-gate` fixture. It is not a no-fixture gate.
- **The shared menu is capped at `min(82vh,660px)`.** A very long message menu
  scrolls with a whole-row cut instead of shrinking rows below 44px; some
  lower actions require scrolling on short landscape screens.
- **The desktop composer mic still looks detached.** The round mic button sits
  in its own glass piece a few pixels away from the input pill (visible in the
  1280/1440/1920 shots). It is a pre-existing composer layout, not a menu, and
  was left alone rather than restyled inside a menu phase.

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
node scripts/verify-menus.js              # 24 runs / 288 menu opens / 144 shots
python scripts/build-menu-contact-sheet.py # docs/parity/menu-contact-night.png + day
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
