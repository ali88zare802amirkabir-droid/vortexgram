# Bottom bar — floating glass pieces

Source: `ChatChannelSubscriberInputPanelNode` (the three-piece island the brief's
`ref-bottom.png` shows) and `ChatTextInputPanelNode` (the normal composer).

| المان | ویژگی | مقدار | منبع | معادل CSS |
|---|---|---|---|---|
| Panel row | height | `44` (`defaultHeight`) | ChatChannelSubscriberInputPanelNode.swift:998 | `--tg-bar-h: 44px` |
| Any piece | corner radius | `height * 0.5` | GlassControlGroup.swift:160 | `border-radius: 999px` |
| Row | side inset | `+ 8.0` (plus `18.0` only when bottom inset ≤ 32) | ChatChannelSubscriberInputPanelNode.swift:933-937; ChatInputPanelNode.swift:35-41 | `inset-inline: 8px` |
| Row | gap between pieces | `8.0` | GlassControlPanel.swift:181 | `gap: 8px` |
| Side groups | square | `minWidth = availableSize.height` | GlassControlPanel.swift:202,271 | 44 × 44 circle |
| Centre pill | min width (accent) | `166.0` | ChatChannelSubscriberInputPanelNode.swift:979 | `min-width: 166px` |
| Centre pill | text inset | `10.0` / `19.0` (accent) | ChatChannelSubscriberInputPanelNode.swift:980-981 | `padding-inline: 16px` |
| Composer field | internal insets | `top 5, left 12, bottom 4, right 11` | ChatTextInputPanelNode.swift:796 | field padding |
| Composer field | text min height | `33.0` | ChatTextInputPanelNode.swift:2830 | 20px line + 10px padding |
| Composer field | colour | glass panel | GlassBackgroundComponent.swift:338 | `.tg-glass` |
| Attach button | 40 × 40, radius 20 | ChatTextInputPanelNode.swift:4261,4264 | 44px circle + 40px icon box |
| Attach / field gap | `6.0` | ChatTextInputPanelNode.swift:4259 | `gap: 6px` |
| Send / mic circle | 44, accent fill | theme accent :7 | `--tg-accent` |
| Press | scale | spring press (1.3636 reference) | GlassBarButtonComponent.swift:141 | `:active { transform: scale(.92) }` |
| Scroll-to-bottom | floats above the bar, badge | brief | — | 44 circle, `bottom: bar + 18px` |

## Behaviour
- Three independent pieces: attach circle, input capsule, send/mic circle. The space
  between them is transparent; messages scroll behind all of them.
- Empty input → the trailing circle is the mic; text → it becomes send
  (`.composer.has-text`, state already toggled by `syncComposerState`, app.js:4768).
- Recording keeps the existing full-width inline recorder, as its own glass capsule.
- The mic is a recording control in this app (no new feature is added); the visual
  swap is `opacity`/scale only, handlers stay on the same elements.

## Missing / uncertain
- `ref-bottom.png` was not supplied, so the "Unmute" centre label of a channel is
  represented by the existing centre pill (our channels have no mute action in the chat
  footer); no new feature was invented.
- `defaultHeight(metrics:)` is defined outside the fetched files; 44 is the value the
  glass row uses elsewhere (nav pills are 44) and matches the brief's 44–46.
- The exact side inset of the reference photo is 16 image pixels at 2x = 8 pt, which is
  the source's 8.0.

## Verification
`node scripts/verify-glass-chrome.js --json docs/parity/glass-verify.json` —
64 / 64 checks pass on the running build (390×844 @2x, Night, RTL), page errors `[]`.
Raw values: `docs/parity/glass-verify.json`; screenshots:
`screenshots/parity-v436/`.
