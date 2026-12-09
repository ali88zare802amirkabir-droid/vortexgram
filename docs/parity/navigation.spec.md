# Navigation / tab bar — source-driven

| Element | Property | Source value | File:line | CSS equivalent | Status |
|---|---|---|---|---|---|
| Nav bar | blurred bg | `#1d1d1d` alpha `0.9` | DefaultDarkPresentationTheme.swift:349 | `rgba(29,29,29,.9)` + blur(20px) | implemented |
| Nav bar | opaque bg | `#1d1d1d` + `10%` black | :350 | fallback | implemented |
| Nav bar | separator | `#545458` alpha `0.55` | :351 | hairline | implemented |
| Nav bar | button / accent text | accent `#3e88f7` | :101 | icon colour | implemented |
| Tab bar | bg | nav blurred bg | :364 | capsule fill | implemented |
| Tab bar | separator | `#545458` alpha `0.55` | :365 | hairline | implemented |
| Tab bar | icon / label | `#ffffff` | :366-369 | label | implemented |
| Tab bar | selected | accent | :100 | selected tint/pill | implemented |
| Tab bar | badge | `#eb5545` / `#ffffff` | :86-87,:100 | badge | implemented |

## Deviation (user request)
- The reviewer asked for the bottom bar to be "گرد و کپسولی" (rounded capsule) and the
  chat header likewise, so both are floating capsules. The source draws a full-width
  bar with a 0.5px separator; the capsule shape is the one knowing deviation from source.
