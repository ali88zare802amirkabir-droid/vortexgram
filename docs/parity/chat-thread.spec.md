# Chat thread — source-driven

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Outgoing bubble | fill | gradient `#61bcf9` → `#0088ff` | DefaultDarkPresentationTheme.swift:568,584 | gradient | implemented |
| Outgoing bubble | text / time | `#ffffff` / `#ffffff` `0.5` | :169-170 | text / meta | implemented |
| Incoming bubble | fill | `#1d1d1d` alpha `0.9` | :530,546 | `rgba(29,29,29,.9)` | implemented |
| Incoming bubble | text / time | `#ffffff` / `#ffffff` `0.5` | :562 | text / meta | implemented |
| Bubbles | stroke / shadow | `.clear` / `nil` | :532-533 | none | implemented |
| Chat background | default wallpaper | `#598bf6 #7a5eef #d67cff #f38b58` | :334-339 | darkened gradient | implemented |
| Header | bg | `#1d1d1d` alpha `0.9` + blur | :349 | header | implemented |
| Header | separator | `#545458` alpha `0.55` | :351 | hairline | implemented |
| Header | title / subtitle | `#ffffff` / `#ffffff` `0.5` | :345-346 | title / status | implemented |
| Composer | send button | accent circle, white arrow | :7 (accent) | 40px circle | implemented |
| Composer | placeholder | `#8f8f8f` | :380 | placeholder | implemented |

## Not found / uncertain
- Bubble corner radius and tail geometry: `chatBubbleCorners` is not in the fetched
  files. CSS keeps 18px / 4px and the existing tail triangles.
- Composer bar height and field fill are not in the dark theme file (chat input panel
  theme is separate). Current 52px bar / `#2c2c2e` field is unverified.
- Date header pill, unread separator and service message plate are not extracted yet.
