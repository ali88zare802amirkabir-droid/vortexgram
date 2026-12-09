# Chat list — source-driven

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Row | avatar diameter | `min(60, base*60/17)` = 60 | ChatListItem.swift:2294 | 60px | implemented |
| Row | title font | semibold `16` | ChatListItem.swift:2601 | 16px/600 | implemented |
| Row | preview font | regular `15` | ChatListItem.swift:2602 | 15px/400 | implemented |
| Row | date font | regular `14` | ChatListItem.swift:2604 | 14px/400 | implemented |
| Row | title / preview / date color | `#fff` / `#8d8e93` / `#8d8e93` | DefaultDarkPresentationTheme.swift:491-495 | tokens | implemented |
| Row | separator inset | left `0` | ChatListItem.swift:2423 | full-bleed hairline | implemented |
| Row | first header inset | top `29` | ChatListItem.swift:2423 | section gap | implemented |
| Row | pinned bg | `#1c1c1d` | DefaultDarkPresentationTheme.swift:487 | pinned row | implemented |
| Row | highlighted bg | `#121212` | :488 | pressed | implemented |
| Header | bg | `#1d1d1d` alpha `0.9` + blur | :349 | header capsule | implemented (capsule shape is a user request, see report) |

## Not found / uncertain
- Row height: not extracted (derived layout). 76px used.
- Folder strip (chat list filters) is a Telegram Web/Android pattern; the iOS chat list
  exposes folders through the title menu instead of a tab strip. Kept as a tab strip
  because the app already had it and the review asked for underlined tabs.
