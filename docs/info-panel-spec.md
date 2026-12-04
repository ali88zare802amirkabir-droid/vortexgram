# Info panel geometry spec (Telegram reference)

Sources:
- A: `Ajaxy/telegram-tt` at `C:/Users/PC-ali/AppData/Local/Temp/opencode/telegram-tt`, root font 16px (`src/styles/index.scss:36`).
- B: `telegramdesktop/tdesktop` `Telegram/SourceFiles/info/info.style` at `C:/Users/PC-ali/AppData/Local/Temp/opencode/info.style`.
- C: attached Telegram screenshots (contact desktop/mobile, channel, group, edit, bot).
- D: current task geometry lock (explicit user instruction).

| Element | Property | Value | Source |
|---|---|---|---|
| Right column | width (desktop) | 424px | D (lock). Upstream A `src/styles/_variables.scss:314,315` = 26.5rem − 1rem = 408px; lock overrides. |
| Right column | width (mobile) | 100vw | A `src/styles/_variables.scss:469`; D lock |
| Top bar | height | 56px | B `infoLayerTopBarHeight` line 244; D lock |
| Hero avatar | diameter | 96px | C screenshots (contact/channel/bot). B line 361 =72px desktop; A line 381 =120px web. Attached screenshots are authoritative. |
| Hero avatar → name | gap | 4px | C screenshots (stacked layout) |
| Hero name | font-size / weight | 16px / 700 | A line 374 (1.25rem), B `infoProfileCover name` 16px semibold |
| Hero name | line-height | 22px | A line 374 (1.375rem = 22px) |
| Status | font-size / line-height | 14px / 17px | A lines 280,404 (0.875rem); B `infoProfileStatus` maxHeight 18px |
| Info row | height | 56px | B `infoMembersHeader: 56px` line 597; D lock |
| Info row | padding | 9px 30px 7px 79px | B `infoProfileLabeledPadding` line 461 (79px start, 9px top, 30px end, 7px bottom) |
| Info icon | size | 24px | B `infoToggle size: 24px` line 30 |
| Icon → text | gap | 12px | B `infoProfileSkip` line 459 (7px) + icon width; D row rhythm |
| Value | font-size / weight | 16px / 600 | C screenshots (value prominent); B `infoTopBarTitle` 14px semibold line 130; lock keeps Vortex type scale |
| Label | font-size / line-height | 12px / 15px | C screenshots (small caption under value); B `infoProfileStatus` 14px max 18px |
| Order inside row | value above label | — | C screenshots (Bio / Username, Description / Invite Link) |
| Section separator | height | 1px | B `infoProfileSeparatorPadding` line 463; existing Vortex border token |
| Media tab row | height | 36px | C screenshots (pill tabs); B `infoMediaHeaderHeight: 28px` line 655 |
| Media tile | gap / radius | 2px / 10px | B `infoMediaSkip: 2px` line 656; C screenshots rounded tiles |
| Member row | height / avatar | 56px / 42px | B lines 597 and `infoPersonalChannelUserpic` (42px) |
| Danger row | height / skip | 56px / 8px | B `infoBlockButtonSkip: 8px` line 611; D row lock |
| Risky rows | order | Block / Leave / Report | C first screenshot action sheet; current panel fields are server-backed |

Deviations kept by explicit lock: panel width 424px (upstream 408px), top bar 56px (tdesktop 54px), row 56px (upstream SettingsButton padding yields ~42–52px). These are user-locked geometry, not guesses.
