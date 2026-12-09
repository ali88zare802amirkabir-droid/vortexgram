# Peer profile — source-driven

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Page | background | `#000000` | DefaultDarkPresentationTheme.swift:417,419 | page | implemented |
| Blocks | background | `#1c1c1d` | :428 | hero / info card | implemented |
| Secondary text | label | `#98989e` | :422 | 12px label | implemented |
| Accent text | value | `#3e88f7` | :7 | value | implemented |
| Tabs | selected accent | `#3e88f7` | :7 | underline | implemented |
| Media tile | placeholder | `#1f1f1f` mixed `#ffffff` `5%` | :563 | tile | implemented |
| Switch | on | `#67ce67` | :411 | toggle | implemented |

## Not found / uncertain
- `PeerInfoHeaderNode` metrics (hero height, avatar size, action button sizing) were not
  fetched. Current 276px hero, 100px avatar and 58px action tiles are unverified.
- Story ring: the source draws one only when the peer has an active story; the app has no
  story model, so the ring is removed (matches "no story → no ring").
