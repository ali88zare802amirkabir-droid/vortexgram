# VortexGram — Telegram Desktop geometry transformation — final report

Branch: `feature/telegram-info-edit` · Date: 2026-12-04

**Telegram = geometry, structure and behavior. VortexGram = visual identity.**
No Telegram blue/white palette, no Segoe UI/Roboto substitution, no removal of VortexGram gradients, glass,
message-bubble colors, dark/light themes or the existing theme engine was performed.

## 1. Reference specification (created before implementation)

`docs/telegram-desktop-geometry-spec.md` records the measured constants, source file and line for every
value. Sources:

- Official tdesktop source shallow-cloned at `C:/Users/PC-ali/AppData/Local/Temp/opencode/tdesktop`
  (`dialogs/dialogs.style`, `window/window.style`, `ui/chat/chat.style`, `chat_helpers/chat_helpers.style`,
  `info/info.style`, `boxes/boxes.style`, `settings/settings.style`).
- Official rendered screenshot `https://desktop.telegram.org/img/td_laptop.png`, saved as
  `design-reference/telegram-official/td_laptop.png` (840×487).
- `desktop.telegram.org` and GitHub were reachable; `telegram.org/apps` was not.
- No local Telegram Desktop build was available, so no interactive capture of the running application was
  possible. Screenshot-derived values are marked approximate and never override source constants.

## 2. Complete component inventory (audited)

| Area | Responsible files | Geometry owner before | Geometry owner after |
|---|---|---|---|
| App shell / split panes | `index.html`, `style.css:237-238,1148-1184`, `shell.css:835-885`, `tokens.css:104-107` | `shell.css` grid + `--vx-list-w` | centralized `--tg-geo-*` bridge, same grid |
| Navigation rail | `style.css:241-270`, `shell.css:50-51,272-303` | `--vx-rail-w:76px` | `--tg-geo-rail:72px` (source `windowFiltersWidth:72px`) |
| Conversation list / folders | `shell.css:384-597`, `app.js:1970-2149,2427-2499` | row 64px, gap 13px, padding 9/11 | row 62px, gap 14px, padding 8/8 |
| Chat header | `style.css:410-417`, `app.js:2824-2843` | content-driven ~60px | explicit 54px (`infoTopBarHeight` family) |
| Messages / bubbles | `style.css:418-558`, `shell.css:943-972`, `app.js:3215-3341` | max-width 74%, padding 8/12, radius 18px | cap 430px, padding 11/8, radius 16px + 6px tail |
| Composer | `index.html:298-320`, `style.css:588-595`, `shell.css:974-980` | content-driven ~54px | explicit 52px, 44px buttons |
| Info panels | `group-settings.css`, `tg/telegram-native.css`, `tg/{user,group,bot}-info.js` | 424px panel, 56px topbar | retained user-locked values |
| Settings | `style.css:815-823`, `shell.css:39-49,1104-1176`, `app.js:9440-9680` | `--set-row-h:46px` | 56px rows (source `infoMembersHeader`) |
| Dialogs / menus / sheets | `style.css:335-350,1002-1039`, `design-system.css:475-492`, `components.css` | `--r-card:24px`, menu 12px | dialog 12px, menu 10px, sheet 16px; glass/colors untouched |
| Mobile | `style.css:1130-1199`, `shell.css:311-361`, `tg/telegram-native.css:240-242` | shrunken desktop + 92% bubble | full-width panel, 44px touch targets, 86% bubble |

`future.css`, `landing.css` and `legal.css` are not loaded by the application shell and were left alone.

## 3. Original vs final measurements (rendered DOM)

| Metric | Original VortexGram | Telegram source | Final VortexGram |
|---|---|---|---|
| Rail width | 76px | 72px | **72px** |
| Chat-list width | 320px fixed / clamp 240–560 | ~280–320px (screenshot approximate) | **336px clamp 280–560** |
| Chat row height | 64px | 62px | **62px** |
| Chat avatar | 46px | 46px | **46px** |
| Chat header height | ~60px content-driven | 54/56px | **54px** |
| Message cap | 74% of pane | 430px | **min(430px, 82%)** |
| Bubble padding | 8px 12px 7px | 11px 8px | **11px 8px** |
| Bubble radius | 18px + 6px tail | 16px + tail | **16px + 6px tail** |
| Composer height | ~54px content-driven | 44–46px buttons, compact field | **52px, 44px buttons** |
| Info panel width | 424px | 392px desired (user lock 424) | **424px** |
| Info topbar / row | 56px / 56px | 56px | **56px / 56px** |
| Settings row | 46px | 56px | **56px** |
| Dialog radius | 24px | `roundRadiusLarge` | **12px** |

## 4. Final measurement results

`scripts/measure-tg-geometry.js` measures the rendered browser DOM at
1920×1080, 1600×900, 1440×900, 1366×768, 1024×768, 768×1024, 430×932, 390×844 and 360×800.

```
1920x1080 16 pass / 0 fail
1600x900  16 pass / 0 fail
1440x900  16 pass / 0 fail
1366x768  16 pass / 0 fail
1024x768  15 pass / 0 fail
768x1024  13 pass / 0 fail
430x932   11 pass / 0 fail
390x844   11 pass / 0 fail
360x800   11 pass / 0 fail
TOTAL 125 PASS 125 FAIL 0 CONSOLE_ERRORS 0
```

Machine-readable output: `artifacts/tg-geometry-measurements.json` (entity, viewport, element, expected,
actual, difference, pass/fail, tolerance). The previous info-panel audit remains green at 509/509 in
`artifacts/final-ui-measurements.json`.

## 5. Screenshots and comparisons

`artifacts/telegram-geometry-comparison/` organized by `application-shell`, `sidebar`, `conversation-list`,
`chat-header`, `messages`, `composer`, `profile`, `group`, `channel`, `bot`, `settings`, `dialogs`, `mobile`.

- 160 real PNG captures (before + after, 13 areas × 4 viewports where applicable).
- 29 side-by-side composites (`*-comparison.png`) with Telegram reference where available.
- 29 amplified difference visualizations (`*-diff.png`).
- Official Telegram reference crops exist for shell, sidebar, conversation list, chat header, messages and
  composer; `MISSING.md` records the absence of verified references for the other seven areas.

`before` is the current branch with the centralized geometry layer removed at request time via Playwright
route interception; it is a real VortexGram capture, not a reconstructed mock.

## 6. Functional regression

Full log: `artifacts/final-verification.log`.

- `test-telegram-native` 109/109
- profile-edit 8/8 · entity-info 4/4 · group-management 8/8 · bot-info 4/4
- user suites: avatar-gallery 16/16, mute 11/11, contact-details 11/11, actions 13/13, media-tabs 12/12,
  self-destruct 12/12, qr 10/10
- polish phases 0–7: 18/18, 16/16, 13/13, 14/14, 11/11, 12/12, 13/13, 10/10
- `test-sw-update` 5/5 · `test-sw-version` 7/8 (only the pre-existing `update-message-present` case, whose
  own note says `pwa.js` auto-reloads through `controllerchange`; deliberately unchanged)
- geometry measurement 125/125 · info-panel measurement 509/509
- ESLint 0 errors · encoding check 0 · `node --check` PASS for all touched JS

No test was weakened, deleted or rewritten to obtain a green result. Sending, receiving, editing, deleting,
replying, forwarding, reactions, attachments, media previews, search, chat switching, group/channel
navigation, profile editing, settings, context menus, scroll and mobile interactions are covered by those
suites.

## 7. Performance observations

- The centralized layer adds one stylesheet with geometry declarations only; no new filters, shadows or
  animations were introduced.
