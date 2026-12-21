# Risca: design direction

The chosen direction is concept **"Margin"**: monochrome ink on warm paper, text first, no boxes, with thin ruled rows like a notebook page. Two other concepts (rounded day cards, and a heavy ink rule with a marker stroke) and a "Margin" variant with lists in a left margin were explored and rejected.

## Principles

- Ink on paper. One ink colour, greys for secondary text, no accent colour.
- Thin ruled rows, like a notebook page: every day shows at least 10 rows (lists 6), filled or empty, and always at least one empty row. There is no "+ Add" button: the first empty row after the todos is where a new todo starts (a click there, or the button it is for keyboard and screen-reader users, labelled "Add a todo to …"). Clicking any lower empty row also starts a todo on that first free row. Cursors: a todo shows the grab cursor, that first empty row the text cursor, and the other empty rows the normal arrow. The ruled line starts where the text starts; the checkbox sits in a gutter to its left, and shows only on hover, with keyboard focus, or on touch screens (which have no hover). A hovered todo's text eases 3 px to the right and shows the grab cursor; the text cursor appears only while editing. Rows have no visible menu button: a right-click (or the Menu key or Shift+F10 on a focused todo) opens its actions. Touch screens, which have no right-click, keep a "⋯" button. The row being typed in shows a dimmed circle, as does an empty row with keyboard focus. No borders or cards; whitespace separates days. (Changed from "no ruled rows" by the maintainer on 16 December 2026.)
- Today is a filled ink circle behind its date number. Other days show the number without a circle.
- Done todos are struck through and turn the muted grey.
- Lowercase wordmark "risca", weight 800.
- Stay clearly distinct from other column planners: no red accent, no uppercase day names, rules in translucent ink rather than a coloured line.

## Theme tokens

Plain CSS custom properties (ADR-011). Values from the design mockups.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#F7F6F3` | `#151514` | Page background (warm paper) |
| `--ink` | `#1C1B19` | `#ECE9E3` | Text, today circle, focus ring |
| `--mute` | `#6B6862` | `#8F8B85` | Weekday names, done todos, secondary text |
| `--soft` | `#EDEBE6` | `#242321` | Lists shelf, phone tab bar, button hover |
| `--faint` | `#B9B6AF` | `#4A4844` | Decoration only; no text uses it yet |
| `--focus-fill` | `--ink` at 14% | `--ink` at 14% | Behind an icon button or circle with keyboard focus |
| `--rule` | `--ink` at 10% | `--ink` at 10% | The ruled line under each row; translucent so it reads the same on the page and the shelf |

Check every pair against WCAG 2.2 AA when implementing; `--faint` is for hints only, never for text the user must read.

**Contrast changes made while implementing:** the mockups' light `--mute` (`#77746E`) is 4.31:1 on `--bg` and 3.91:1 on `--soft`, below AA for small text, so it is darkened to `#6B6862` (5.14:1 and 4.66:1). `--faint` is about 1.8:1 in both themes, so no text uses it (NFR-30).

## Type

Figtree, self-hosted, weights 400, 500, 600 and 800.

| Element | Desktop | Phone |
| --- | --- | --- |
| Todo text | 15 px, line height 1.45, 5 px vertical padding | 16 px, line height 1.4, 11 px vertical padding |
| Date number | 22 px / 600 in a 46 px circle | 26 px / 600 in a 56 px circle |
| Weekday | 14 px / 500, muted | 24 px / 600, with a muted 14 px line below ("Today, 13 December") |
| List name | 15 px / 600 | Pill buttons, 15 px / 500 |
| Wordmark | 24 px / 800, letter spacing -0.5 px | 20 px / 800 |

## Desktop layout (about 1440 px wide)

- **Header:** wordmark on the left, then the month and year in muted text, then the navigation group: back 7 days, back 1 day, "Today", forward 1 day, forward 7 days. A light/dark toggle at the far right. Round 40 px buttons with a `--soft` hover.
- **Week:** a grid of 5 day columns by default (1 to 7 with the Days shown setting, FR-76), equal widths, 28 px gaps, 40 px side padding. Each column has the date header (circle or number plus weekday), the todos on ruled rows.
- **Lists shelf:** a full-width band in `--soft` under the week. A "Lists" toggle with a chevron on the left folds it; "+ New list" on the right. Lists sit in the same column grid as the days, each with a 15 px / 600 name and its todos on ruled rows.
- Focus: never a box or outline (maintainer's choice, 16 December 2026). Keyboard focus stays visible, as WCAG 2.4.7 requires: text buttons get a 2 px ink underline, icon buttons a soft `--focus-fill` circle, checkboxes and radios a soft halo, menu items the `--soft` highlight. Text fields show only the text cursor.
- Typing: Enter saves and moves down a row (into the next todo, or a new one after the last). Tab saves and moves to a new todo in the next day (Shift+Tab: previous day; on the shelf, the next or previous list). Escape cancels.

## Phone layout (390 × 844)

- **Header:** wordmark and the theme toggle.
- **Days tab:** one day. Date circle, weekday and the relative date line, then previous and next day buttons (44 px). Todos below on ruled rows. A muted hint at the bottom: "Swipe right to finish, left to push to tomorrow".
- **Lists tab:** "Lists" heading, a row of pill buttons, one per list (the selected one filled with ink), a "+" pill for a new list, then the selected list's todos on ruled rows.
- **Tab bar:** bottom, on `--soft`, two tabs "Days" and "Lists" with simple stroke icons, 64 px tall.
- Touch targets are 44 px.

## Icons

Simple inline stroke SVGs, 1.8 px stroke, round caps, `currentColor`, `aria-hidden` with a labelled button. No emoji, no icon font.
