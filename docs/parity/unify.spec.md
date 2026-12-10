# Unification — tokens, codemod, lint

## What exists now

| File | Role |
| --- | --- |
| `public/tg/tokens.css` | **The only file with colour literals.** Palette (generated from `audit-before.json`), semantic Night/Day sets, type/space/radius, legacy bridge. |
| `public/tg/unify.css` | Shared components (`vxu-*`) and per-screen flat overrides. Consumes tokens only. |
| `scripts/build-tokens.js` | Regenerates `tokens.css` (palette from the Phase A audit + hand-written semantic tables). |
| `scripts/tokenize-css.js` | Replaces colour literals in every other stylesheet with the palette token of the same value. Loss-free: rendering before this step is unchanged. |
| `scripts/flatten-surfaces.js` | The deliberate visual change: gradients on painted surfaces → flat token (translucent scrims → `none`), coloured/glow shadows → `none` or the glass shadow, dashed borders → solid. |
| `scripts/lint-theme.js` | Fails on colour literals outside `tokens.css`, gradients on surfaces, coloured shadows, dashed borders, undeclared `--tg-*`. |

Order of operations (reproducible):

```
node scripts/build-tokens.js
node scripts/tokenize-css.js
node scripts/flatten-surfaces.js
node scripts/lint-theme.js
```

`lint-theme.js` currently exits 0 with **0 violations** across 19 stylesheets.

## Measured effect (Phase A → Phase B)

| Metric | before | after |
| --- | --- | --- |
| colour declarations | 2 988 | 1 314 |
| unique colours | 887 | 907 (870 in `tokens.css`) |
| gradients | 266 | 102 (all on bubbles, avatars, call/landing artwork or mask fades) |
| coloured / glow shadows | 247 | 26 (black-alpha or the glass shadow) |
| dashed borders | 14 | 0 |
| stylesheets declaring a colour | 16 | 1 |

The unique-colour count rises slightly because the palette layer keeps one
token per legacy literal (so the codemod is loss-free) while the semantic layer
adds the Day values. It is *declaration* count and *file* count that collapse.

## Legacy bridge

The old VORTEX (`--vx-*`), URIDOX (`--bg-*`, `--surface*`, `--text-*`) and
Chrono (`--chrono-*`) variable families are re-pointed at the semantic tokens
with a `:root, :root[data-theme]` rule, so every existing component follows
Night/Day without being rewritten. `--chrono-*` was dark-only in
`future.css`; this bridge is what makes the settings/profile screens render in
Day.

## Honest caveats

- The palette layer means untouched legacy screens still render their original
  colours in both themes; only screens with explicit overrides in `unify.css`
  are fully Day-correct. Phase D extends those overrides screen by screen.
- `rgba(var(--primary-rgb), a)` composites are not literals and survive the
  codemod; the linter accepts them because the alpha is the only number.
- Canvas/avatar/map colours produced in JS are out of scope for the CSS linter
  and are reported separately in `audit-after.md`.
