# Theme root cause (Step 0)

Date: 2026-11-14
Scope: diagnosis only (before fix). Repro against `http://localhost:3000/index.html`.

## 1) Inventory — every place theme is read/written (file:line)

### `public/design.js` (loaded in `<head>`, `index.html:27`, runs before `app.js`)
- `25-33`: storage keys `LS_THEME='vx_theme'`, `LS_THEME_AUTO='vx_theme_auto'` (+ glass/power/accent/aurora/radius/wallpaper keys).
- `155-159`: boot state `theme = migrateTheme(get(LS_THEME,'night'))`, `themeAuto = get(LS_THEME_AUTO,'off')` — **default is fixed dark (`night`), never system**.
- `171-176`: `resolve()` returns `day` only when `themeAuto==='system' && prefers-color-scheme: light`, else `darkBase()`/fixed theme.
- `210-218`: `apply()` sets `root.setAttribute('data-theme', resolvedTheme())` and (via `applyAuroraVars`) accent; sets derived vars.
- `249-258`: `applyMeta()` updates `<meta name="theme-color">` based on resolved theme.
- `337-345`: `api.setTheme(name)` — migrates, writes `LS_THEME`, applies, emits. (No `themeAuto` handling shown in this range; auto handled elsewhere.)
- `682-685`: reacts to `(prefers-color-scheme: light)` only when `state.themeAuto==='system'`; schedule recheck interval.
- `692`: publishes `window.VXDesign`.
- `681` (end region): applies on load (IIFE end) — **first writer at parse time**.

### `public/app.js` (loaded late in body, `index.html:350`)
- `834-854`: `function applyAppearance()` — reads `localStorage.getItem('vx_theme') || 'night'` and `vx_accent`; if `VXDesign` exists calls `D.setTheme(...)` else sets/removes `data-theme` and sets `data-accent`; sets font scale/bg/font. **Defaults to `night` when key missing.** Called immediately at `854`.
- `862-871`: `VX_SETTINGS_DEFAULTS` — `appearance.theme: 'night'` (and other appearance defaults).
- `885-970`: `VXSettings` cache/sync:
  - `895-922 load()`: `GET /api/profile/settings`; captures `cap` from localStorage/`VXDesign` (`theme: localStorage.getItem('vx_theme') || 'night'` at ~905); calls `adopt(d.settings,{silent:true})`; computes `finalApp[k]=(sa && sa[k]!==undefined)?sa[k]:cap[k]` from `d.stored.appearance` (`sa`); sets cache appearance to `finalApp`; applies; if `!sa` calls `flush()`.
  - `923-930 adopt(settings)`: `_cache = vxDeepMerge(VX_SETTINGS_DEFAULTS, settings)` then **`applyAppearance()` immediately** (writes merged defaults, including `theme:'night'`, back to localStorage) — race/corruption window before `load()` restores.
  - `931-938 set(path,val)`: sets cache+pending, applies, debounced `flush(400ms)`.
  - `939-949 flush()`: `POST /api/profile/settings {settings: patch}`.
  - `952-969 VXSettings.applyAppearance()`: mirrors `cache.appearance` to localStorage (`vx_theme`, `vx_accent`) and pushes to `VXDesign`, then calls global `applyAppearance()`. Reads `localStorage.getItem('vx_themeauto')` (key without underscore, line ~966) — **key mismatch with `vx_theme_auto`**.
- `985`: `VXSettings.load()` called in `enterApp()`.
- `1714`: WS `case 'settings-updated'` → `VXSettings.adopt(d.settings, ...)` (can reset theme to merged default if appearance not present in incoming settings).
- `7991`: `cycleTheme()` toggles `day/night/dark` via `vx_theme` only.
- `8208`: `applyBackground()` touches wallpaper vars (not theme) but called from theme flow.
- `8550`: theme button handler `localStorage.setItem('vx_theme', b.dataset.themeBtn); VXSettings.set('appearance.theme', b.dataset.themeBtn); applyAppearance(); ...`
- `9642,9665,9679,9681,9697`: skin preview/apply read/write `vx_theme`/`vx_accent`.
- `10985`: palette command uses `VXDesign.setTheme(id)`.

### `public/index.html`
- `2`: `<html lang="fa" dir="rtl">` — no `data-theme` in markup.
- `9`: `<meta name="theme-color" content="#031427" />` hardcoded dark.
- No `<meta name="color-scheme" ...>` and no inline early theme-bootstrap script in `<head>`.
- `17-25`: CSS loaded (`style.css`, `telegram-tokens.css`, `design-system.css`, `tokens.css`, `shell.css`, `group-settings.css`, `vortex.css`, ...).
- `27`: `<script src="design.js?v=4"></script>` in head (after CSS links).
- `350`: `<script src="app.js?v=237"></script>` at end of body.

### `public/sw.js`
- `1`: `var CACHE = 'vortex-v300';`
- `2`: `SHELL` precaches `design.js?v=4`, `style.css?v=184` etc. (stale version strings vs current query params in `index.html`).

### Server settings sync (can overwrite theme)
- `server.js:1437-1486` (`SETTINGS_DEFAULTS`): `appearance.theme: 'night'` (1437-1461 region) and allowed theme enum includes `day,night,dark,cyber,midnight,midnight-rose,matrix,synthwave,sunset,forest,light,ios,amoled` (~1492).
- `server.js:1670-1675` `GET /api/profile/settings`: returns merged `settings: settingsView(req.user)` and raw `stored`.
- `server.js:1677-1705+` `POST /api/profile/settings`: accepts `b.settings` deep-merge/whitelist and also top-level `b.theme` (legacy) writing to user; persists.
- `server/db/repositories.js` stores/reads `user.settings` JSON.