- Backdrop-filter layers inside info panels remain ≤4 at every measured viewport.
- `prefers-reduced-motion` behavior from the existing stylesheets was preserved and re-measured.
- No horizontal page overflow at any of the nine viewports.
- Composer and chat-row heights are now explicit, reducing content-driven layout recalculation.

## 8. Files changed

- `public/tg/tg-geometry.css` — new centralized geometry layer.
- `public/tg/glass.css` — glass/aurora/detail layer (added in 8i).
- `public/index.html` — loads the geometry layer (`tg-geometry.css?v=12`) and the glass layer
  (`tg/glass.css?v=2`).
- `public/sw.js` - cache `vortex-v387`, both new assets added to `SHELL`; loaded asset versions are
  `tg-geometry.css?v=12`, `glass.css?v=2`, `user-info.js?v=57`, `group-info.js?v=35`, `bot-info.js?v=10`.
- `docs/telegram-desktop-geometry-spec.md` — reference spec created before implementation.
- `scripts/measure-tg-geometry.js`, `scripts/capture-geometry-audit.js`,
  `scripts/build-geometry-comparisons.py`, `scripts/capture-info-fixes.js`,
  `scripts/run-final-verification.js`.
- `public/tg/user-info.js`, `public/tg/bot-info.js`, `public/tg/group-info.js` — panel behavior corrections.
- Five user-feature test files were updated to target the new compact menu and inline editor selectors;
  every original assertion (persistence, privacy, decoding, reporting, sharing, timers) was retained.
- `artifacts/TELEGRAM_GEOMETRY_FINAL_REPORT.md`, `artifacts/tg-geometry-measurements.json`,
  `artifacts/final-verification.log`, `design-reference/telegram-official/td_laptop.png`,
  `artifacts/telegram-geometry-comparison/**`.
- `artifacts/final-ui-measurements.json` — regenerated by the verification runner.

No backend API, authentication, OTP, registration, messaging security, database or theme-engine file was
changed.

## 8b. Post-review info-panel corrections (user-requested)

Six issues reported from the live app were fixed without changing the messenger's visual identity:

1. **Contact editor** no longer opens as a bottom sheet. It now renders inside the user information panel
   (`.vx-inline-edit`) with the same topbar/save pattern as the group and channel editor, using VortexGram's
   existing field and card styling. `public/tg/user-info.js`, `public/tg/tg-geometry.css`.
2. **More menu** is now a compact 208px menu anchored beside the topbar three-dot button, replacing the
   full-width bottom action sheet. `openMoreMenu()` in `public/tg/user-info.js`.
3. **Add to contacts** now works end-to-end: the real `PATCH /api/user/:username/contact` result is
   synchronized into both the app state and the cached profile, the panel refreshes, and the danger row
   changes to «حذف از مخاطبین». Verified in Playwright at desktop and mobile sizes.
4. **Clear history** now uses a centered modal dialog (`.tg-dialog-scrim` grid with `place-items:center`)
   instead of a bottom sheet; measured dialog origin 540,369 at 1440×900 and 16,341 at 390×844.
5. **"بیشتر" quick action card** was removed from the user panel's action row; the topbar three-dot button
   is now the single entry point.
6. **Bot quick actions** use a stable 2-column CSS grid and the user panel uses 5 columns on desktop / 3
   on mobile, instead of the previous uneven flex distribution.

The channel/group information panel now also keeps a local cached copy of its last successful response. On
a transient `Failed to fetch` it renders that data instead of an error, and if no cache exists it shows a
clear message with a real «تلاش مجدد» button.

Evidence: `artifacts/screenshots/info-fixes/` (desktop + mobile) and `capture-info-fixes.js`;
machine-readable checks in `results.json` show all six behaviours passing with zero console errors.

## 8c. Group/channel info corrections (user-requested)

Applied to both groups and channels, with VortexGram surfaces unchanged:

- Quick actions are now spaced in a CSS grid. The edit and «بیشتر» cards were removed from the quick row;
  edit for staff moved to the topbar beside the three-dot button.
- A non-owner group quick row now contains **خروج از گروه**; a channel member's row contains
  **خروج از کانال** instead of «عضو هستید» (non-members still get «عضویت»). Both rows include a real mute
  action, share, and a **مدیریت گروه/کانال** button for staff.
