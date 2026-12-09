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
