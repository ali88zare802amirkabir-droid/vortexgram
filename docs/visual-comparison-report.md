# Visual comparison report — VortexGram identity preserved, Telegram UX integrated

## Baseline
Captured from Git commit `c00faa0` (immediately before the Telegram-native visual pass) in an isolated
worktree, at 1440×900 and 390×844:
- `design-reference/original/shell-desktop.png`, `shell-mobile.png`
- `design-reference/original/user-info-desktop.png`, `user-info-mobile.png`
- `design-reference/original/group-info-desktop.png`, `group-info-mobile.png`
- `design-reference/original/channel-info-desktop.png`, `channel-info-mobile.png`
- `design-reference/original/bot-info-desktop.png`, `bot-info-mobile.png`

Final screenshots are in `artifacts/screenshots/{user,group,channel,bot,desktop,mobile}/`.

## What was wrong in the rejected pass
`public/tg/telegram-native.css` forced `#ffffff` surfaces, `#f4f4f5` gaps, `#e6e6e6` dividers,
`#3390ec` accents, Segoe UI/Roboto typography, and removed glass/blur/shadow. That replaced VortexGram's
identity. It has been removed; the file now contains only layout/interaction rules that inherit existing
VortexGram tokens.

## Side-by-side result
| Area | Original VortexGram (`c00faa0`) | Final corrective build | Verdict |
|---|---|---|---|
| Messenger shell / chat list | dark `#0f1730` glass, violet/cyan accents | unchanged (no shell files modified) | identical |
| Info panel surface | dark glass, blurred, rounded | dark glass, blurred, rounded | restored |
| Avatar | circular with gold/violet ring | same ring and treatment | restored |
| Action buttons | 4 glass cards with violet/cyan icons | same, Telegram-equivalent distribution | identity + UX |
| Grouping / dividers | glass cards, soft borders | same, Telegram row order applied | identity + UX |
| Typography | Vazirmatn with system fallback | computed `Vazirmatn, system-ui, ...` | restored |
| Accent | violet/blue gradient + cyan toggles | same; no Telegram blue | restored |
| Editing surface | glass sheet / panel with violet primary | same; Telegram toolbar structure added | identity + UX |
| Bot editing | did not exist | glass sheet with real admin actions, Vortex skin | new, on-brand |

## Measured (Playwright, both viewports)
- Info panel background: `rgb(15, 23, 48)` — not Telegram white.
- Glass: `backdrop-filter: blur(16px) saturate(1.3)` present on info panels.
- Font: `Vazirmatn, system-ui, -apple-system, "Segoe UI", Tahoma, Roboto, sans-serif`.
- No accent equals Telegram `#3390ec`.
- Structural checks: header 56px, rows ≥56px, group/channel field sets differ, 16 unique screenshots.

## Telegram UX retained
- Back arrow in header, edit action in header, more menu.
- Hero → action row → grouped information → management rows → tabs → danger row ordering.
- Group editing excludes channel-only fields; channel editing excludes group-only fields.
- Bottom-sheet on mobile / side-panel on desktop for editing.
- Scroll reset on open and fixed tab strip.

## Acceptance
Visual inspection of the screenshots confirms the four interfaces belong to VortexGram while their
information hierarchy and interactions follow Telegram. The messenger shell is pixel-identical because no
shell, chat, Settings, theme, auth or token files were changed.
