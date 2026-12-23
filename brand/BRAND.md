# effector-vite brand

The sign is a flamingo with a ring on its leg. Scientists put a numbered ring on a bird so that it can be told from all others. The plugin does the same with an effector unit: it gives the unit a sid. The wing is a comet, for the speed of Vite.

## Colors

| Role              | Hex                                        |
| ----------------- | ------------------------------------------ |
| Background, dark  | `#0E0E0F`                                  |
| Text, dark        | `#ECEAE6`                                  |
| Background, light | `#F5F4F1`                                  |
| Text, light       | `#151515`                                  |
| Bird, dark        | `#7446FF`, `#D92FE0`, `#FF3F86`, `#FFB57E` |
| Bird, light       | `#5B2BFF`, `#C91FD6`, `#FF2E78`, `#FF9A55` |
| Ring, dark        | `#7DF3FF`, `#22CFFF`, `#0E86FF`            |
| Ring, light       | `#3FD9FF`, `#07A9F7`, `#0868E8`            |
| Accent            | `#8A3FFC`                                  |

The accent is for badges, buttons and links. The site takes a darker shade of it for text on light and a lighter one for text on dark.

## Font

Geist Medium by Vercel, SIL Open Font License 1.1, https://github.com/vercel/geist-font. The name is always in lower case, tracking is -0.02em. The letters in SVG are curves, so no font is needed.

## Sizes

- `mark` is for 48 px and more.
- `icon` and `favicon` are for smaller sizes. They have thicker lines, no ring and a comet without rays.
- `logo-mono` is for one color. Do not make `mark` gray: the ring and the comet need gaps, and only the mono version has them.

Do not turn the bird, mirror it or change its colors.

## Files

`on-dark` is for a dark background, `on-light` for a light one. The background of `logo`, `mark` and `icon` is transparent.

- `svg/logo-on-*.svg`, `svg/logo-mono-on-*.svg`, `svg/mark-on-*.svg`, `svg/icon-on-*.svg`
- `svg/favicon.svg` has one set of colors for both themes
- `svg/readme-header-*.svg`, `svg/social-preview.svg`, `svg/avatar.svg`, and the same in `png`
