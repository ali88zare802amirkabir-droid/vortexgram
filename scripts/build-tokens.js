/**
 * Builds public/tg/tokens.css — the single file allowed to contain colour
 * literals.
 *
 *  - palette layer: one token per literal that exists in the pre-refactor CSS
 *    (input: docs/parity/audit-before.json), so the codemod is loss-free;
 *  - semantic layer: the Telegram iOS night/day palettes, traced to
 *    DefaultDarkPresentationTheme.swift / DefaultDayPresentationTheme.swift;
 *  - legacy bridge: old VORTEX variables re-pointed at the semantic tokens so
 *    every existing component follows the same system.
 *
 *   node scripts/build-tokens.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const audit = require(path.join(ROOT, 'docs/parity/audit-before.json'));

function alphaSlug(a) {
  return 'a' + String(Math.round(a * 100)).padStart(2, '0');
}

const literals = new Map(); // var name -> css value
for (const entry of audit.colours) {
  const raw = entry.value;
  if (raw.includes('var(')) continue;
  let name;
  let value;
  const hex = raw.match(/^#([0-9a-f]{6})(?:@([\d.]+))?$/);
  const rgba = raw.match(/^#([0-9a-f]{6})@([\d.]+)$/);
  if (hex) {
    const [, h, a] = hex;
    if (a === undefined) {
      name = '--vx-p-' + h;
      value = '#' + h;
    } else {
      const alpha = Number(a);
      name = '--vx-p-' + h + '-' + alphaSlug(alpha);
      value = `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${alpha})`;
    }
  } else if (/^rgba?\(/.test(raw)) {
    /* Keep the original function shape out of the report value: it was
       normalised, so rebuild a stable value. */
    const nums = raw.replace(/^rgba?\(|\)$/g, '').split(/[,/\s]+/).filter(Boolean);
    const [r, g, b, a] = nums;
    const alpha = a === undefined ? 1 : Number(a);
    const h = [r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
    name = '--vx-p-' + h + (alpha < 1 ? '-' + alphaSlug(alpha) : '');
    value = alpha < 1
      ? `rgba(${Number(r)}, ${Number(g)}, ${Number(b)}, ${alpha})`
      : `rgb(${Number(r)}, ${Number(g)}, ${Number(b)})`;
  } else {
    continue;
  }
  if (!literals.has(name)) literals.set(name, value);
}

const palette = [...literals.entries()].sort((a, b) => a[0].localeCompare(b[0]));

