# Chat header — floating glass chrome

Source: `TelegramMessenger/Telegram-iOS` @ `4334a02` (read with `git show HEAD:<path>`).
The reference screenshots the brief names (`docs/parity/ref/ref-top.png`) were **not
present in the repository**, so no pixel sampling was possible; every value below comes
from the Swift source or from the numbers written in the brief itself, and that is
marked in the source column.

| المان | ویژگی | مقدار | منبع | معادل CSS |
|---|---|---|---|---|
| Nav row | height | `44.0` | NavigationBarComponent.swift:815 (`height: 44.0`) | `--tg-chrome-h: 44px` |
| Nav pill | corner radius | `22.0` = height/2 | NavigationBarComponent.swift:850 | `border-radius: 999px` |
| Title pill | height / radius | `44.0` / `h * 0.5` | ChatTitleView.swift:1144,1152 | `.conv-title-pill` 44px, 999px |
| Title pill | y offset inside bar | `6.0` | ChatTitleView.swift:1144 | centered row, 8px top inset |
| Button pill | container height | `max(available, content + 19)` | GlassBarButtonComponent.swift:243 | 44px |
| Button pill | corner radius | `containerSize.height * 0.5` | GlassBarButtonComponent.swift:276 | 999px |
| Glass tint | panel (dark) | white `alpha 0.025` over native glass | GlassBackgroundComponent.swift:338 | `--tg-glass-tint` |
| Glass blur | custom fallback | `inputRadius 2.0` + colour matrix (saturation ≈1.55) | LegacyGlassView.swift:155,158-164 | `blur(24px) saturate(1.8)` |
| Glass rim | light edge | image reaches past the shape (≈1.5pt at 3x) | StaticGlassBackgroundView.swift:7,201-232 | `inset 0 0 0 1px rgba(255,255,255,.12)` |
| Glass shadow | `shadowInset` | `32.0` (drawing inset) | GlassBackgroundComponent.swift:861 | `0 8px 24px rgba(0,0,0,.28)` |
| Pieces | gap | `8.0` (glass group min spacing) | GlassControlPanel.swift:181 | `gap: 8px` |
| Pieces | section spacing | `12.0` | NavigationBarRowLayout.swift:9 | `gap: 8px` (brief: 8–10px) |
| Pieces | side inset | `8.0` clearance | NavigationBarRowLayout.swift:222 (`+ 8.0`) | `inset-inline: 10px` (brief) |
| Avatar | diameter | 30 (title row) | TitleAvatarComponent (chat title row) | 30px |
| Title | 16 semibold white | list.titleFont | ChatListItem.swift:2601 pattern | `font: 600 16px` |
| Subtitle | 13 regular white 0.5 | nav secondary text | DefaultDarkPresentationTheme.swift:346 | 13px / rgba(255,255,255,.5) |
| Press | scale | 1.3636 spring press reference | GlassBarButtonComponent.swift:141 | `:active { transform: scale(.94) }` |

## Behaviour
- The three pieces are independent floating views; the space between them is fully
  transparent and does not take pointer events.
- Messages scroll **behind** them (`#messages` keeps its top padding only).
- In RTL the back/close piece stays on the trailing (right) side, as Telegram mirrors
  the navigation bar; the icon itself does not mirror.

## Missing / uncertain
- `docs/parity/ref/ref-top.png` is absent → no sampled pixel colours for the reference
  wallpaper tint; the glass tint is taken from the source (`panel`).
- The header's exact horizontal inset is not a constant in the bar component; 10px is
  the value written in the brief.
- Native `UIGlassEffect` blur radius is a system value and is not readable from source;
  the CSS approximation is documented above.

## Verification
`node scripts/verify-glass-chrome.js --json docs/parity/glass-verify.json` —
64 / 64 checks pass on the running build (390×844 @2x, Night, RTL), page errors `[]`.
Raw values: `docs/parity/glass-verify.json`; screenshots:
`screenshots/parity-v436/`.
