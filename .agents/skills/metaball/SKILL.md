---
name: metaball
description: Apply liquid, elastic, metaball-style motion to the VortexGram web client. Use when building or tuning smooth avatar/banner morphs, gooey blob layers, spring scroll feedback, or elastic press/tab transitions inspired by the Android library `MehdiSekoba/Metaball`.
---

# Metaball (web adaptation) — VortexGram

Source of inspiration: `https://github.com/MehdiSekoba/Metaball` (Android Jetpack
Compose, package `ir.mehdisekoba.metaball`). The repository ships **no LICENSE
file**, so its Kotlin code and drawable assets must **not** be copied into this
project. Re-implement the *measured behaviour* with original CSS/SVG/JS.

## What the library does (behaviour notes)

- Draws two or more circular blobs and makes them **merge like liquid** when they
  approach: blur the union, then threshold the alpha (`feGaussianBlur` +
  `feColorMatrix` on web; RenderEffect/Canvas blur + alpha threshold on Android).
- Drives blob positions from user input: a scrollable header where the avatar
  shrinks, stretches and **drips/liquid-morphs** into a collapsing banner, and a
  spring settles it back to rest.
- Uses **spring physics** for press/state transitions instead of linear easing:
  quick squash on press, overshoot on release.
- Respects reduced motion: no continuous blob loops when motion is reduced.

## Web rules in this repo

1. **Never add a CDN or external font/script** (CSP allows only `'self'`).
   The liquid layer lives in `public/liquid.js` + `public/tg/liquid.css`.
2. **Gooey filter**: define an inline SVG filter (`#vx-goo`) once in JS:
   `feGaussianBlur stdDeviation="7"` followed by `feColorMatrix`
   `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9`.
   Apply `filter: url(#vx-goo)` only to a small decorative blob layer
   (`.vx-metaball` with 3–4 circles), never to text or photos.
3. **Blob placement**: `.prof-av-wrap` and `.vx-hero-av-wrap` get a
   `.vx-metaball` layer behind the avatar. Circles orbit/merge slowly
   (`vxl-metaball-spin` on the layer, `vxl-blob-a/b/c` on the three circles)
   and react to scroll pull via `--vx-liq-pull` (a 0..1 custom property
   written by `liquid.js`).
4. **Scroll liquid**: on the scroller (`.prof-scroll`, `.vx-info-scroll`) apply
   a clamped, spring-smoothed stretch to the avatar/metaball as content scrolls
   or as the user pulls past the top edge. Keep it under 8% scale so layout
   never shifts. Only run the `requestAnimationFrame` loop while the value is
   changing.
5. **Press/tab elasticity**: use CSS `cubic-bezier(.34, 1.56, .64, 1)` (see
   `--vxl-spring`) for transform/width transitions on buttons, rows, tabs and
   nav indicators. Do not animate `height`/`width` of layout-critical elements.
6. **Reduced motion**: when `(prefers-reduced-motion: reduce)` matches or
   `design.js` mirrors the Animations switch onto `<html data-animations="off">`
   (or `VXDesign.animations === false`), `liquid.js` adds `vx-liq-off` on
   `<html>` and skips all decorative loops/observers; CSS must fall back to
   static gradients.
7. **Performance**: cap blob count at 3 per avatar, use `transform`/`opacity`
   only, keep the layers small (`pointer-events: none`, isolated SVG filter)
   without `contain: paint` on `.vx-metaball` so the gooey halo is never
   clipped, and never create timers that run when hidden. `liquid.js`
   re-scans only when a target subtree is inserted (not on chat churn) and
   prunes detached scrollers.
8. **Elastic hero** (`HeroController` in `liquid.js` on `.prof-page .prof-hero`):
   drives `--prof-*` custom properties from a spring (`k=190`, `c=18`, sub-step
   ≤8 ms) on rAF. At rest the frame is 178px tall with an 86px round photo; the
   open state is a full-bleed 444×444 square with the name overlaid. Inputs:
   scroll up/wheel-up at top/touch pull-down/pointer drag-down/ArrowUp open;
   scroll down/wheel-down at top/ArrowDown collapse; a directional accumulator
   (8px) and pull threshold (12px) filter jitter. Only the hero frame animates
   height (content sits below it, so nothing else reflows). Under reduced
   motion `kick()` snaps to the target immediately — and the MutationObserver
   must still call `syncHeroes()` when `vx-liq-off` is set, otherwise the
   controller never attaches.

## Verification checklist

- `node --check public/liquid.js` passes.
- Hero checks: rest 444×178 / avatar 86 circle 50%; wheel-up at top peaks above
  444 with overshoot and settles at 444 (photo radius 0); wheel-down troughs
  below 178 and settles at 178; touch pull, pointer drag and ArrowUp/Down work;
  scrolled state fades the name/online into the top bar (`--prof-bar-op`).
- Reduced motion: wheel-up makes the hero 444 synchronously, no rAF spring.
- `npm run lint:theme` stays clean for new rules (use `--vx-p-000000-aXX` /
  `--vx-p-ffffff` tokens and custom properties for gradients, not raw rgba/hex).
- Browser console has no errors; `document.querySelector('.vx-metaball')` exists
  inside profile/info heroes after opening them.
- With reduced motion emulated, `html.vx-liq-off` is present and no blob
  animation runs.
- Playwright screenshots at 444×886 (dark + day) show liquid blobs behind the
  avatar without blurring the photo or the text.
