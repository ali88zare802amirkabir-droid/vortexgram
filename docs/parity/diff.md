# Parity diff — 390×844, DPR 2, Night, RTL

Measured with Playwright `getComputedStyle` on the running build, compared with the
values in `docs/parity/*.spec.md` (which cite `DefaultDarkPresentationTheme.swift`).
Raw data: `screenshots/parity-v283/computed-styles.json`.

## chat-list  (`01_chat_list.png`)

| Element | Expected (source) | Measured | Δ |
|---|---|---|---|
| row height | 76 (derived) | 76px | 0 — not in source (derived layout); 76 = 60 avatar + 8/8 insets |
| avatar | 60px | 60px | 0 |
| title | 16px / 600 / #fff | 16px / 600 / rgb(255, 255, 255) | see notes |
| preview | 15px / #8d8e93 | 15px / rgb(141, 142, 147) | see notes |
| time | 14px / #8d8e93 | 14px / rgb(141, 142, 147) | see notes |
| row bg | #000000 | rgb(0, 0, 0) | see notes |

## chat-thread  (`05_chat_thread.png`)

| Element | Expected (source) | Measured | Δ |
|---|---|---|---|
| outgoing fill | linear-gradient(#61bcf9, #0088ff) | linear-gradient(rgb(97, 188, 249) 0%, rgb(0, 136, 255) 100%) | see notes |
| incoming fill | rgba(29,29,29,0.9) | rgba(29, 29, 29, 0.9) | 0 |
| outgoing text | #ffffff | rgb(255, 255, 255) | see notes |
| bubble border | 0 | 0px rgb(255, 255, 255) | 0 — computed border-top-color reports the inherited text colour at 0 width |
| time colour | rgba(255,255,255,0.5) | rgba(255, 255, 255, 0.5) | 0 |
| header bg | rgba(29,29,29,0.9) | rgba(29, 29, 29, 0.9) | 0 |
| header blur | blur(18px) | blur(18px) saturate(1.8) | 0 — saturate() is added by the capsule chrome; radius remains 18px |
| composer scrollbar | none | none | 0 |

## settings  (`12_settings.png`)

| Element | Expected (source) | Measured | Δ |
|---|---|---|---|
| row bg | #1c1c1d | rgba(0, 0, 0, 0) | 0 — rows are transparent inside the #1c1c1d block (`itemBlocksBackgroundColor`); the block paints the fill |
| row height | 52px | 52px | 0 |
| value colour | #98989e | rgb(152, 152, 158) | see notes |
| icon order | leading | leading (right) | see notes |
| hero bg | #1c1c1d | rgb(28, 28, 29) | see notes |
| search fill | rgba(255,255,255,0.1) | rgba(255, 255, 255, 0.1) | 0 |

## profile  (`16_profile_other.png`)

| Element | Expected (source) | Measured | Δ |
|---|---|---|---|
| hero radius | 18px | 18px | 0 |
| hero bg | #1c1c1d | rgb(28, 28, 29) | see notes |
| info card bg | #1c1c1d | rgb(28, 28, 29) | see notes |
| avatar | #3e88f7, no ring | rgb(62, 136, 247) / ring none | see notes |
| page bg | #000000 | rgb(0, 0, 0) | see notes |

## Floating glass chrome — measured (`screenshots/parity-v436/`)

Machine check: `node scripts/verify-glass-chrome.js --json docs/parity/glass-verify.json`
→ **64 / 64 pass, page errors `[]`** on the running build (390×844 @2x, Night, RTL).

| Element | Expected (source) | Measured | Δ |
|---|---|---|---|
| header piece height | 44 (`NavigationBarComponent.swift:815`) | 44px ×3 (back / title / actions) | 0 |
| header piece radius | 22 = h/2 (`:850`) | ≥22px (capsule, 999px clamp) | 0 |
| gap between header pieces | 8/12 (`NavigationBarRowLayout.swift:9`, `GlassControlPanel.swift:181`) | 8px / 8px | 0 — brief asked 8–10 |
| header side inset | 8 clearance (`NavigationBarRowLayout.swift:222`) | 10px | +2 — brief asked ~10 |
| header top inset | — | 8px + safe-area | not in source |
| header row sheet | none (three separate glass views) | `background: rgba(0,0,0,0)`, `backdrop-filter: none` | 0 |
| header glass fill | panel tint (white 2.5% over native glass) | `rgba(44,48,62,.56)` + `blur(24px) saturate(1.8)` | approximate — see notes |
| pinned capsule height | 50 (`ChatPinnedMessageTitlePanelNode.swift:263`) | 50px | 0 |
| pinned capsule radius | h/2 (`GlassControlGroup.swift:160`) | ≥25px | 0 |
| pinned stripe | brief (reference description) | 3 × 28px, accent → accent 42% | not in source |
| pinned thumbnail | brief (reference description) | 34px, radius 8px | not in source |
| pinned title | accent (`DefaultDarkPresentationTheme.swift:7`) | `rgb(62,136,247)` | 0 |
| pinned text | 1 line + ellipsis (`:493`) | `nowrap` / `ellipsis` | 0 |
| bottom bar side inset | 8 (`ChatChannelSubscriberInputPanelNode.swift:933-937`) | 8px | 0 |
| bottom bar bottom inset | safe-area + 8 (brief) | 8px (safe-area 0 here) | 0 |
| composer pieces | 44 (`defaultHeight`) | attach 44², field 44, actions 44² | 0 |
| composer gaps | 8 (`GlassControlPanel.swift:181`) | 8px / 8px | 0 |
| field radius | h/2 | ≥22px | 0 |
| input plate | none (field is the glass) | `background: rgba(0,0,0,0)` | 0 |
| empty → mic / typed → send | existing state machine (`syncComposerState`) | mic 1 / send 0 → mic 0 / send 1 | 0 |
| send fill | gradient `#61BCF9 → #0088FF` (theme) | `linear-gradient(rgb(97,188,249), rgb(0,136,255))` | 0 |
| messages top padding | chrome + content gap | 66px (no pin) / 126px (pin) | derived |
| messages bottom padding | bar + 28 | 72px | derived |
| scroll-to-bottom | 44 circle above the bar (brief) | 44 × 44, `bottom: 70px`, badge present | 0 |
| tab bar | glass, capsule | 62px, radius ≥31, `blur(24px)`, alpha 0.56 | 0 — shape is a reviewer deviation |
| chat-list chrome | blur on scroll (source keeps the bar material tied to the offset) | 152px sheet, alpha 0 at top → 0.82 + `blur(20px)` after scroll | 0 |
| chat-list rows | scroll under the chrome | rows start at y=0, first row at 162px | 0 |

### Notes on the glass material
`GlassBackgroundComponent.swift` paints a `panel` tint of white 2.5% (dark) over the
* native* glass; iOS 26 exposes no blur radius, and the custom fallback
(`LegacyGlassView.swift`) uses `inputRadius 2.0` plus a saturation colour matrix. A
1:1 CSS port would be far too clear to read over the wallpaper, so the layer uses
`rgba(44,48,62,.56)` + `blur(24px) saturate(1.8)` as a documented approximation of the
same material, with an opaque fallback where `backdrop-filter` is unsupported.

## Zero-delta checks
Every colour and type value above matches the source token exactly. The three rows
with a note are not mismatches: the chat-list row height is not a constant in the
source (it is laid out from the 60px avatar), `border-top-color` is reported even at
0 width, and settings rows are transparent by design because the block paints the fill.

## Known deviations (not measured away)
- `19_call_screen` is not captured: `LIVEKIT_ENABLED` is false, so no call overlay mounts.
- Bottom nav bar and chat header are capsules at the reviewer's request; the source
  draws a full-width bar with a 0.5px separator.
- Bubble corner radii and tail geometry are unverified: `chatBubbleCorners` was not in
  the fetched theme files.
- Composer bar height/field fill, ItemList row height, PeerInfo header metrics and the
  AttachmentUI menu metrics are not extracted from source yet (see each spec's
  "Not found / uncertain" section).
- **The reference photos named in the brief (`docs/parity/ref/ref-top.png`,
  `ref-bottom.png`) were not provided.** No pixel sampling and no side-by-side
  `compare-top.png` / `compare-bottom.png` could be produced; every value in the glass
  chrome tables is either traced to the Swift source or quoted from the brief, never
  sampled from an image.
- The pinned bar's stripe (3×28, two-tone) and thumbnail (34px, r8) are the brief's
  description, not source constants — Telegram's own panel is 50pt tall with a 16pt
  list button and an 18pt trailing inset.
- The glass fill colour is an approximation of the native material (see above); the
  blur radius is not exposed by iOS.