- The three-dot button opens a compact anchored menu, not the full-width bottom sheet. It contains share,
  search, add-to-folder (with a hover/tap submenu of the user's real folders), report, clear chat history,
  and leave. Staff items are separated by a divider: auto-delete, add user, manage.
- «دعوت» in the members tab now fetches the real invite link from `GET /api/groups/:id/invite` and copies or
  shares it. The members row opens a **centered modal** with a search field and the member list.
- For an owner, «خروج» opens a centered choice: delete the group/channel, or transfer ownership. Transfer
  opens another centered modal with a member search; when no other admin exists it warns that the channel
  will be deleted for every member and offers the real delete action.
- Settings-only rows (reactions, signature, restricted saving, discussion group, post history, auto
  translate) were removed from the channel info panel; the username row is now labeled «لینک».
- The management drawer now uses the same 424px width, solid VortexGram surface and 56px topbar as the
  info panel, so its appearance matches the group/channel information view.

Real endpoints added: `POST /api/groups/:id/clear-history` (viewer-scoped) and
`POST /api/groups/:id/report`. Auto-delete uses the existing account-level `/api/user/auto-delete`
endpoint and is labeled as account-wide; there is no per-group TTL endpoint.

Evidence: `artifacts/screenshots/group-fixes/` with owner/member × desktop/mobile captures and
`results.json`. Two test selectors were updated to the new topbar edit button without weakening their
assertions.

## 8d. Final quick-row refinements

- Group quick row: «پیام» and «اشتراک» were removed. Remaining actions are mute, manage (staff) and a new
  «بیشتر» button that opens the same compact anchored menu as the topbar three-dot button.
- Group «بیشتر» menu order is: حذف خودکار — separator — اشتراک گذاری — جستجو — اضافه کردن عضو —
  مدیریت گروه — پاک کردن تاریخچه گروه — اضافه کردن به پوشه — خروج از گروه. The separator isolates the
  auto-delete item as requested.
- Info-panel topbar mini avatar is now hidden while the panel is scrolled (`.is-scrolled`), so it no
  longer remains visible over scrolled content.
- User quick row: «ویدیو» was removed, and the admin-only «ورود به حساب» action was moved into the topbar
  «بیشتر» menu. Its real `enterAsUser` behavior is unchanged.

Verified in the live browser: group quick = «بیصدا، مدیریت گروه، بیشتر»; menu items and separator present;
mini avatar visibility changes from visible to hidden after scrolling; user quick = «پیام، تماس، بیصدا»
with «ورود به حساب کاربر» inside the topbar menu. All verification suites remain green.

## 8e. Last menu and topbar polish

- Removed «جستجو» from the group more menu.
- «اضافه کردن به پوشه» now has a caret/chevron and expands an inline dropdown listing every user-created
  folder; choosing one toggles that group/channel in the folder and refreshes the chat list.
- Added a dedicated «خروج از گروه» button to the group quick row.
- Removed «ادمینها» and «مجوزها» rows from the info panel; they remain in the group/channel settings panel.
- The info topbar is now rounded (20px), glassy (18px blur), subtly bordered and slightly more opaque.
- Member count and mini avatar both disappear while the info pane is scrolled.
- «اشتراک گذاری» and «مدیریت گروه» were removed from the more menu (they remain available via the topbar
  edit button and the info card).
- The first info card in each panel keeps the Vortex glass blur; all other cards and the sticky tab strip use
  the solid surface so the active backdrop-filter layer count stays at or below four.

Live browser check: group quick = «بیصدا، مدیریت گروه، خروج از گروه، بیشتر»; menu = حذف خودکار — divider —
اضافه کردن عضو — پاک کردن تاریخچه گروه — اضافه کردن به پوشه (caret + folder list) — خروج از گروه; topbar radius
20px with blur(18px); both avatar and member count hidden after scrolling. All suites remain green.

## 8f. Final per-panel menu pass

- User quick row now includes a «بیشتر» button. Its menu contains exactly: حذف خودکار — separator —
  اشتراک گذاری مخاطب — پاک کردن تاریخچه چت — اضافه کردن به پوشه (caret + folder list) — حذف چت.
- When the other user is already a contact, the danger row «افزودن به مخاطبین» is replaced with
  «ویرایش کاربر», and a separate «اشتراک گذاری مخاطب» row was added.
- The per-contact self-destruct row was removed from the info card; the timer remains available inside
  the «حذف خودکار» dialog so the real endpoint is still reachable. QR moved to a dedicated topbar button.
- Bot quick row now includes «بیشتر» with one item: «اضافه کردن به گروه ها یا کانال ها», listing only
  groups/channels where the current user is owner or admin. It calls the real add-member endpoint.
- Channel more menu labels clear history correctly for channels and shows it only to the owner or an admin
  with change-info permission.
- «رسانهها و فایلها» and «لینکهای دعوت» rows were removed from the info card; they remain in the media
  tabs and settings.
- Admin log now opens as a centered dialog with the messenger surface instead of a bottom-adjacent sheet.
- Hero avatar now has enough top padding to sit clear of the floating rounded glass topbar.

All verification suites remain green (509/509 info measurements, 125/125 geometry, all feature suites,
ESLint 0).

## 8g. Menu placement and video viewer

- The user-panel more menu now opens at the bottom-right corner instead of under the button.
- QR profile, edit contact and admin impersonation were moved from topbar buttons into that more menu.
- The topbar mini avatar is hidden in the user panel so it no longer overlaps the floating glass topbar.
- The video viewer was restyled with the messenger tokens: centered glass title bar, a branded 72px play
  button, a compact glass control bar, 44px rounded icon buttons, a clean progress rail, and no oversized
  gesture hint.

All verification suites remain green.

## 8h. Final menu alignment

- The user more menu is anchored next to the three-dot button and slightly lower, not pinned to the
  viewport corner.
- Hero top padding keeps the profile avatar fully clear of the floating rounded topbar.
- Collapse progress is normalized against the actual scrollable height, so the topbar and avatar react
  correctly even on short panels.

## 8i. Glass, aurora and Telegram detail pass

A new `public/tg/glass.css` layer (loaded right after `tg-geometry.css`) turns the previously flat navy
surfaces into real glass while keeping every VortexGram theme, accent and gradient.

- The existing `#vx-aurora` ambient layer is visible again behind the app; the day, light, iOS and AMOLED
  variants each get their own layered primary/gold orbs instead of a flat background.
- Chrome is translucent over that aurora: rail, chat list, list/chat headers, composer, menus, dialogs,
  scrims, toasts and the info topbar. Blur stays bounded to those layers (no per-bubble `backdrop-filter`),
  and the info panel keeps its measured blur budget.
- Chat rows lost their opaque background and detached active edge bar; the active row is now an inset glass
  pill on `.ci-surface`. Long previews ellipsize instead of widening the row (the surface had been
  overflowing by 105px in RTL).
- Folder tabs are Telegram-style pills with an active solid brand gradient and count badges; the dark
  `.cl-tab-fade` overlay that painted a band over the active «همه» pill in RTL is hidden.
- Grouped messages only carry the 6px tail on the last bubble; first/mid bubbles are fully rounded at 16px
  with a lighter shadow.
- The PWA install prompt is a floating glass pill at the top centre of the conversation; on the mobile chat
  list it docks above the bottom navigation so it never covers the composer.
- Info-panel tabs use a scroll mask that is clear for the first 10px and fades by 34px, so the partially
  visible «GIF» tab cannot read as a stray glyph.
- AMOLED keeps true black: black glass tokens, black aurora, black conversation overlay and black info
  panel/topbar instead of navy.

Verified at 1360×886, 390×844 and 360×800 in night, day, light, iOS and AMOLED: 125/125 geometry,
509/509 info-panel measurements, zero console errors. `glass.css` is loaded as `?v=2` and precached by the
service worker (`vortex-v387`).

## 8j. Telegram profile action row (`PeerProfile.Actions`)

The user/group/channel info panel used a 4-5 column CSS grid of bordered 91x76 cards (icon in a 48px
circle over a label). On a phone that read as four detached cards, a shape Telegram's mobile profile
does not have.

Reference (Telegram Web K, local source):

- `src/components/peerProfile.tsx:1378` `PeerProfile.Actions` - one row in the order Message/Open,
  Join, Call, Mute, Video chat, Discussion, Leave. `PEER_PROFILE_ACTIONS_MAX = 4` (line 1370) caps the
  row; everything that does not fit moves into "more".
- `src/components/buttonTsx.tsx:135` `Button.Tile` and `_button.scss:1257` `.btn-tile`:
  `flex: 1 1 0`, height 3.625rem (58px), padding 0 .25rem, radius 16px, 24px icon over a 12px
  single-line label, 2px gap, no border.
- `_profile.scss` `.profile-actions`: a single flex row, .5rem gap, 1rem inline inset, .75rem bottom.

Implementation:

- `.vx-info-panel .vx-quick` is now `display: flex` (the grid override is neutralised), 8px gap,
  16px inline padding, 12px bottom.
- Tiles: `flex: 1 1 0`, 58px high, 16px radius, no border, no backdrop blur, the glass
  `--vxg-control` fill plus the inset highlight; 24px icon and a 12px ellipsized label.
- Hover is scoped to `@media (hover: hover)` so it cannot stick after a tap; press scales to .97.
- The markup caps the row at four tiles. User: Message, Call, Mute, More. Group/channel:
  join, mute, share, manage (first three) plus More. Bot: Message, Share, More. "Leave" is no longer a
  fifth tile; it lives in the More menu, where it was already present (the fifth card was the main
  cause of the fragmented row).
- The join tile keeps the flat tile shape but wears the Vortex accent (`--primary-rgb` at 18%, a 1px
  accent inset ring and an accent icon), so the primary action still reads as primary in every theme.

Verified in the live app at 390x844 and 360x800 in night, day and AMOLED:

- user 4 tiles 83px / 76px wide, group 3 tiles 113px / 103px, channel 4 tiles 83px / 76px;
- every row 58px high, 16px radius, 0px border, one unique y per row (single line, no wrap);
- the More tile opens the anchored menu under the row and still lists "Leave group/channel";
- 125/125 geometry checks, 509/509 info-panel checks, zero console errors.

Assets: `tg/glass.css?v=4`, `tg/user-info.js?v=59`, `tg/group-info.js?v=37`, `tg/bot-info.js?v=12`,
service worker `vortex-v389`.

## 8k. Telegram media viewer, dedicated music player and centered dialogs

The user asked for the media experience of Telegram Web K plus a distinctive music player, and for mute and
other dialog popups to sit exactly in the middle of the screen while keeping every Vortex theme.

Centered dialogs:

- `.gm-sheet-centered` is a real centered dialog (flex-centered over the dim layer), not a bottom sheet. The
  mute sheet (`vx-mute-*`), QR sheet, self-destruct timer and bot management all use it; the desktop
  side-panel rule is scoped to `.gm-sheet:not(.gm-sheet-centered)` so side panels keep their panel shape.
- The mute sheet follows Telegram's peer popup: radio list 1h / 4h / 8h / 1d / 3d / Forever, a custom
  datetime row, and a confirm footer. Measured at 1440x900: card center 720x450; at 390x844: 195x422 (both
  within 0px of the viewport center, fully on screen).

Video viewer (`openVideoPlayer`):

- Full-bleed black stage, top bar with close, sender name and date, auto-hiding controls, caption above the
  progress line, camera-style play/pause overlay and double-tap seek hints.
- The bottom action row is the Telegram set - 10s back, 10s forward, rate, mute, download, fullscreen - and
  is centered without horizontal overflow at 390 and 360. Rotation, picture-in-picture, share, loop, video
  editor and GIF conversion moved into a `more` popup anchored under the top bar (6 items, 212x266, fully
  in view). Escape closes the popup before the viewer, and the close path removes every document listener
  (`keydown`, `fullscreenchange`, capture `pointerdown`).
- Gestures stay in one keyboard handler: edge double-tap seeks +/-10s with a 320ms delayed toggle, center
  taps toggle immediately, hold gestures remain.

Photo viewer (`openLightbox`):

- Telegram media-viewer layout: full-bleed stage, sender avatar/name/date top bar, download/share/close,
  caption on every image, album thumbnails only for items sharing `msgId`, and six real actions.
- Arrow keys, Escape and swipe navigation; mouse listeners are cleaned up on close. The counter reads
  "n از m" instead of a slash.

Music player (`VXM`):

- One shared `Audio` element for every audio message, a chat-wide queue of `kind:'audio'` items, Media
  Session metadata, shuffle/repeat and a rotating disc.
- The pinned plate sits directly under `.conv-head` (top >= header bottom) with title, artist, prev/play/next,
  close and a seek line. The expanded overlay has an aurora backdrop, the disc, seek/times, transport,
  shuffle/repeat, volume and the queue; the active row's accent bar is RTL-aware.
- The install pill is pushed to `top:140px` while the plate is visible, so it never covers the player
  (plate bottom 126 at 390/360, 128 at 1360; banner top 140).
- Range inputs inside `.vxm-full` neutralise the global `design-system.css` input fill; the seek and volume
  tracks keep their translucent white track and accent thumb on every theme.

Verification:

- `scripts/verify-media-ui.js`: 211/211 assertions, 0 page errors, 390x844 / 360x800 / 1360x886 in night,
  day and AMOLED, 36 screenshots in `artifacts/screenshots/media/`.
- `measure-tg-geometry.js` 125/125; `measure-final-ui.js` 509/509; user mute 13/13 (including the centered
  assertion at both viewports), QR 10/10, self-destruct 12/12; `node --check` clean on every changed script.
- `npm test` remains red in 32 pre-existing server suites (script-CSP landing pages, register rate limits,
  privacy copy, settings lastSeen, ws 429) that this client/media pass does not touch; the touched client
  suites above are green.

Assets: `style.css?v=218`, `components.css?v=3`, `icons.js?v=97`, `app.js?v=264`,
`tg/telegram-native.css?v=20`, `tg/tg-geometry.css?v=13`, `tg/user-info.js?v=60`, `tg/bot-info.js?v=13`,
service worker `vortex-v390`.

## 8l. Reported-bug pass — video controls, mute, closing, contacts, copy, menus and the group editor

This pass closes the concrete defects reported after the media review.

**Video player.** The viewer now uses Telegram's single bottom row instead of the mirrored action strip:

- one control row above a 5px progress line, forced `direction: ltr` even in the RTL interface;
- left group: play/pause, volume (hover slider) and `0:00 / 0:05`; right group: rate, picture-in-picture
  and fullscreen. Download, rotate, share and loop live in the top-bar more menu; ±10 s is a gesture.
- Verified by DOM assertions in `scripts/verify-media-ui.js`: `direction === 'ltr'`, left group at the
  left edge with play + time, right group at the right edge with fullscreen, progress line above the row.

**Mute (DM, group, channel).** One centered Telegram sheet is shared by `VXInfoMute`:

- presets 1h/4h/8h/1d/3d/Forever plus the custom date/time field, confirm button, `gm-sheet-centered`
  centering at 1440x900 and 390x844;
- the panel updates in place (`refreshMuteUI` / `refreshGroupMuteUI`) and stays open; unmuting writes
  `muted:false, mutedUntil:null`; server state persists through `/api/chats/state`;
- `scripts/test-user-mute.js` now also covers a real group and a real channel, and asserts the panel
  closes cleanly after muting (the reported "panel does not close" bug).

**Contacts.** `publicUser()`/`/api/me` now return the account's `contacts`, and
`/api/user/:username/contact-details` returns `isContact`. Adding a contact persists and the row flips to
"ویرایش کاربر" after a full page reload. `scripts/test-user-contact-details.js` asserts the persisted
state, `/api/me` hydration and that copying returns `true`.

**Copy actions.** Every copy button (user info, group info, group settings, invite links, vCard share) calls
`window.vxCopyText`, which uses the async Clipboard API and falls back to `document.execCommand('copy')`
when the API is blocked or unavailable, so the toast no longer reports "کپی نشد" in insecure contexts.

**Closing and menus.** Both info panels guard `doClose()` with an `openEpoch`, so reopening during the
slide-out can no longer leave a dead scrim or a null `curPanel`. Every more menu is measured against the
trigger and is forced downward with viewport clamping and internal scrolling. The desktop top-bar "more"
button is gone (mobile-only), and no panels show the old avatar gallery/camera/remove chips.

**Group editor.** The management drawer now reads as a messenger surface, not a foreign dialog:

- 424px wide, 56px top bar, themed solid surface, plain 40px round back button, 56px rows;
- the two big footer buttons are gone; saving uses Telegram's round 54px check button (46px on phones)
  that slides in only when something changed (`data-act="save"` retained for existing flows);
- duplicate value+badge pairs are merged into a single right-aligned value, "all" became "همه"/"هیچ",
  the decorative danger-zone title and `✕` are gone, and the description typo was fixed.

Verification of this pass (all green, no page errors):

| Suite | Result |
|---|---|
| `scripts/verify-media-ui.js` | 229 / 229, 0 page errors, 39 screenshots |
| `scripts/test-user-mute.js` | 27 / 27 (DM desktop+mobile, group, channel) |
| `scripts/test-user-contact-details.js` | 21 / 21 |
| `scripts/test-telegram-native.js` | 109 / 109 |
| `scripts/verify-final-panels.js` | 138 / 138, 45 screenshots (3 viewports x 3 themes) |
| `scripts/measure-tg-geometry.js` | 125 / 125, 0 console errors |
| `scripts/measure-final-ui.js` | 509 / 509, 0 console errors |
| `scripts/test-user-qr.js` / `test-user-actions.js` / `test-user-self-destruct.js` | 10 / 10, 13 / 13, 12 / 12 |

`verify-final-panels.js` is new: it opens the user card, group card and group editor at 1360x886, 390x844
and 360x800 in night, day and AMOLED, and asserts the user-reported rules directly — desktop has no
top-bar more, the more menus open downward, panels close, the avatar field has no chips, and the editor is
themed, 424x wide with a 56px bar, no footer, and a save check that appears on the first edit.

Assets: `style.css?v=219`, `components.css?v=5`, `tg/telegram-native.css?v=21`,
`tg/tg-geometry.css?v=15`, `app.js?v=265`, `group-settings.js?v=10`, `tg/group-info.js?v=38`,
`tg/user-info.js?v=61`, `tg/bot-info.js?v=14`, `components/AvatarUploader.js?v=2`,
`components/GroupManagementPanel.js?v=4`; service worker `vortex-v392` (the shell list now matches
`index.html`, so no stale duplicate entries are precached).

## 8m. Voice, folder flyout and avatar-editing pass

This pass covers the defects reported in the follow-up review.

**Voice message playback.** The bubble used to show the error/retry state after 15 s even when it was
never played, so every voice message looked broken:

- the 15 s load timeout now starts inside `loadAudio()` (when a source is actually attached) and is cleared
  on `loadedmetadata`/`error`; bubble creation no longer arms it;
- the initial state is `voice-cap` with a play glyph, not a spinner; a single tap retries loading and plays;
- `NotAllowedError` (autoplay policy) no longer flips the bubble to the error state, and `onloadedmetadata`
  no longer resets the icon to play while playback is running.
- the legacy `−10 / +10` skip buttons are gone; the bubble is play + waveform + duration under the wave +
  playback speed at the line end, exactly like Telegram. Bars are painted with `currentColor`
  (0.45 opacity resting, 1 when played) so they read correctly on the blue outgoing bubble, and the
  outgoing bubble uses `rgba(255,255,255,.72)` for time/speed instead of the theme outline colour.

**Add to folder.** The inline nested submenu was replaced by Telegram's separate side flyout
(`public/tg/folder-flyout.js`, `window.VXFolderFlyout.open(anchorEl, rid)`):

- it lists every folder with a check state, a divider and "ایجاد پوشه" as the last row, then "پوشه جدید";
- a new folder is created first and the chat is dropped into it in one step; toggling an existing folder
  writes `vxFolders:<me>` and refreshes the chat list;
- the user-info more menu and the group/channel more menu (`onChildren` row) both delegate to it, so the
  chat-menu, the user card and the group card share one implementation. The dead duplicate folder helpers
  in `group-info.js` were removed.

**Avatar editing (own profile, group, channel).** One cropper is reused everywhere:

- `window.openAvatarCrop(file)` opens the Telegram-style crop surface (drag, zoom, rotate, 512x512 PNG)
  above everything (`z-index: 2100`), and the result is uploaded immediately;
- the profile editor sheet now has a circular avatar hero with a camera badge in place of the old raw file
  field; a successful crop updates `state.me`, the panel hero, the mini avatar and the chat list;
- `GroupManagementPanel` uploads through `svc.uploadAvatar` and updates `info.avatar`, the open room and
  the chat list; the group-info picker falls back to the same cropper;
- the profile editor is forced to Telegram's centered dialog (`gm-sheet-centered`, 400px card) instead of
  the 424px side drawer, per the "centered dialogs only" rule.

**Lightbox.** The bottom action row stays removed; the header carries the seven Web K actions
(edit/delete/forward/copy/download/rotate/zoom-in/close), the bottom shows the 274x54 zoom pill, the
`N از M • date` line and the album thumbnails. DOM assertions in `scripts/verify-media-ui.js` were updated
to the new markup (they previously counted the removed bottom row).

Verification of this pass:

| Suite | Result |
|---|---|
| `scripts/verify-media-ui.js` | 256 / 256, 0 page errors, all lightbox/video/music assertions |
| `scripts/verify-final-panels.js` | 138 / 138, 45 screenshots |
| `scripts/test-telegram-native.js` | 111 / 111 |

Live checks on the seeded instance: own avatar crop → `/uploads/av-*.png` in the card and panel hero; group
avatar crop via `مدیریت گروه` → saved in `data/db.json` and rendered; the folder flyout opens at 208x113
inside the viewport from both the user and group menus with "ایجاد پوشه" last; voice bubbles stay in the
play state for 20 s and one tap starts playback (`paused:false`, time advancing).

## 9. Limitations

- No running Telegram Desktop build was available; the official screenshot is the only rendered reference
  and covers shell/list/header/messages/composer only.
- Screenshot-derived values are approximations; source constants are authoritative.
- No pixel-perfect equivalence is claimed. Structural and proportional fidelity is measured.
- The single `test-sw-version` failure is a documented intentional behavior, not a regression.
- `.agents/skills/frontend-design/` is a skill cache, not part of the deliverable.

## 10. Git and deliverable

Main geometry commit: `1fe8ea9` — `feat(ui): apply Telegram Desktop geometry language across VortexGram`.
Final info-panel corrections: `24ffff8` — `fix(info): inline contact editor, compact more menu, centered dialog and resilient channel info`.
Final group/channel corrections: `a2eea58` — `fix(group): align info and management panels, anchored menus and real group actions`.
Final quick-row refinement: `12d86bb` — `refine(info): trim quick rows, anchored group menu and scroll-aware avatar`.
Final menu/topbar polish: `a539e0d` — `polish(group): final menu, folder dropdown, glass topbar and blur budget`.
Final per-panel pass: `2a36155` — `final(info): per-panel menus, contact actions, bot groups and channel labels`.
Final menu/video pass: `f12e8c6` — `final(menu): bottom-right user menu, topbar cleanup and video viewer polish`.
Final alignment pass: `a82e286` — `fix(menu): anchor user menu beside button and clear hero avatar`.
Glass/aurora/detail pass: `4bc1570` - `feat(ui): real glass surfaces, aurora depth and Telegram detail pass`.
Telegram action tiles: `0a14113` - `feat(info): telegram-style profile action tiles`.
Media/dialog pass: `63ba63a` - `feat(media): telegram video viewer, dedicated music player and centered dialogs`.
Reported-bug pass: `4263f1a` - `fix(ui): telegram video controls, shared mute sheet and messenger group editor`.
Voice/folder/avatar pass: `e348cb7` - `fix(media): working voice bubbles, shared folder flyout and real avatar editing`.
No push was performed.

Deliverable: `artifacts/VortexGram_Telegram_Interface_Final.zip` — 726 entries, ≈40.7 MB,
Deflate level 9, CRC32/extraction OK (726 files re-extracted), no `.env`, secrets, `node_modules`, `.git`
or temp DB paths. It contains the changed source (`public/app.js`, `style.css`, `components.css`, `icons.js`,
`public/tg/*` including the new `folder-flyout.js`, `public/components/GroupManagementPanel.js`,
`public/components/AvatarUploader.js`, `index.html`, `sw.js`), the centralized geometry layer,
the media and panel verification scripts, the panel screenshots and media frames (the comparison,
info-fix and group-fix trees are included too), all tests/tools, reference spec, final report,
measurements, verification log, official Telegram reference and the full comparison tree.

Current asset versions after the voice/folder/avatar pass: `style.css?v=224`, `components.css?v=7`,
`tg/telegram-native.css?v=21`, `tg/tg-geometry.css?v=15`, `app.js?v=269`, `group-settings.js?v=11`,
`tg/group-info.js?v=41`, `tg/user-info.js?v=66`, `tg/folder-flyout.js?v=1`,
`tg/bot-info.js?v=14`, `components/AvatarUploader.js?v=3`,
`components/GroupManagementPanel.js?v=6`; service worker `vortex-v402`.

## 11. Telegram-mobile surfaces pass (chat header, attach sheet, context menu, avatar crop)

This pass matches four handheld surfaces against the local Telegram Web K source
(`D:\Projects\Telegram-web-k-master`) and fixes the reported lag.

### 11.1 Floating chat header
- The header is now a rounded glass card with real margins: `.conv-head` radius `16px`,
  `min-height 54px` (52px on phones), no bottom hairline; it lives in a new absolute
  `.conv-top` stack (`padding: calc(6px + safe-area) 8px 0`) so the thread scrolls behind
  rounded corners at every edge.
- `#messages` reserves room for the floating card (`padding-top: calc(64px + safe-area)` on
  phones, `74px` on desktop) so the first bubble is never hidden while scrolled to top.
- Reference: `_chatTopbar.scss` — absolute topbar, `$border-radius-big`, 48px height,
  solid surface; the Vortex card keeps the theme surface + a lighter blur budget.

### 11.2 Attach menu = Telegram bottom sheet
- `#attach-pop.mobile-sheet` is a bottom sheet: 24px top radii, grabber (40×4), solid
  surface with a light 22px blur, spring-in transform.
- Items are a 3-column grid of 56px circular colour-coded tiles with labels (gallery blue,
  file amber, location green, contact indigo, music pink), 26px white glyphs; 50px tiles
  below 360px.

### 11.3 Message context menu = anchored card + reaction pill
- Removed the old full-width bottom-sheet override. `.msg-ctx.mobile` is a `276px` anchored
  card, radius `16px`, `48px` rows, `16px` labels, `24px` icons, opaque
  `--surface-container-highest` surface and no backdrop blur (cheaper and matches
  `_button.scss` `.is-mobile` values: 48px item height, 16px font, 24px icons).
- Reactions moved out of the card into a floating pill (`position:absolute; bottom:100%`,
  48px tall, radius 24px, 38px cells) — exactly the Web K `appendReactionsMenu` mobile
  behaviour where the strip is prepended above the action list.
- Action groups separated by `hr` rules (reply/copy/pin · forward/save · edit/delete/report ·
  select) and `positionMsgCtx` reserves `56px` above the card for the pill so it never
  leaves the viewport.

### 11.4 Avatar crop = full-screen media editor
- `openAvatarCrop` now builds `.vx-crop`: black full-bleed canvas, circular mask
  (`--crop-size` from viewport), X / ✓ top bar, rotate + zoom rail + hint bottom bar.
- Interactions: drag, pinch (two fingers, centre-preserving), mouse wheel, slider, 90° rotate
  (canvas re-render), 512×512 PNG export; ring dims the outside with a `200vmax` shadow.
- Reference: `mediaEditor.scss` / `cropHandles.tsx` (circular `rx = min/2` mask, 56px topbar,
  mobile bottom toolbar).

### 11.5 Info panel centred at small widths
- Below 1024px `.tg-panel-new.vx-info-panel` is a centred floating card:
  `width: min(440px, 100vw - 24px)`, `max-height: 100dvh - 28px`, radius 22px, strong shadow,
  internal scroll, scrim; the conversation keeps its full width (no `margin-inline-end`).
- Verified at 390×844 (366×816, centred) and 360×800 (336×772, centred, 14px bottom gap).

### 11.6 Performance
- Phone blur budget halved for `.conv-head`, `#chat-list-column`, `#nav-sidebar`, `.composer`,
  `#pwa-banner` (24–26px → 10px). Telegram itself uses a near-solid top bar on handhelds.
- `contain: layout paint` on `.msg` isolates paint so appending/re-rendering a message never
  repaints the whole thread.
- `html[data-lowend="1"]` (already detected from CPU/memory/frame time) drops backdrop blur on
  the header, list, composer, menus, sheets, modals and scrim entirely, and stops the sidebar
  brand gradient animation.
- Context menu no longer uses `backdrop-filter` on mobile.

### 11.7 Data fix
- "آخرین بازدید" no longer prints a raw epoch (`1795523179110`). A shared `window.vxSeenText`
  formats ms/s/ISO into "همین حالا / n دقیقه پیش / n ساعت پیش / دیروز / ۳ آذر" for both the
  user-info hero and group member rows.

### 11.8 Verification
- `scripts/verify-media-ui.js` — **256/256** pass.
- `scripts/verify-final-panels.js` — **138/138** pass.
- `scripts/test-telegram-native.js` — **111/111** pass.
- Playwright checks at 390×844, 360×800 (light + night) and 1280×800: header `16px`, attach
  `3` columns/`5` tiles, context radius `16px`, pill inside viewport (`x=9, w=274`), info card
  centred, no page errors.

Current asset versions after this pass: `style.css?v=225`, `tg/telegram-native.css?v=22`,
`tg/tg-geometry.css?v=16`, `tg/glass.css?v=5`, `app.js?v=270`, `tg/group-info.js?v=42`,
`tg/user-info.js?v=67`; service worker `vortex-v403`.

Commit: `4f76239` — `feat(ui): telegram-mobile chat surfaces, centred info card and perf pass`.
Deliverable rebuilt: `artifacts/VortexGram_Telegram_Interface_Final.zip` — 726 entries, ≈40.8 MB
(40,810,832 bytes), Deflate level 9, extracted 726 files OK. No push performed.

## 12. Follow-up: attach drawer, Telegram-mobile header and the contacts bug

### 12.1 Attach menu is a drawer of rows, not tiles
The 3-column tile sheet is gone. `#attach-pop.mobile-sheet` is now a slide-up drawer of
full-width 52px rows (icon badge 36px + 15px label, hairline between rows, 20px top radii,
solid `--surface-container-high` surface, no backdrop blur). This is the Telegram-mobile
layout and is cheaper to paint than the tile grid. The first row is no longer force-focused
on touch, so no focus ring appears when the sheet opens.

### 12.2 Chat header = Web K handheld topbar
At `max-width: 767px` the chat header follows `_chatTopbar.scss` handheld values:

| Property | Value |
| --- | --- |
| Height | 48px (`--chat-topbar-height: 3rem`) |
| Radius | 24px (`$border-radius-big`) |
| Inset | 8px top/sides (`#column-center --page-chats-padding: 8px`) |
| Surface | opaque `--surface-container` (no backdrop filter) |
| Shadow | `0 1px 5px -1px rgba(0,0,0,.28)` |
| Avatar | 42px (`--topbar-avatar-active-size: 2.625rem`) |
| Title / status | 16px/600 and 13px secondary |
| Actions | 40px hit areas; the Vortex-only AI button is hidden on phones |

`#messages` keeps 64px of top padding so the thread starts below the card, then scrolls
under it. Desktop keeps the 54px measured header. Removing the mobile blur also removes a
full-screen GPU pass from the chat header while scrolling.

### 12.3 Contacts list was covered by a legacy overlay class
`span.n` in `.vx-sec-title` (the section counter) collided with the legacy call-overlay rule
`.n { position: fixed; inset: 0; z-index: var(--z-modal) }` in `style.css`. The counter
therefore stretched to the viewport (466×886) and sat above the list, so `elementFromPoint`
returned the badge and the 596 rows looked missing. `.vx-sec-title .n` now resets
`position/inset/z-index/display/backdrop-filter/pointer-events` at a higher specificity
(0,2,0) than the overlay rule. Verified against the admin account: 596 rows, first row at
y=255, hit test returns `.contact-item`.

### 12.4 Verification
- `scripts/verify-final-panels.js` — **138/138**
- `scripts/test-telegram-native.js` — **111/111**
- `scripts/verify-media-ui.js` — **256/256, 0 page errors**
- Playwright 390×844 and 360×800: header `48px`/`24px`/`#0F1730`, avatar `42px`, no blur;
  attach drawer `flex` column with five 52×342/372 rows, 36px badges, 15px labels; live
  admin tab shows the counter inline and the full contact list.

Asset versions after this pass: `style.css?v=226`, `shell.css?v=27`, `tg/glass.css?v=7`,
`app.js?v=272`; service worker `vortex-v405`.
Commit: `35bbb6b` — `fix(ui): telegram-mobile header, attach drawer and contacts overlay bug`.
Deliverable: `artifacts/VortexGram_Telegram_Interface_Final.zip` – 727 entries, 40,812,723 bytes,
Deflate level 9, extraction verified. No push performed.

## 13. Telegram-parity audit pass — ten screens

Ten 390×844 captures (night theme, DPR 1, one deterministic fixture) are in
`screenshots/ui-audit/` and packed as `screenshots/ui-audit.zip` (1,571,881 bytes).

| # | File | Screen | What it proves |
| --- | --- | --- | --- |
| 01 | `01_contacts.png` | Contacts | 56px bar, invite/calls rows, last-seen subtitles, full-width rows |
| 02 | `02_chats.png` | Chat list | Folders, search field, previews, unread state, no active-row tint |
| 03 | `03_chat.png` | Conversation | Frosted 48px/24px header, photos, day separator, composer |
| 04 | `04_composer.png` | Multiline composer | Pill grows 48 → 107px, textarea 38 → 132px, mic swaps to send |
| 05 | `05_attach.png` | Attach sheet | Handle, camera-first strip, Gallery tab active, row list |
| 06 | `06_attach_poll.png` | Attach sheet | Poll pane swaps in, tab bar auto-scrolls to the active tab |
| 07 | `07_pin.png` | Pin banner | Gradient edge, label + `۱/۲`, one-line preview, ×, prev/next |
| 08 | `08_profile.png` | My Profile | Bar, actions, info card, tabs, empty state, FAB |
| 09 | `09_mini_player.png` | Mini player | Plate fixed above the pill, cover/title/artist, pause, close |
| 10 | `10_full_player.png` | Full player | Disc, title, seek + times, transport, volume, queue |

### 13.1 Defects found while shooting (all fixed)

- **Downloaded photos stayed invisible.** `attachImageTransfer()` hid the `<img>` in
  `showManual()` and never restored `visibility` on success, so a photo that finished
  downloading occupied its full height but painted nothing. Both the IndexedDB fast path
  and the network path now reset `visibility` when the blob is attached.
- **Latin-only contact names sat on the wrong edge.** `dir="auto"` on `.ci-name`/`.ci-sub`
  turned the row body LTR, so `admin` was flush left while every Persian row was flush right.
  Dropping it keeps bidi rendering (the Latin run is still LTR) and restores RTL alignment,
  with the admin badge next to the name.
- **My Profile buried its empty state under the floating pill.** Mobile Telegram treats
  My Profile as a pushed screen, so the tab bar is now hidden while
  `#view-host[data-view="profile"]` is mounted; the back control stays in the 56px bar, the
  FAB drops from 84px to 24px and the scroll padding matches.
- **The composer had a fixed height.** `tg-geometry.css` pinned `.composer` to
  52px/48px, so the auto-growing textarea escaped the pill after the first line. It is now
  `height:auto; min-height: var(--tg-geo-compose)` with `align-items:flex-end`; the pill
  measured 48px empty and 107px at five lines (textarea 38 → 132px).
- **Mini player covered the last chat rows.** With `body.vxm-active` the list now gets
  88px of extra bottom padding on phones, so the final row can scroll clear of the plate.
- **Pinned-message fixtures could not be persisted.** `messages.kind` and `scheduled.kind`
  rejected `system`/`location`/`contact`, which made every `saveDB()` after a pin or a
  location/contact message roll back. Migration `0012_message_kinds` widens both CHECKs.

### 13.2 Verification

- `scripts/verify-final-panels.js` – **138/138**
- `scripts/test-telegram-native.js` – **111/111**
- `scripts/verify-media-ui.js` – **256/256**, 9 benign 404 console lines, 0 page errors
- `node --check public/app.js`
- Asset versions after this pass: `tg/glass.css?v=10`, `tg/tg-geometry.css?v=17`,
  `app.js?v=275`; service worker `vortex-v409`. No push performed.

---

## 14. Telegram bubble parity — tails, inline receipts, flat composer (night)

A last-loaded stylesheet, `public/tg/telegram-parity.css`, restates Telegram's
mobile message layer without editing `glass.css` or `tg-geometry.css`. Loading it
after both keeps equal-specificity rules winning by cascade order, and every new
token is prefixed `--tgm-*` so it cannot collide with the `--tg-*` namespace that
`telegram-tokens.css` uses across the info and settings surfaces.

### 14.1 Scope of the exact palette

Telegram's own dark values are scoped to `html[data-theme="night"]` only:

| token | value | user |
| --- | --- | --- |
| `--tgm-sent` | `#766AC8` | outgoing bubble |
| `--tgm-received` | `#182533` | incoming bubble |
| `--tgm-brand` | `#2AABEE` | send button, active tab, badges, chips |
| `--tgm-online` | `#0AC630` | online dot |
| `--tgm-dot-ring` | `#0E1621` | knockout ring, chat-list page |
| `--tgm-read` | `#5DC452` | read receipts |

Day, AMOLED and custom accents map the same variables onto their existing
tokens, so those themes keep their identity; the solid fills, CSS tails, tight
padding, flat composer and page colour are night-only. The frosted header and
floating pill nav stay as shipped, per the scope decision.

### 14.2 Bubble geometry

- 18px radius on every text bubble, with only the closing corner of a run
  flattened to 2px (`grp-last` / `grp-only`). RTL mirrors the brief: outgoing
  bubbles sit on the left with the flattened corner bottom-left, incoming on the
  right with it bottom-right.
- The tail is a pure-CSS 8px triangle on the group-closing bubble only
  (`::after` for outgoing, `::before` for incoming, mirrored in LTR), same colour
  as the fill so there is no seam.
- **Trap fixed:** `glass.css` uses `contain: paint` on `.msg` as a scroll
  optimisation, which clipped the tail because it sits 8px outside the bubble.
  Text rows now use `contain: layout style`, keeping the layout isolation and
  dropping only the paint clip.
- 16px / 21px body text, 6px 10px 5px inner padding and an 80% max width on
  phones match Telegram's box; emoji-only and sticker messages keep their own
  type scale.

### 14.3 Grouping window and inline receipts

- `applyMsgGrouping()` now requires the same sender, adjacency **and** a gap
  under five minutes (`dataset.time` is written on every row for this), so a
  long pause starts a new run instead of stacking one tail-less block.
- The timestamp lives inside `.msg-body` for text messages and floats to the
  inline-end of the last line (`margin-inline-start: 6px`), so it ends the text
  instead of taking a row of its own; `.msg-body:has(> .msg-meta)` becomes
  `flow-root` to contain the float.
- `.msg-time` renders `time + status` at 11px with 16px ticks: clock for queued,
  alert for failed, double check for delivered and the double check in
  `#5DC452` (`.is-read`) once the peer's read marker passes the message.
  `refreshReadTicks()` swaps the glyph and toggles the class when a read event
  arrives, so an open thread updates without a re-render.
- Media without a caption gets the same meta as a translucent chip over the
  bottom inline-end corner of the picture; captioned media keeps it under the
  caption.

### 14.4 Composer, list and navigation

- The composer container is the Telegram input surface: `#17212B`, no border,
  no blur, 24px radius, 52px baseline that grows to eight lines (184px
  textarea), 40px brand send circle and mic↔send swap at 150ms.
- Mobile list rows are full-bleed 72px with 54px avatars, 16px names, 14px
  previews, 13px times; the search field is a 36px pill, folder chips are 32px,
  and the online dot is 16px `#0AC630` with a 2.5px knockout ring in the page
  colour. The chat list and conversation surfaces use `#0E1621` in night so the
  bubbles sit on Telegram's page colour.
- The pill nav keeps its shipped geometry with 24px icons, 10px labels and a
  20px brand badge.

### 14.5 Verification

- `scripts/verify-final-panels.js` – **138/138**
- `scripts/test-telegram-native.js` – **111/111**
- `scripts/verify-media-ui.js` – **256/256** (one flaky first run reproduced
  clean), 9 benign 404 console lines, 0 page errors
- `node --check public/app.js`
- 390×844 night audit re-shot to `screenshots/ui-audit/` (10 screens) and
  `screenshots/ui-audit.zip`; measured: row 72px, avatar 54px, search 36px,
  chip 32px, dot 16px `rgb(10,198,48)`, composer 52px, send 40px, page
  `#0E1621`, sent `rgb(118,106,200)`, received `rgb(24,37,51)`, tick 16px.
- **Rooms stuck at one message.** `hydrateRooms()` cleared the persisted
  `previewOnly` flag on restore, so a room cached as a single WS preview looked
  complete: `openRoom()` rendered the preview and asked only for messages
  `after` its timestamp, which left the thread at one message until a
  reconnect. The flag is now kept, so a preview room requests full history on
  open (verified: 1 → 28 messages rendered). The mobile audit's "room fixture
  short" warning disappeared with it.
- Asset versions after this pass: `tg/telegram-parity.css?v=6`, `app.js?v=279`;
  service worker `vortex-v417`. No push performed.




---

## Pass 15 - accent #3E88F7 sweep, flat surfaces, real iOS layout

Final correction layer: `public/tg/telegram-parity.css` sections 17-18.

### Accent and surfaces
- Single accent `#3E88F7` for unread badges, send button, nav/header buttons,
  selected tab, links, profile info values and attach icons. Tab/nav badges are
  `#EB5545`. No `#2AABEE` left in `public/` (grep: 0 hits), no navy strip,
  no glass blur on header, composer, tab bar, profile tabs or chat cards.
- Outgoing bubble is flat `#3E88F7` (gradient removed), incoming flat
  `#1C1C1D`, both without border or shadow. Tail colours follow the flat fills.
- Chat list: `#000` page, `#1D1D1D` header, folder strip transparent, labelled
  text tabs with a 2px `#3E88F7` underline, pinned rows full-bleed `#1C1C1D`.
- Bottom tab bar is full width, flat `#1C1C1D`, 1px `#2C2C2E` top hairline as
  in iOS (the floating glass pill and its sliding accent indicator are gone).
- Settings: `#1D1D1D` header, single search pill, single-line 52px rows with the
  value pushed to the trailing edge, `#1C1C1D` cards.
- Profile (other/group): full-screen panel, flat `#3E88F7` avatar with the
  initial letter (story ring and its nav navy-glow removed), info rows show a
  12px `#8D8E93` label above a 17px accent value, toggle rows keep a real row
  layout, tabs strip flat black with plain count values, media tiles `#1C1C1D`.
- Attach sheet: photo grid only (no list rows), `repeat(3, minmax(0,1fr))`
  square tiles, one icon bar (Gallery, File, Location, Contact, Poll) with all
  icons on the accent, no underline over labels, sheet height hugs its content.

### Measured on the 390x844, DPR 2, night, RTL build
- outgoing bubble `rgb(62,136,247)`, background-image none, radius
  `18px 18px 4px`, tail bottom-right; incoming `rgb(28,28,29)`, tail
  bottom-left, bubble border 0 and box-shadow none on both.
- time block is a flex row inside the bubble, 4px above the bubble padding, at
  the trailing edge (never inline with text).
- chat header / composer / tab bar `rgb(28,28,29)`; settings header and search
  strip `rgb(29,29,29)`; profile labels `#8D8E93`, values `#3E88F7`.
- attach grid 3 x 120px square cells inside 390px, icon bar 5 x 71px (no
  horizontal scroll: scrollWidth === clientWidth).
- overflow probe across all 19 shots: empty object (no clipped or overflowing
  element flagged).

### Verification
- `node --check public/app.js` - clean
- `scripts/verify-final-panels.js` - **138/138**
- `scripts/test-telegram-native.js` - **111/111**
- Screenshot pass `screenshots/parity-v283/` (19 PNG) +
  `computed-styles.json` + `overflow.json`, packed as
  `screenshots/parity-v283.zip`.
- `19_call_screen` skipped: `LIVEKIT_ENABLED` is false in this environment, so
  the call overlay never mounts. All other 19 shots captured.
- Asset versions: `app.js?v=285`, `tg/user-info.js?v=70`,
  `tg/telegram-parity.css?v=17`, service worker `vortex-v428`. No push.


---

## Pass 16 — source-driven tokens (Telegram-iOS) + review round

Source of truth: `TelegramMessenger/Telegram-iOS` (blobless shallow clone at
`D:\ref\Telegram-iOS`), files read with `git show HEAD:<path>`. Specs with
`file:line` citations live in `docs/parity/`.

### Values corrected against source
- Outgoing bubble was flat `#3E88F7`; the source gradient is
  `#61BCF9 → #0088FF` (DefaultDarkPresentationTheme.swift:568,584). Restored.
- Incoming bubble `#1C1C1D` → `#1D1D1D` at alpha `0.9` (:524,530,546).
- Bubble time/meta → `rgba(255,255,255,0.5)` (:562,170), links white.
- Header / tab bar back to `rgba(29,29,29,0.9)` with a real blur plus the
  `#545458` @0.55 hairline (:349,351); the previous flat, blur-free pass was wrong.
- Chat list rows: avatar 60 (ChatListItem.swift:2294), title 16/600, preview 15,
  date 14 (:2601-2604), colours `#fff`/`#8d8e93` (:491-495), pinned `#1c1c1d` (:487).
- Search field `rgba(255,255,255,0.1)` with `#8f8f8f` placeholder (:378-380).
- Switch `#39393d` off / `#67ce67` on (:409-411); action sheet `rgba(28,28,29,0.8)`
  (:751); context menu `rgba(37,37,37,0.78)` (:772); destructive `#eb5545`.
- Chat wallpaper: the four built-in night colours `#598bf6 #7a5eef #d67cff #f38b58`
  (:334-339) darkened over `#0b0b0c`.
- Settings rows reordered to the item-list order: icon leading, text, chevron trailing.

### Review round (browser comments)
- Bottom nav and chat header are floating capsules again (`border-radius:999px`).
- Chat header back button is detached as its own 46px circle, outside the capsule.
- `#cl-edit` ("ویرایش") removed from the chat list header.
- Composer textarea scrollbar removed (`scrollbar-width:none` + webkit).
- Profile hero rounded 18px; profile column unified (hero, action strip, info card,
  toggle card, tabs and media grid share the 8px inset and 18px radius; rows use
  inset hairlines) instead of loose chunks.

### Verification
- `node --check public/app.js` — clean.
- `scripts/verify-final-panels.js` — 138/138; `scripts/test-telegram-native.js` — 111/111.
- Screenshot pass `screenshots/parity-v283/` — 19 PNG + `computed-styles.json` +
  `overflow.json`, packed to `screenshots/parity-v283.zip`.
- Overflow probe across all shots: `{}` (nothing clipped or overflowing).
- `docs/parity/diff.md`: every measured colour/type value matches the cited source line.
- `19_call_screen` skipped: `LIVEKIT_ENABLED` is false, the call overlay never mounts.
- Asset versions: `tg/telegram-parity.css?v=23`, `app.js?v=285`,
  `tg/user-info.js?v=70`, service worker `vortex-v434`. No push.
