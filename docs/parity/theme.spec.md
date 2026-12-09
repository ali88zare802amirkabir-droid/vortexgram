# Theme tokens (Night) — source-driven

Source: `TelegramMessenger/Telegram-iOS`, clone at `D:\ref\Telegram-iOS` (shallow, blobless),
read with `git show HEAD:<path>`. Line numbers below are from the current `master`.

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Accent | accent color | `0x3e88f7` | DefaultDarkPresentationTheme.swift:7 | `--tg-accent` | implemented |
| Unread badge | fill / text | `0xeb5545` / `0xffffff` | :86-87 | `--tg-badge` | implemented |
| Navigation bar | blurred bg | `#1d1d1d` alpha `0.9` | :349 | `--tg-nav-blurred` | implemented |
| Navigation bar | opaque bg | `#1d1d1d` mixed `10%` black | :350 | `--tg-nav-opaque` | implemented |
| Navigation bar | separator | `#545458` alpha `0.55` | :351 | `--tg-separator` | implemented |
| Navigation bar | button / title | `#ffffff` | :343,:345 | panel text | implemented |
| Navigation bar | secondary title | `#ffffff` alpha `0.5` | :346 | subtitle | implemented |
| Tab bar | bg / separator | nav blurred bg, `#545458` `0.55` | :363-373 | `--tg-nav-blurred` | implemented |
| Tab bar | selected icon/text | `accentColor` | :100 | `#3E88F7` | implemented |
| Tab bar | badge | `#eb5545` fill, `#ffffff` text | :86-87,:100 | badge | implemented |
| Navigation search | bar bg | `#1c1c1d` | :376 | search strip | implemented |
| Navigation search | field fill | `#ffffff` alpha `0.1` | :378 | `--tg-search-fill` | implemented |
| Navigation search | placeholder / icon | `#8f8f8f` | :380-382 | `--tg-placeholder` | implemented |
| List (settings) | page bg | `#000000` | :417,:419 | page | implemented |
| List (settings) | block bg | `#1c1c1d` | :428 | card | implemented |
| List (settings) | modal block bg | `#2c2c2e` | :429 | modal sheet | implemented |
| List (settings) | primary / secondary text | `#ffffff` / `#98989e` | :421-422 | row title / value | implemented |
| List (settings) | separator | `#545458` alpha `0.55` | :485 | row hairline | implemented |
| List (settings) | highlighted row | `#313135` | :430 | pressed state | implemented |
| List (settings) | destructive | `#eb5545` | :426 | delete row | implemented |
| Chat list | page bg | `#000000` | :484 | page | implemented |
| Chat list | item bg | `#000000` | :486 | row | implemented |
| Chat list | pinned item bg | `#1c1c1d` | :487 | pinned row | implemented |
| Chat list | highlighted / pinned highlighted | `#121212` / `#2b2b2c` | :488-489 | pressed state | implemented |
| Chat list | selected | `#191919` | :490 | active row | implemented |
| Chat list | separator | `#545458` alpha `0.55` | :485 | row hairline | implemented |
| Chat list | title | `#ffffff` | :491 | title | implemented |
| Chat list | date / preview | `#8d8e93` | :493,:495 | time / preview | implemented |
| Bubble (in) | fill | `#1d1d1d` alpha `0.9` | :530,:546 (alpha :524) | `--tg-bubble-in` | implemented |
| Bubble (in) | primary / secondary text | `#ffffff` / `#ffffff` `0.5` | :562 | bubble text / time | implemented |
| Bubble (out) | fill | gradient `#61bcf9` → `#0088ff` | :568,:584 | `--tg-bubble-out-a/b` | implemented |
| Bubble (out) | primary text | `#ffffff` (lightness < 0.735) | :169 | bubble text | implemented |
| Bubble (out) | secondary text | `#ffffff` alpha `0.5` | :170 | time | implemented |
| Chat wallpaper | default colors | `#598bf6 #7a5eef #d67cff #f38b58` | :334-339 | wall layer | implemented |
| Switch | frame / knob | `#39393d` / `#121212` | :409-410 | control | implemented |
| Switch | on | `#67ce67` | :411 | control | implemented |
| Action sheet | bg / item | `#1c1c1d` alpha `0.8` | :750-751 | attach sheet | implemented |
| Action sheet | separator | `#545458` alpha `0.55` | :754 | sheet hairline | implemented |
| Action sheet | destructive | `#eb5545` | :756 | delete action | implemented |
| Context menu | bg | `#252525` alpha `0.78` | :772 | menu | implemented |

## Not found / uncertain
- Bubble corner radii (`presentationData.chatBubbleCorners.mainRadius`) are not in the
  fetched files (they live in `TelegramPresentationData/PresentationData`, not fetched yet).
  Current CSS keeps 18px main / 4px merge — unverified against source.
- Row height of a chat list item is derived in `ChatListItemNode.asyncLayout` (not
  extracted); current 76px is derived from the 60px source avatar plus 8px insets.
- Composer input field colour is not in the dark theme base (chat input panel theme
  lives in a different file); `#0f0f0f` above is the list input field, not the composer.
