# Pinned message bar — floating glass capsule

| المان | ویژگی | مقدار | منبع | معادل CSS |
|---|---|---|---|---|
| Panel | height | `50.0` | ChatPinnedMessageTitlePanelNode.swift:263 | `--pin-h: 50px` |
| Panel | corner radius | `height * 0.5` (capsule rule) | GlassControlGroup.swift:160 | `border-radius: 999px` |
| Panel | glass | panel tint, same material as the header | GlassBackgroundComponent.swift:338 | `.tg-glass` |
| List button | width | `16.0` | ChatPinnedMessageTitlePanelNode.swift:429 | 16px icon |
| Trailing inset | `18.0` | ChatPinnedMessageTitlePanelNode.swift:425 | 18px |
| Title | accent colour, 1 line | `itemAccentColor` | DefaultDarkPresentationTheme.swift:7 | `color: var(--tg-accent)` |
| Text | 1 line, ellipsis | secondary list colour | DefaultDarkPresentationTheme.swift:493 | `#8d8e93`, `text-overflow: ellipsis` |
| Stripe | 3 × 28, accent / accent 45 % | brief (reference description) | — | `linear-gradient` on a 3px bar |
| Thumbnail | 34 × 34, radius 8 | brief (reference description) | — | `border-radius: 8px` |
| Gap to header | 8 | GlassControlPanel.swift:181 | `margin-top: 8px` |
| Jump | tap the capsule | existing `data-a="jump"` | app.js:3131 | unchanged behaviour |

## Behaviour
- Multiple pins: the stripe keeps the accent colour and the `n/m` counter stays.
- The capsule floats over the message list; content scrolls behind it.
- Dismiss (×) only hides the banner for the session — the message stays pinned
  (existing app behaviour, kept).

## Missing / uncertain
- The reference image (`ref-top.png`) was not provided, so the thumbnail radius, stripe
  width and the exact accent of the title are the values written in the brief, not
  sampled pixels.
- Telegram's panel is a full-width 50pt footer in the source layout; the floating
  capsule is the shape the brief asks for, so the *shape* is a documented deviation and
  the *metrics* (50pt, capsule radius, 16pt list button, 18pt inset) are from source.

## Verification
`node scripts/verify-glass-chrome.js --json docs/parity/glass-verify.json` —
64 / 64 checks pass on the running build (390×844 @2x, Night, RTL), page errors `[]`.
Raw values: `docs/parity/glass-verify.json`; screenshots:
`screenshots/parity-v436/`.