### CSS files that (re)define theme roots/tokens
- `public/style.css:6` `:root,[data-theme="night"]{...dark...}`; `66` `html[data-theme="day"],html[data-theme="light"],html[data-theme="ios"]{...light...}`; `111` other dark variants; `208` bare `:root{--wall-*}`.
- `public/telegram-tokens.css:2` "Follows app theme (data-theme), not OS prefers-color-scheme"; `4-6` dark roots; `44-46` light roots.
- `public/design-system.css:10-16,179-183,199-201` theme blocks; `360` bare `:root` (spacing/font/duration only, no theme colors); `368-374` sets `html,body` bg/color with `!important` from tokens.
- `public/vortex.css:7` `:root:not([data-theme="day"]):not([data-theme="light"]):not([data-theme="ios"]) { --bg-0:#060A14; ... }` — **dark fallback for any non-light data-theme (including missing/unknown)**.
- `public/shell.css:12,312` bare `:root` blocks (layout/vars).
- `public/tokens.css:28,256,336` bare `:root`; `143` `[data-theme="amoled"]`.
- `public/landing.css` / `landing-theme.js` use separate `vx_lp_theme` (landing/legal only).

## 2) Reproduction (Playwright, headless chrome, 1440x900, no auth)

Script: `.tmp-theme-diag.js` against `http://localhost:3000/index.html`.

| Scenario | data-theme | meta theme-color | localStorage (theme keys) | notes |
|---|---|---|---|---|
| Fresh load (no stored pref, default color-scheme) | `night` | `#17212B` | `vx_theme=night, vx_accent=blue` | **Defaults to dark, ignores system** |
| After `VXDesign.setTheme('day')` (simulate light select) | `day` | `#FFFFFF` | `vx_theme=day` | applied correctly |
| Reload after explicit `day` stored (no auth, no server sync) | `day` | `#FFFFFF` | `vx_theme=day` | preserved in this path |
| Fresh context with `colorScheme:'light'` emulation | `night` | `#17212B` | `vx_theme=night, vx_theme_auto=null` | **System-light user gets dark — violates requirement** |

Logged-in/server-sync simulations (`.tmp-theme-diag-login2.js`, route-mocked APIs):
- Server returns `stored:{}` (no stored appearance) + merged settings defaulting theme to `night`: after reload with local `day` set → `data-theme=day`, `vx_theme=day` (load restores from local `cap` when `sa` absent).
- Server returns `stored.appearance.theme='night'` while local was `day`: observed `day` in one debug run but the code path `finalApp[k]=(sa&&sa[k]!==undefined)?sa[k]:cap[k]` **takes server-stored value when present**, so an explicitly stored server `night` can override a local explicit choice depending on timing/state; additionally `adopt()` writes merged-default `night` to localStorage before correction (race), and WS `settings-updated`→`adopt()` can re-apply defaults.

## 3) Root cause (why it resets / wrong default)

1. **No "system" preference model; hard default is dark.** Boot reads `vx_theme` defaulting to `'night'` and `vx_theme_auto` defaulting to `'off'` (`design.js:155-159`, `app.js:834,854,905`). A new user (or missing key) always resolves to dark regardless of `prefers-color-scheme`.
2. **Server/client sync can overwrite with defaults.** `VX_SETTINGS_DEFAULTS.appearance.theme` is `'night'` and server defaults/merged views are night. `VXSettings.adopt()` merges defaults into cache and immediately applies+writes to localStorage (line ~923-927/952-969), so a settings payload lacking explicit appearance can reset theme to night. `load()` prefers `stored.appearance` values over local `cap` when `sa[k] !== undefined` (line ~917), so a stored server default/old value can override the user's explicit local choice. WS `settings-updated` triggers `adopt()` (line ~1714).
3. **Key/name inconsistency.** `vx_theme_auto` vs `vx_themeauto` used across `design.js`/`app.js` (`app.js:966` reads `vx_themeauto`), risking lost auto state.
4. **No FOUC guard.** No inline pre-CSS script to set resolved `data-theme`/`color-scheme`/`theme-color`; initial paint can flash wrong theme, and boot scripts may reassert defaults.
5. **Multiple writers, no single source of truth.** `design.js`, global `applyAppearance()`, `VXSettings.applyAppearance()`, skin handlers, and server sync all write `vx_theme`/`data-theme` with different precedence.
6. **CSS dark fallbacks.** `vortex.css:7` `:root:not([data-theme="day"]):not([data-theme="light"]):not([data-theme="ios"])` and `style.css:6` `:root,[data-theme="night"]` make dark the fallback; correct light resolution must explicitly set a recognized light `data-theme` (`day`/`light`/`ios`).

## 4) Fix direction (for Steps 1-5)
- Single preference key (`system|light|dark` + compat mapping for legacy/theme variants) with local-first precedence over server defaults; server stored only applied when local explicit pref absent.
- Inline head bootstrap before CSS to set resolved `data-theme` (`day`/`night`), `data-theme-pref`, `color-scheme`, and `meta theme-color` (no FOUC). Boot must never reset to default.
- `matchMedia('(prefers-color-scheme: dark)')` listener when pref is system (live update, short transition), none when explicit; storage-event cross-tab sync; cleanup/no duplicate listeners.
- Settings UI: Auto(system)/Light/Dark(+AMOLED) with active based on preference and "اکنون: روشن/تیره" under Auto.
- Audit/fix CSS cascade so day/light wins; make auth/login readable in light; update aurora/canvas on theme change; bump `sw.js` cache + asset versions.