const night = `  /* Night — DefaultDarkPresentationTheme.swift */
  --tg-bg: #000000;                          /* list.blocksBackgroundColor :417,:419 */
  --tg-chat-bg: #000000;                     /* chatList background :484 */
  --tg-surface: #1c1c1d;                     /* list.itemBlocksBackgroundColor :428 */
  --tg-surface-2: #2c2c2e;                   /* list.itemModalBlocksBackgroundColor :429 */
  --tg-surface-3: #313135;                   /* list.itemHighlightedBackgroundColor :430 */
  --tg-hover: #313135;                       /* highlighted row :430 */
  --tg-text: #ffffff;                        /* itemPrimaryTextColor :421 */
  --tg-text-2: #98989e;                      /* itemSecondaryTextColor :422 */
  --tg-text-3: #8d8e93;                      /* sectionHeaderTextColor :434 */
  --tg-hint: #8d8e93;                        /* freeTextColor :435 */
  --tg-accent: #3e88f7;                      /* default dark tinted accent :7 */
  --tg-accent-soft: rgba(62, 136, 247, .14);
  --tg-accent-text: #ffffff;
  --tg-destructive: #eb5545;                 /* itemDestructiveColor :426 */
  --tg-success: #67ce67;                     /* switch.contentColor :411 */
  --tg-separator: rgba(84, 84, 88, .55);     /* itemBlocksSeparatorColor :431-432 */
  --tg-separator-inset: rgba(84, 84, 88, .55);
  --tg-search-fill: rgba(255, 255, 255, .1); /* navigationSearchBar.inputFillColor :378 */
  --tg-nav-bg: rgba(29, 29, 29, .9);         /* navigationBar.blurredBackgroundColor :349 */
  --tg-nav-opaque: #1b1b1b;                  /* :350 (1d1d1d mixed 10% black) */
  --tg-sheet-bg: rgba(28, 28, 29, .92);      /* actionSheet :750-751 */
  --tg-menu-bg: rgba(37, 37, 37, .92);       /* context menu :772 */
  --tg-bubble-in: rgba(29, 29, 29, .9);      /* chat.message.incoming :530,:546 */
  --tg-bubble-out-from: #61bcf9;             /* chat.message.outgoing :568,:584 */
  --tg-bubble-out-to: #0088ff;               /* :568,:584 */
  --tg-bubble-text-in: #ffffff;              /* :562 */
  --tg-bubble-text-out: #ffffff;             /* :169 */
  --tg-time-in: rgba(255, 255, 255, .5);     /* :562 */
  --tg-time-out: rgba(255, 255, 255, .5);    /* :170 */
  --tg-bubble-link: #61bcf9;                 /* outgoing link :169-170 */
  --tg-switch-on: #67ce67;                   /* :411 */
  --tg-switch-off: #39393d;                  /* :409 */
  --tg-switch-knob: #ffffff;                 /* iOS knob; theme handle is #121212 (:410) */
  --tg-badge: #eb5545;                       /* unread badge :86 */
  --tg-badge-text: #ffffff;                  /* :87 */
  --tg-online: #67ce67;                      /* online dot; switch content :411 */
  --tg-avatar: #3e88f7;                      /* flat avatar fill */
  --tg-avatar-text: #ffffff;
  --tg-wallpaper-a: #598bf6;                 /* defaultDarkWallpaperGradientColors :334-339 */
  --tg-wallpaper-b: #7a5eef;
  --tg-wallpaper-c: #d67cff;
  --tg-wallpaper-d: #f38b58;
  --tg-tone-blue: #3e88f7;
  --tg-tone-orange: #f09a37;                 /* itemDisclosureActions.neutral2 (day; :498) */
  --tg-tone-green: #28b772;                  /* dark positive */
  --tg-tone-red: #eb5545;
  --tg-tone-purple: #8b5cf6;
  --tg-tone-pink: #ec4899;
  --tg-tone-teal: #14b8a6;
  --tg-tone-gray: #8d8e93;
  --tg-glass-bg: rgba(44, 48, 62, .56);      /* approximation — iOS exposes no blur radius */
  --tg-glass-border: rgba(255, 255, 255, .13);
  --tg-glass-shadow: 0 8px 22px rgba(0, 0, 0, .3), inset 0 1px 0 rgba(255, 255, 255, .1);
  --tg-glass-blur: 24px;
  --tg-glass-sat: 1.8;
  --tg-glass-fallback: #1c1c1d;`;

