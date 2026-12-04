# Telegram Desktop geometry specification (measured)

This is the **geometry-only** reference for the full VortexGram transformation. Colors, gradients, glass,
message bubble colors, themes and typography family remain VortexGram's. Telegram is used only for shape,
proportion, spacing, layout and interaction structure.

## Reference sources

1. Official Telegram Desktop source, shallow clone at
   `C:/Users/PC-ali/AppData/Local/Temp/opencode/tdesktop` (branch `master`, fetched 2026-12-04).
   All line numbers below are from that checkout.
2. Official rendered screenshot downloaded from `https://desktop.telegram.org/img/td_laptop.png`,
   saved at `design-reference/telegram-official/td_laptop.png` (840×487).
   This is the official marketing screenshot of Telegram Desktop on macOS, used for visual structure and
   proportional sanity checks. Its exact OS scale is not published, so screenshot-only values are marked
   **approximate** and never override the source constants.
3. `https://desktop.telegram.org/` (reachable) and `https://github.com/telegramdesktop/tdesktop` (reachable).
   `telegram.org/apps` was not reachable earlier; the desktop site is now reachable.

No build of Telegram Desktop is installed locally. No interactive inspection of a running Telegram Desktop
window was possible. Reference screenshots for profile/group/channel/bot/settings/dialogs are not available
on disk; those areas use source constants and are marked as such.

## Measured source constants

### Application shell
| Constant | Value | Source |
|---|---|---|
| Default window | 800×600 | `window/window.style:15-16` |
| Big default window | 1024×768 | `window/window.style:17-18` |
| Minimum window | 380×480 | `window/window.style:13-14` |
| Folder rail width | 72px | `window/window.style:237` (`windowFiltersWidth`) |
| Folder icon row min height | 54px | `window/window.style:262,267` |
| Folder row min height (compact) | 44px | `window/window.style:257,278` |
| Folder avatar radius | 17px / 14px | `window/window.style:283-284` |
| Wide-chat breakpoint | 880px | `window/window.style:48` (`adaptiveChatWideWidth`) |
| Conversation minimum width | 380px | `ui/chat/chat.style:179` |

### Conversation list
| Constant | Value | Source |
|---|---|---|
| Row height | 62px | `dialogs/dialogs.style:91` (`dialogsRowHeight`) |
| Row padding | 10px 8px 10px 8px | `dialogs/dialogs.style:97` |
| Avatar diameter | 46px | `dialogs/dialogs.style:98` |
| Name left offset | 68px | `dialogs/dialogs.style:99` |
| Name top offset | 10px | `dialogs/dialogs.style:100` |
| Preview left offset | 68px | `dialogs/dialogs.style:101` |
| Preview top offset | 34px | `dialogs/dialogs.style:102` |
| Search field height | 38px | `dialogs/dialogs.style:475` |
| Search avatar size | 28px | `dialogs/dialogs.style:476` |
| Search padding | 10px | `dialogs/dialogs.style:477` |
| Unread badge height | 19px | `dialogs/dialogs.style:79` |
| Forum row height | 44px | `dialogs/dialogs.style:723` |

### Chat header and toolbar
| Constant | Value | Source |
|---|---|---|
| Info-layer top bar | 56px | `info/info.style:262` (`infoLayerTopBarHeight`) |
| Profile top bar | 54px | `info/info.style:136` (`infoTopBarHeight`) |
| Top-bar title max height | 20px | `info/info.style:151` |
| Top-bar back button | 60×56 | `info/info.style:138-141,264-266` |
| Ripple hit area | 40px | `info/info.style:270` |

### Messages
| Constant | Value | Source |
|---|---|---|
| Maximum message width | 430px | `ui/chat/chat.style:14` (`msgMaxWidth`) |
| Minimum message width | 160px | `ui/chat/chat.style:22` |
| Message padding | 11px 8px 11px 8px | `ui/chat/chat.style:25` |
| Outer message margins | 16px 6px 56px 2px | `ui/chat/chat.style:52` |
| Attached message top margin | 0px | `ui/chat/chat.style:53` |
| Bubble radius, large | 16px | `ui/chat/chat.style:327` |
| Bubble radius, small | `roundRadiusLarge` | `ui/chat/chat.style:326` |
| File thumb radius | 4px / 12px | `ui/chat/chat.style:379-380` |
| Reply preview height | 32px | `ui/chat/chat.style:65` |
| Reply padding | 6px 6px 11px 6px | `ui/chat/chat.style:91` |
| Service message padding | 12px 3px 12px 4px | `ui/chat/chat.style:95` |
| Date font size | 13px | `ui/chat/chat.style:21` |
| Photo size in message | 33px | `ui/chat/chat.style:23` |
| Bottom history padding | 8px | `ui/chat/chat.style:205` |

