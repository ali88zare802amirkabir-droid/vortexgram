# Settings — source-driven

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Page | background | `#000000` | DefaultDarkPresentationTheme.swift:417,419 | page | implemented |
| Block | background | `#1c1c1d` | :428 | card | implemented |
| Row | title / value | `#ffffff` / `#98989e` | :421-422 | row | implemented |
| Row | separator | `#545458` alpha `0.55` | :485 | inset hairline | implemented |
| Row | highlighted | `#313135` | :430 | pressed | implemented |
| Row | destructive | `#eb5545` | :426 | delete | implemented |
| Switch | frame / knob / on | `#39393d` / `#121212` / `#67ce67` | :409-411 | toggle | implemented |
| Search | field fill / placeholder | `#ffffff` `0.1` / `#8f8f8f` | :378-380 | search pill | implemented |
| Header | bg | `#1d1d1d` alpha `0.9` | :349 | header | implemented |

## Not found / uncertain
- Row height for `ItemListUI` rows is computed in `ItemListControllerNode`; 52px used.
- Section header spacing/typography not extracted.
