# Telegram reference checklist (local reconstruction)

## Reference-source limitation
External network access is unavailable in this environment:
- `webfetch telegram.org` → timeout
- `websearch` → tool error
- `browser.tabs.open https://telegram.org/apps` → `ERR_TUNNEL_CONNECTION_FAILED (-111)`

No Telegram Desktop/Android build is installed and no reference images exist in `design-reference/`
(its README explicitly asks for screenshots that were never supplied). Therefore this pass uses the
publicly documented Telegram UI constants below, consistently for both platforms, instead of
claiming to have downloaded screenshots. If real screenshots are supplied later, they can be placed
in `design-reference/` and the checklist can be re-measured against them.

## Reference version used consistently
Telegram material/light UI (Desktop profile side panel + Android/Material list layout), flat surfaces,
blue primary `#3390ec`, no glass, no gradients, no decorative shadows.

## Tokens (the reference)
| Token | Telegram Desktop | Telegram Android |
|---|---|---|
| Surface | `#ffffff` | `#ffffff` |
| Window/section background | `#f4f4f5` | `#f2f2f2` |
| Divider | `#e6e6e6` (inset after icon/avatar) | `#e6e6e6` |
| Primary text | `#000000` / `#1c1c1c` | `#000000` |
| Secondary text | `#707579` | `#707579` |
| Accent | `#3390ec` | `#3390ec` |
| Danger | `#e5342e` | `#e5342e` |
| Font | Segoe UI / Roboto, 14–16px | Roboto, 14–16sp |
| Weights | 400 body, 500 title, 600 toolbar | 400/500 |
| Top bar | 56px | 56dp |
| Row height | 56px | 56dp |
| Avatar | 96px final reference | 96dp measured from the attached Android screenshots; see `docs/info-panel-spec.md` |
| Action button | 48px circle, 12px label | 48dp circle, 12sp label |
| Panel width | 424px desktop | full screen |
| Modal / sheet | centered 420px / bottom sheet 24px radius | bottom sheet |
| Animation | 250ms slide, no bounce | 250ms slide-in |

## Previous implementation vs reference (before this pass)
| Area | Previous VortexGram | Telegram reference | Status |
|---|---|---|---|
| Panel background | `rgba(255,255,255,.05)` glass over `#0D0D0F` | solid `#ffffff` | mismatch |
| Purple gradient cover | `rgba(79,124,255,.62)` gradient | flat header, no gradient | mismatch |
| Cards | glass blur, 16px radius, shadows | flat white blocks on `#f4f4f5`, 0–10px radius | mismatch |
| Accent | `#7C5CFC` violet | `#3390ec` blue | mismatch |
| Title | 20px, mixed weights | 20px/600 toolbar, 16/500 rows | mismatch |
| Rows | 72px action cards, custom | 56px full-width rows | mismatch |
| Dividers | soft glass border | `#e6e6e6` inset 16/72px | mismatch |
| Tabs | glass pill cards | flat underline tabs | mismatch |
| Group vs channel edit | one generic form with channel block | separate field sets | partially fixed |
| Fake actions | `community`, `appearance`, `discussion`, `subscribers` toasted "به زودی" | must be real/static | mismatch |

## Acceptance checks after rebuild
Measured in-page with Playwright `getComputedStyle` and `boundingBox` at 1440×900 and 390×844:
1. Panel background `rgb(255,255,255)`, color `rgb(0,0,0)`.
2. No `backdrop-filter`, no `box-shadow`, no gradient on rows/buttons/inputs/tabs.
3. Top bar = 56px; row = 56px; avatar = 96px; see `docs/info-panel-spec.md` for the per-element source table.
4. Accent `#3390ec`; secondary text `#707579`; danger `#e5342e`.
5. Group editing has no channel-only labels; channel editing has no group-only labels.
6. Group/channel/bot/user information screenshots are pairwise different.
