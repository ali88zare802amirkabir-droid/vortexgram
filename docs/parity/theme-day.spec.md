# Day theme — values and provenance

Source: `submodules/TelegramPresentationData/Sources/DefaultDayPresentationTheme.swift`
(Night counterpart: `DefaultDarkPresentationTheme.swift`; both already used by
`public/tg/tokens.css`.)

Every value below is copied from the source file at the given line. Values that
the source does not expose are marked **uncertain** and are listed at the end
instead of being presented as fact.

| Token | Day value | Source |
| --- | --- | --- |
| `--tg-bg` | `#efeff4` | `list.blocksBackgroundColor`, :473–474 |
| `--tg-chat-bg` | `#ffffff` | chat wallpaper `.color(0xffffff)`, :1010 |
| `--tg-surface` | `#ffffff` | `list.itemBlocksBackgroundColor`, :484 |
| `--tg-surface-2` | `#f2f2f7` | modal plain background, :476 |
| `--tg-surface-3` | `#e5e5ea` | `list.itemHighlightedBackgroundColor`, :486 |
| `--tg-hover` | `#e5e5ea` | :486 |
| `--tg-text` | `#000000` | `list.itemPrimaryTextColor`, :477 |
| `--tg-text-2` | `#8e8e93` | `list.itemSecondaryTextColor`, :478 |
| `--tg-text-3` | `#6d6d72` | `list.sectionHeaderTextColor`, :490 |
| `--tg-accent` | `#0088ff` | `defaultDayAccentColor`, :56 |
| `--tg-destructive` | `#ff3b30` | `list.itemDestructiveColor`, :482 |
| `--tg-success` | `#35c759` | `switch.contentColor`, :467 |
| `--tg-separator` | `#c8c7cc` | `list.itemBlocksSeparatorColor`, :487–488 |
| `--tg-search-fill` | `rgba(0,0,0,.06)` | `navigationSearchBar.inputFillColor`, :448 |
| `--tg-nav-bg` | `rgba(242,242,242,.9)` | `navigationBar.blurredBackgroundColor`, :419 |
| `--tg-nav-opaque` | `#f8f8f8` | :420 |
| `--tg-bubble-in` | `#ffffff` | `chat.message.incoming`, :591, :607 |
| `--tg-bubble-text-in` | `#000000` | :623 |
| `--tg-time-in` | `#77828c` | :624 |
| `--tg-bubble-out-from` | `#e1ffc7` | `chat.message.outgoing`, :646, :662 |
| `--tg-bubble-out-to` | `#e1ffc7` | flat in the day theme (same two lines) |
| `--tg-bubble-text-out` | `#000000` | :678 |
| `--tg-time-out` | `rgba(0,140,9,.8)` | :679 |
| `--tg-bubble-link` | `#004bad` | :625, :680 |
| `--tg-switch-on` | `#35c759` | :467 |
| `--tg-switch-off` | `#e9e9ea` | :465 |
| `--tg-switch-knob` | `#ffffff` | :466 |
| `--tg-badge` | `#ff3b30` | :422 |
| `--tg-badge-text` | `#ffffff` | :424 |
| `--tg-online` | `#35c759` | same green as `switch.contentColor` |
| `--tg-avatar` | `#0088ff` | accent |
| `--tg-wallpaper-a…d` | `#ffffff` | flat wall colour, :1010 |
| `--tg-tone-orange` | `#f09a37` | `itemDisclosureActions.neutral2`, :498 |
| `--tg-tone-green` | `#00c900` | positive action, :468 |

## Contrast (measured)

`node scripts/verify-contrast.js` (Phase E) computes WCAG ratios from the tokens.
Text pairs checked: `text`/`bg`, `text`/`surface`, `text-2`/`surface`,
`text-3`/`bg`, `bubble-text-in`/`bubble-in`, `bubble-text-out`/`bubble-out-from`,
`accent`/`bg`, `destructive`/`surface`. The table is written to
`docs/parity/contrast.md`.

## Not in the source (uncertain)

- Radii: item-block radius, row height, avatar sizes. The theme files carry no
  corner radius; `--tg-r-card: 10px`, `--tg-row-min-h: 52px`,
  `--tg-avatar-lg: 96px` are measured from the reference photos and iOS screen
  captures, not from source.
- Glass: iOS 26 does not expose a blur radius in the presentation theme. The
  values (`blur(24px) saturate(1.8)`, `rgba(44,48,62,.56)` night /
  `rgba(255,255,255,.64)` day, border `rgba(255,255,255,.13)`) are a
  deliberately documented approximation.
- `--tg-shadow-knob` (switch knob shadow) is an iOS-kit visual detail, not a
  theme key.

## Enforced structure

Day and Night define the **same token names**; no selector in the app branches
on the theme except through these values. `scripts/lint-theme.js` fails if any
stylesheet outside `public/tg/tokens.css` contains a colour literal, a
gradient on a painted surface, a coloured shadow, a dashed border, or an
undeclared `--tg-*` name.