const day = `  /* Day — DefaultDayPresentationTheme.swift */
  --tg-bg: #efeff4;                          /* list.blocksBackgroundColor :473-474 */
  --tg-chat-bg: #ffffff;                     /* chat wallpaper .color(0xffffff) :1010 */
  --tg-surface: #ffffff;                     /* list.itemBlocksBackgroundColor :484 */
  --tg-surface-2: #f2f2f7;                   /* modal plain :476 */
  --tg-surface-3: #e5e5ea;                   /* itemHighlightedBackgroundColor :486 */
  --tg-hover: #e5e5ea;                       /* :486 */
  --tg-text: #000000;                        /* itemPrimaryTextColor :477 */
  --tg-text-2: #8e8e93;                      /* itemSecondaryTextColor :478 */
  --tg-text-3: #6d6d72;                      /* sectionHeaderTextColor :490 */
  --tg-hint: #8e8e93;
  --tg-accent: #0088ff;                      /* defaultDayAccentColor :56 */
  --tg-accent-soft: rgba(0, 136, 255, .12);
  --tg-accent-text: #ffffff;
  --tg-destructive: #ff3b30;                 /* itemDestructiveColor :482 */
  --tg-success: #35c759;                     /* switch.contentColor :467 */
  --tg-separator: #c8c7cc;                   /* itemBlocksSeparatorColor :487-488 */
  --tg-separator-inset: #c8c7cc;
  --tg-search-fill: rgba(0, 0, 0, .06);      /* navigationSearchBar.inputFillColor :448 */
  --tg-nav-bg: rgba(242, 242, 242, .9);      /* navigationBar.blurredBackgroundColor :419 */
  --tg-nav-opaque: #f8f8f8;                  /* :420 */
  --tg-sheet-bg: rgba(255, 255, 255, .94);
  --tg-menu-bg: rgba(255, 255, 255, .95);
  --tg-bubble-in: #ffffff;                   /* chat.message.incoming :591,:607 */
  --tg-bubble-out-from: #e1ffc7;             /* chat.message.outgoing :646,:662 */
  --tg-bubble-out-to: #e1ffc7;               /* flat in the day theme */
  --tg-bubble-text-in: #000000;              /* :623 */
  --tg-bubble-text-out: #000000;             /* :678 */
  --tg-time-in: #77828c;                     /* :624 */
  --tg-time-out: rgba(0, 140, 9, .8);        /* :679 */
  --tg-bubble-link: #004bad;                 /* :625,:680 */
  --tg-switch-on: #35c759;                   /* :467 */
  --tg-switch-off: #e9e9ea;                  /* :465 */
  --tg-switch-knob: #ffffff;                 /* :466 */
  --tg-badge: #ff3b30;                       /* :422 */
  --tg-badge-text: #ffffff;                  /* :424 */
  --tg-online: #35c759;
  --tg-avatar: #0088ff;
  --tg-avatar-text: #ffffff;
  --tg-wallpaper-a: #ffffff;                 /* day wallpaper :1010 */
  --tg-wallpaper-b: #ffffff;
  --tg-wallpaper-c: #ffffff;
  --tg-wallpaper-d: #ffffff;
  --tg-tone-blue: #0088ff;
  --tg-tone-orange: #f09a37;                 /* :498 */
  --tg-tone-green: #00c900;                  /* :468 */
  --tg-tone-red: #ff3b30;
  --tg-tone-purple: #8b5cf6;
  --tg-tone-pink: #ec4899;
  --tg-tone-teal: #14b8a6;
  --tg-tone-gray: #8e8e93;
  --tg-glass-bg: rgba(242, 242, 247, .88);   /* navigationBar.blurredBackgroundColor #f2f2f2@0.9 :419 */
  --tg-glass-border: rgba(0, 0, 0, .08);
  --tg-glass-shadow: 0 8px 22px rgba(0, 0, 0, .12), inset 0 1px 0 rgba(255, 255, 255, .8);
  --tg-glass-blur: 24px;
  --tg-glass-sat: 1.8;
  --tg-glass-fallback: #ffffff;`;

