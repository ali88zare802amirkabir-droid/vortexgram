# Telegram reference checklist — current reconciled state

## Scope and authority
This document describes **structure and geometry only**. Telegram is a structural and behavioral reference.
VortexGram remains the visual authority: glass surfaces, `#7C5CFC`, `#00D4FF`, `#0D0D0F`, Vazirmatn,
existing gradients, shadows, borders, radii and theme engine.

The earlier version of this document described a rejected white/blue rebuild and told the implementation to
delete VortexGram glass, gradients and shadows. Those instructions are obsolete and were never the accepted
direction. They are removed here. Do not reintroduce them.

## Reference sources, actual status
| Source | Status | What it supplied |
|---|---|---|
| `https://github.com/Ajaxy/telegram-tt` | Reachable through `webfetch`; shallow clone at `C:/Users/PC-ali/AppData/Local/Temp/opencode/telegram-tt` | Root font size, right-column variables, profile list hierarchy (`src/styles/_variables.scss`, `src/components/common/profile/ProfileInfo.module.scss`, `src/components/right/*`) |
| `https://github.com/telegramdesktop/tdesktop` | Repository listing and `Telegram/SourceFiles/info/info.style` fetched at `C:/Users/PC-ali/AppData/Local/Temp/opencode/info.style` via raw GitHub | `infoTopBarHeight`, `infoLayerTopBarHeight`, `infoProfileLabeledPadding`, `infoMembersHeader`, `infoMediaSkip`, `infoBlockButtonSkip` |
| `https://telegram.org/apps` | Not reachable in this environment (earlier `ERR_TUNNEL_CONNECTION_FAILED`) | No data |
| Telegram screenshots attached by the user in chat | Viewed in the conversation; not saved to `design-reference/` | Mobile/desktop contact, group, channel, bot hierarchy and proportions; see `docs/info-panel-spec.md` |
| `design-reference/out/*` | VortexGram captures, not Telegram references | Only VortexGram before states |

No Telegram screenshot file exists on disk. Any claim of pixel-perfect screenshot comparison is therefore
**not** made. The accepted geometry is a documented reconstruction from the two code references plus the
attached images, with the user's explicit geometry lock taking precedence.

## Geometry used by the implementation
| Element | Accepted value | Source |
|---|---|---|
| Panel width | 424px desktop, 100vw mobile | User lock; upstream telegram-tt computes 408px (26.5rem - 1rem) |
| Top bar | 56px | tdesktop `infoLayerTopBarHeight` line 244; user lock |
| Row height | 56px | tdesktop `infoMembersHeader` line 597; user lock |
| Avatar | 96px visual and hitbox | Attached screenshots; `docs/info-panel-spec.md` |
| Action icon | 48px | User lock; tdesktop toggle 24px applies to info-row icons |
| Info icon | 24px | tdesktop `infoToggle size: 24px` line 30 |
| Value / label | 16px / 12px, value above label | Attached screenshots; `docs/info-panel-spec.md` |
| Tab strip | 36px visual, 44px accessible target | Attached screenshots and accessibility requirement |
| Media tile radius / gap | 10px / 2px | tdesktop `infoMediaSkip` line 656; attached screenshots |
| Member row / avatar | 56px / 42px | tdesktop `infoPersonalChannelUserpic` and user lock |
| Danger row | 56px | User lock |

These values are verified by `scripts/measure-final-ui.js` against the rendered browser DOM, not by reading
CSS text.

## Visual identity (do not change)
- Dark glass surfaces, blur and transparency remain.
- Violet `#7C5CFC`, cyan `#00D4FF`, and existing gold accents remain.
- Vazirmatn and the existing type scale remain.
- Existing shadows, gradients and borders remain where they are part of the Vortex design system.
- No `#ffffff` panel surface and no `#3390ec` Telegram blue are introduced.

## Structural behaviors retained
- Header back/edit/more actions.
- Hero → actions → information → notifications → tabs → danger ordering.
- Collapse-on-scroll and sticky tabs.
- Distinct group/channel field sets; server-backed actions only.
- Mobile full-screen panel; desktop 424px side panel.

## Verification record
- `scripts/measure-final-ui.js` measures 5 entities × 6 viewports and emits JSON plus a terminal table.
- `artifacts/screenshots/final-ui-audit/` contains 60 real before/after screenshots and a manifest.
- `docs/info-panel-spec.md` lists each accepted value with its file/line or screenshot source.
- Tests are executed against the real project root, not the ZIP.

## Limitations
- Telegram screenshots were attached to the conversation but not saved to disk; no side-by-side composite
  image was produced.
- No claim of pixel-perfect equivalence is made. Only the documented geometry is asserted and measured.
- Bot commands and other unsupported fields are not fabricated.
