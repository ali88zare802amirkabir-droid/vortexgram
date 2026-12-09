# Tab bar (main navigation) — glass

| المان | ویژگی | مقدار | منبع | معادل CSS |
|---|---|---|---|---|
| Material | regular glass, untinted | `UIGlassEffect(style: .regular)` | GlassBackgroundComponent.swift:317-318 | `.tg-glass` |
| Bar height (native) | `49 + bottomInset` | TabBarController.swift:314 | 62px capsule (review) |
| Bar height (iPad/compact) | `34 + bottomInset` | TabBarController.swift:312 | — |
| Glass tint | panel | white `alpha 0.025` dark | GlassBackgroundComponent.swift:338 | `--tg-glass-tint` |
| Corner | capsule | GlassControlGroup.swift:160 | `999px` |
| Selected | accent `#3e88f7` | DefaultDarkPresentationTheme.swift:7 | pill tint `rgba(62,136,247,.14)` |
| Labels | white / accent | DefaultDarkPresentationTheme.swift:366-369 | 11px, 500 |
| Badge | `#eb5545`, white text | :86-87 | 18px pill |
| Side inset | 10 | review response (previous round) | `inset-inline: 10px` |
| Bottom inset | safe area + 8 | review response | `calc(8px + env(safe-area-inset-bottom))` |

## Behaviour
- Same material as the header and the pinned capsule (one `.tg-glass` class).
- The bar hides on scroll-down and returns on scroll-up (existing behaviour,
  app.js:1400-1403) with a fade/translate transition.
- No opaque strip behind it: the list scrolls behind the capsule.

## Missing / uncertain
- The iOS 26/27 tab bar is system glass; its blur radius is not in the source. The CSS
  approximation shares the header's values so the chrome reads as one material.
- The floating capsule shape and 62px height are the review's requested deviation; the
  source draws a full-width 49pt bar with a hairline.

## Verification
`node scripts/verify-glass-chrome.js --json docs/parity/glass-verify.json` —
64 / 64 checks pass on the running build (390×844 @2x, Night, RTL), page errors `[]`.
Raw values: `docs/parity/glass-verify.json`; screenshots:
`screenshots/parity-v436/`.