### Composer
| Constant | Value | Source |
|---|---|---|
| Input maximum height | 224px | `chat_helpers/chat_helpers.style:1364` |
| Input fade height | 6px | `chat_helpers/chat_helpers.style:1365` |
| Send-button padding | 9px | `chat_helpers/chat_helpers.style:1370` |
| Attach button | 44×46 | `chat_helpers/chat_helpers.style:1371-1372` |
| Attach ripple area | 40px | `chat_helpers/chat_helpers.style:1374` |
| Emoji panel width | 345px | `chat_helpers/chat_helpers.style:532` |
| Emoji panel radius | 8px | `chat_helpers/chat_helpers.style:541` |
| Reply bar height | 49px | `chat_helpers/chat_helpers.style:1183` |
| Pinned bar button | 52×62 | `chat_helpers/chat_helpers.style:1245-1246` |

### Information panels
| Constant | Value | Source |
|---|---|---|
| Minimal panel width | 324px | `info/info.style:409` |
| Desired panel width | 392px | `info/info.style:410` |
| Top bar | 56px | `info/info.style:262` |
| Members header row | 56px | `info/info.style:629` |
| Media grid gap | 2px | `info/info.style:688` |
| Profile action button | 52px with 23px icon | `info/info.style:368-369` |
| Panel box radius | `boxRadius` | `info/info.style:356,1173` |

VortexGram's locked desktop panel width stays 424px; it is deliberately slightly wider than upstream's
392px desired width and is an explicit user decision, documented in `docs/info-panel-spec.md`.

### Dialogs and settings
| Constant | Value | Source |
|---|---|---|
| Box minimum width | 320px | `boxes/boxes.style:42` |
| Search box minimum width | 300px | `boxes/boxes.style:156` |
| Box radius | `roundRadiusLarge` | `boxes/boxes.style:508` |
| Settings narrow minimum width | 300px | `settings/settings.style:548,1116,1124,1128` |
| Settings photo block height | 162px | `settings/settings.style:243` |

## Official screenshot measurements (approximate)

Derived from `design-reference/telegram-official/td_laptop.png` by pixel edge detection. The screenshot is
downscaled from the real window; the exact factor is not published. Values in parentheses are the estimate
after dividing by an assumed 0.75–0.82 scale factor. They are used only as a proportional sanity check.

| Area | Screenshot pixels | Approx. CSS px | Comment |
|---|---|---|---|
| App window | x 147–696, y 44–409 (549×365) | ~800×600 | Matches `windowDefaultWidth/Height` |
| Folder rail + chat list | x 147–344 (197) | ~240–263 | Source rail 72 + list ~180–190 |
| Conversation pane | x 344–696 (352) | ~430–470 | Wide enough for 430px message cap |
| Top bar | y 44–88 (44) | ~54–59 | Matches source 54/56 |
| Composer | y 383–409 (26) | ~32–35 | Compact input + buttons |
| Chat row pitch | ~35–40 | ~46–53 | Directionally consistent with 62px source row but compressed by the screenshot scale |

## Centralized geometry layer

All transformational geometry will live in `public/tg/tg-geometry.css`, loaded after the existing token and
component stylesheets and before the info-panel rules. It defines only `--tg-*` geometry variables and rules
that consume them. It must not define colors, backgrounds, gradients, shadows or glass values.

Token names:

```css
:root {
  --tg-rail-width: 72px;
  --tg-chatlist-width: 300px;
  --tg-row-height: 62px;
  --tg-avatar: 46px;
  --tg-row-pad-inline: 8px;
  --tg-row-name-offset: 68px;
  --tg-search-height: 38px;
  --tg-topbar-height: 54px;
  --tg-header-avatar: 34px;
  --tg-msg-max-width: 430px;
  --tg-msg-pad-block: 11px;
  --tg-msg-pad-inline: 8px;
  --tg-bubble-radius: 16px;
  --tg-msg-gap: 2px;
  --tg-compose-button: 44px;
  --tg-compose-max-height: 224px;
  --tg-panel-width: 424px;
  --tg-info-topbar: 56px;
  --tg-info-row: 56px;
  --tg-media-gap: 2px;
  --tg-box-radius: 12px;
  --tg-touch-target: 44px;
}
```

Mobile does not shrink desktop geometry blindly: the rail collapses, the chat list becomes full width, the
panel becomes a full-screen sheet, and touch targets keep at least 44px.

## Verification plan

`scripts/measure-tg-geometry.js` will measure the rendered DOM for every component at all nine required
viewports and write `artifacts/tg-geometry-measurements.json`. Screenshots go to
`artifacts/telegram-geometry-comparison/<area>/` as `reference.png` (where available), `before.png`,
`after.png`, and a side-by-side composite. Missing references are recorded in a `MISSING.md` in that area.