const out = `/* ═══════════════════════════════════════════════════════════════════════════
   VORTEX — Telegram iOS design tokens (single source of truth)

   This is the ONLY stylesheet allowed to contain colour literals.
   Every other stylesheet consumes var(--tg-*) / var(--vx-p-*).

   Semantic values are traced to Telegram-iOS:
     submodules/TelegramPresentationData/Sources/DefaultDarkPresentationTheme.swift
     submodules/TelegramPresentationData/Sources/DefaultDayPresentationTheme.swift
   The trailing line reference on each token is the source line.
   Values that are *not* in the source are marked "uncertain" in
   docs/parity/theme-day.spec.md and docs/parity/unify.spec.md.

   Load order: last of all stylesheets, so semantic tokens win over the
   legacy VORTEX/URIDOX variable layers.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ───────────────────────────── 1. PALETTE ─────────────────────────────
   Generated from docs/parity/audit-before.json. Kept so the codemod that
   removed 2 988 literals is loss-free: every pre-existing value still
   resolves to exactly the same colour, now through one indirection. */
:root {
${palette.map(([n, v]) => `  ${n}: ${v};`).join('\n')}
}

/* ───────────────────────────── 2. SEMANTIC ──────────────────────────── */
:root,
:root[data-theme="night"],
:root[data-theme="dark"],
:root[data-theme="amoled"],
:root[data-theme="cyber"],
:root[data-theme="midnight"],
:root[data-theme="midnight-rose"],
:root[data-theme="matrix"],
:root[data-theme="synthwave"],
:root[data-theme="sunset"],
:root[data-theme="forest"] {
${night}
}

:root[data-theme="day"],
:root[data-theme="light"],
:root[data-theme="ios"] {
${day}
}

/* Auto follows the OS until the app writes data-theme. */
@media (prefers-color-scheme: light) {
  :root:not([data-theme]) {
${day}
  }
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
${night}
  }
}

/* ───────────────────────── 3. TYPE / SPACE / RADIUS ─────────────────── */
:root {
  --tg-font: 'Vazirmatn', system-ui, -apple-system, 'Segoe UI', Tahoma, Roboto, sans-serif;
  --tg-fs-9: 9px;
  --tg-fs-10: 10px;
  --tg-fs-11: 11px;
  --tg-fs-12: 12px;
  --tg-fs-13: 13px;
  --tg-fs-14: 14px;
  --tg-fs-15: 15px;
  --tg-fs-16: 16px;
  --tg-fs-17: 17px;
  --tg-fs-20: 20px;
  --tg-fs-22: 22px;
  --tg-fw-regular: 400;
  --tg-fw-medium: 500;
  --tg-fw-semibold: 600;
  --tg-fw-bold: 700;

  --tg-space-1: 4px;
  --tg-space-2: 8px;
  --tg-space-3: 12px;
  --tg-space-4: 16px;
  --tg-space-5: 20px;
  --tg-space-6: 24px;

  /* Numeric radius scale: every literal radius still in the component
     stylesheets is normalised onto these steps (scripts/normalize-scale.js),
     so a page never invents its own corner. */
  --tg-r-2: 2px;
  --tg-r-3: 3px;
  --tg-r-4: 4px;
  --tg-r-6: 6px;
  --tg-r-8: 8px;
  --tg-r-10: 10px;
  --tg-r-12: 12px;
  --tg-r-14: 14px;
  --tg-r-16: 16px;
  --tg-r-18: 18px;
  --tg-r-20: 20px;
  --tg-r-22: 22px;
  --tg-r-24: 24px;

  /* Radius: Telegram group cards are 10pt (ItemList block radius); the value is
     not in the fetched theme files — flagged uncertain in the spec. */
  --tg-r-card: 10px;
  --tg-r-row: 10px;
  --tg-r-pill: 999px;
  --tg-r-tile: 8px;
  --tg-r-hero: 10px;
  --tg-r-bubble: 18px;
  --tg-r-bubble-tail: 4px;
  --tg-r-sheet: 16px;
  --tg-r-media: 2px;
  --tg-r-switch: 999px;

  --tg-row-min-h: 52px;
  --tg-row-pad-y: 9px;
  --tg-inset-x: 16px;
  --tg-card-inset: 16px;
  --tg-section-gap: 8px;
  --tg-avatar: 60px;
  --tg-avatar-lg: 96px;
  --tg-hit: 44px;
  --tg-switch-w: 51px;
  --tg-switch-h: 31px;
  --tg-switch-knob-size: 27px;

  /* Scrims: one black, alpha driven by the legacy wallpaper switch. */
  --tg-scrim: rgba(0, 0, 0, var(--vx-scrim-opacity, .5));
  --tg-scrim-start: rgba(0, 0, 0, calc(var(--vx-scrim-opacity, .5) * .5));
  --tg-scrim-gradient: linear-gradient(180deg, var(--tg-scrim-start), var(--tg-scrim));
  --tg-scrim-mask: rgba(0, 0, 0, 1);
  --tg-shadow-knob: 0 3px 8px rgba(0, 0, 0, .15);
  --tg-sub: var(--tg-text-2);
}

/* ───────────────────────── 4. LEGACY BRIDGE ───────────────────────────
   Existing components read the VORTEX/URIDOX names. Point them at the same
   semantic values instead of leaving a second palette alive.
   :root[data-theme] is deliberate: it out-ranks html[data-theme="day"] rules
   that still set the old names. */
:root,
:root[data-theme] {
  --bg-0: var(--tg-bg);
  --bg-1: var(--tg-bg);
  --bg-2: var(--tg-surface-2);
  --bg-3: var(--tg-surface);
  --surface: var(--tg-surface);
  --surface-solid: var(--tg-surface);
  --surface-container: var(--tg-surface);
  --surface-container-high: var(--tg-surface-2);
  --surface-hover: var(--tg-hover);
  --text-1: var(--tg-text);
  --text-2: var(--tg-text-2);
  --on-surface: var(--tg-text);
  --on-surface-variant: var(--tg-text-2);
  --outline: var(--tg-hint);
  --border-soft: var(--tg-separator);
  --border: var(--tg-separator);
  --primary-400: var(--tg-accent);
  --primary-500: var(--tg-accent);
  --primary-600: var(--tg-accent);
  --primary: var(--tg-accent);
  --primary-rgb: 62, 136, 247;
  --danger: var(--tg-destructive);
  --success: var(--tg-online);
  --tg-primary: var(--tg-accent);
  --tg-divider: var(--tg-separator);
  --tg-card: var(--tg-surface);
  --tg-ease: cubic-bezier(.22, 1, .36, 1);
  --vx-glass-fill: var(--tg-glass-bg);
  --vx-glass-fill-strong: var(--tg-glass-bg);
  --vx-glass-fill-soft: var(--tg-glass-bg);
  --vx-glass-stroke: var(--tg-glass-border);
  --vx-glass-blur: var(--tg-glass-blur);
  --vx-glass-sat: 180%;
  --vx-r-card: var(--tg-r-card);
  --vx-r-lg: var(--tg-r-card);
  --vx-r-bubble: var(--tg-r-bubble);
  --vx-r-pill: var(--tg-r-pill);

  /* Chrono layer used by the settings/profile screens: dark-only in
     future.css, re-pointed here so Day mirrors Night structurally. */
  --chrono-bg-0: var(--tg-bg);
  --chrono-bg-1: var(--tg-bg);
  --chrono-bg-2: var(--tg-surface-2);
  --chrono-bg-3: var(--tg-surface);
  --chrono-surface: var(--tg-surface);
  --chrono-surface-solid: var(--tg-surface);
  --chrono-surface-raised: var(--tg-surface-2);
  --chrono-elevated: var(--tg-surface-2);
  --chrono-border: var(--tg-separator);
  --chrono-border-strong: var(--tg-separator);
  --chrono-text: var(--tg-text);
  --chrono-text-2: var(--tg-text-2);
  --chrono-text-3: var(--tg-text-3);
  --chrono-ion: var(--tg-accent);
  --chrono-ion-2: var(--tg-accent);
  --chrono-ion-dim: var(--tg-accent-soft);
  --chrono-ion-glow: transparent;
  --chrono-mint: var(--tg-online);
  --chrono-amber: var(--tg-tone-orange);
  --chrono-danger: var(--tg-destructive);
  --chrono-shadow: var(--tg-glass-shadow);
  --chrono-shadow-sm: var(--tg-glass-shadow);
  --chrono-shadow-xs: none;
}

:root[data-theme="day"],
:root[data-theme="light"],
:root[data-theme="ios"] {
  --primary-rgb: 0, 136, 255;
  --primary-glow: transparent;
  --shadow-card: 0 1px 2px rgba(0, 0, 0, .06);
}
:root,
:root[data-theme="night"],
:root[data-theme="dark"],
:root[data-theme="amoled"],
:root[data-theme="cyber"],
:root[data-theme="midnight"],
:root[data-theme="midnight-rose"],
:root[data-theme="matrix"] {
  --primary-glow: transparent;
  --shadow-card: none;
}
`;

fs.mkdirSync(path.join(ROOT, 'public/tg'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public/tg/tokens.css'), out, 'utf8');
console.log('wrote public/tg/tokens.css — palette tokens:', palette.length, 'bytes:', out.length);
