# Risca: product specification

## Overview

The app is a minimal, text-first weekly planner that works fully offline, needs no account, and has no subscription. The user sees a rolling week of day columns, types short todos into each day, and drags them between days and a row of custom lists such as Someday or Groceries.

The product name is **Risca**, Portuguese for a stroke or line, as in striking through a finished todo. The product is inspired by the mechanics of existing column-based weekly planners, but it has its own name, visual identity and branding.

Two problems drive it:

- Comparable planners are online-only, so they fail without a connection.
- They sit behind a paid subscription.

The app is built for its author first, then serves as a portfolio piece, then launches publicly as an open-source product.

**How to read this doc:** items marked **Assumption** were inferred rather than confirmed and should be checked. Requirement IDs (FR-x, NFR-x) are stable so later docs and tickets can refer to them.

## Goals and non-goals

The goal is a planner that opens instantly, works with no network, and stays simple enough to need no manual.

**Goals**

1. Plan a week at a glance: every day of the coming week visible at once on a wide screen.
2. Capture a todo in under two seconds: one key or one tap, type, Enter.
3. Move anything anywhere easily: drag, keyboard or a "Move to" menu, between days and lists.
4. Work fully offline, forever, with no account, on web and mobile web.
5. Stay minimal: plain text only, no labels, filters or priorities.
6. Be free and open source, with no subscription required for the core app.
7. Be good enough to show as a portfolio piece: polished, accessible and fast.

**Non-goals**

- Being a project manager, calendar, or notes app.
- Team or shared use.
- Monetising the core offline app.

## Users

The primary user is the author; the secondary audience is anyone who wants a simple, offline, subscription-free weekly planner.

| User | Context | What they need most |
| --- | --- | --- |
| Author (primary, v1) | Plans their week on a laptop, checks and edits on their phone | Fast capture, easy rearranging, works offline, free |
| Portfolio reviewers | Recruiters and engineers opening a demo link | A polished, fast app that shows product and engineering judgement |
| Public users (post-launch) | People who left paid or online-only planners | Same as the author, plus later: sync across devices, privacy |

**Confirmed:** a single person uses the app; there is no concept of shared workspaces or multiple users on one device.

## Features

v1 has seven feature areas: the week view, todos, lists, recurring todos, moving and ordering, the phone layout, and settings. Detailed rules are in Functional requirements.

### Week view

- Wide screens show 5 day columns side by side by default, from 1 to 7 with a setting. On launch the left-most column is yesterday, so today is the second column.
- Each column shows the date and weekday, with today visually highlighted.
- The user moves the window 1 day or 7 days backward or forward, and can jump back to today.
- Past days remain viewable indefinitely.

### Todos

- A todo is a single line of plain text, up to 140 characters, that wraps visually.
- Todos can be added, edited inline, completed (struck through), un-completed, and deleted with undo.
- Undone todos from past days roll over to today automatically.

### Lists

- A collapsible shelf below the week shows custom lists as columns in one horizontal row.
- New users start with three lists: Someday, Groceries, Wishlist.
- Lists can be created, renamed, reordered and deleted, with no limit on number.
- List todos behave like day todos, except they never roll over.

### Recurring todos

- A todo can repeat daily, on weekdays, weekly on chosen days, or monthly on a date.
- An undone occurrence rolls over until the next occurrence appears, so duplicates never stack.

### Moving and ordering

- Desktop: drag and drop, keyboard shortcuts, and a "Move to" menu (Tomorrow, Next week, a date, a list).
- Phone: long-press to drag, swipe one way to complete, swipe the other way to push to tomorrow.
- Every action can be undone and redone.

### Phone layout

- Portrait: one day at a time, swipe left or right to change day; lists live on a separate tab.
- Landscape: several days side by side, like the wide layout.

### Settings

- Theme: system, light or dark.
- Where rolled-over todos land (top or bottom of today).
- Where completed todos go (stay in place or sink to the bottom).
- Recurring rollover behaviour (roll over until next occurrence, or skip missed ones).

## Functional requirements

Every requirement below is in v1 unless marked otherwise.

### Week view and navigation

| ID | Requirement |
| --- | --- |
| FR-1 | On wide screens (landscape, roughly 1024 px and up) the app shows consecutive day columns of equal width: 5 by default, or the number set in FR-76. **Changed 19 December 2026** (was: always 7), so each todo has more room. |
| FR-2 | On launch, and when the user presses T or the Today control, the left-most column is yesterday and today is the second column. On a portrait phone, which shows one day, that day is today. **Changed 16 December 2026** (was: the left-most column is today). |
| FR-3 | On-screen buttons are the primary way to move the visible window back or forward by 1 day and by 7 days. Keyboard shortcuts are a secondary way: Left and right arrow keys move by 1 day; Shift + arrow moves by 7 days. |
| FR-4 | Each column header shows the weekday name and the date, formatted by the device locale. Today is visually distinct. |
| FR-5 | Weeks are considered to start on Monday wherever a week boundary matters (e.g. "Next week" in the Move to menu). Every day is styled the same; weekends get no special treatment. |
| FR-6 | Past days are viewable with no time limit in v1. |
| FR-7 | Each day column shows all its todos; if they exceed the column height, the column scrolls on its own. |
| FR-8 | Later (not v1): setting for which day is the left-most column; date picker to jump to any date; search. |

### Todos

| ID | Requirement |
| --- | --- |
| FR-10 | A todo has plain text only (no formatting, links, notes or other fields) up to 140 characters. Input stops accepting characters at the limit. A character counter appears only when the text nears the limit (from about 120 characters) and is hidden otherwise. |
| FR-11 | A todo displays on one logical line and wraps visually when longer than the column. |
| FR-12 | Adding: clicking or tapping the empty space below a day's or list's last todo opens a new todo there. Pressing Space (when not already editing) opens a new todo at the bottom of today. Enter saves and opens another new todo below; Escape or an empty value cancels. |
| FR-13 | Editing: clicking or tapping a todo's text edits it inline. Enter or clicking away saves. Clearing all text and saving deletes the todo (with undo). |
| FR-14 | Completing: a checkbox-style control, or a swipe on touch, marks the todo done. A done todo is struck through and stays in place by default (setting: sink to bottom). Completing again restores it. |
| FR-15 | Deleting: instant, with an Undo toast for about 5 seconds. No confirmation dialog. |
| FR-16 | Rollover: when the app opens or becomes visible again on a new local day (there is no midnight timer in v1), every undone todo on a past day moves to today. Rolled-over todos go to the top of today by default (setting: bottom), keeping their relative order. Done todos never move. |
| FR-17 | Rollover never applies to todos in lists. |

### Lists

| ID | Requirement |
| --- | --- |
| FR-20 | A shelf below the week shows lists as columns in one horizontal row, scrolling sideways if they do not fit. |
| FR-21 | The shelf can be collapsed and expanded; its state is remembered. It is not resizable. |
| FR-22 | First launch creates three lists, in order: Someday, Groceries, Wishlist. |
| FR-23 | A "New list" control at the end of the row creates a list and puts its title in edit mode. |
| FR-24 | Lists can be renamed inline, reordered with their menu (Move left, Move right), and deleted. **Changed 16 December 2026:** lists are not draggable (was: reordered by drag and via a menu). Deleting a list deletes its todos, with undo. There is no limit on the number of lists. |
| FR-25 | Todos in lists support everything in FR-10 to FR-15. |
| FR-26 | Later (not v1): grouping lists into tabs. |

### Recurring todos

| ID | Requirement |
| --- | --- |
| FR-30 | A day todo can be set to repeat: daily, every weekday (Mon–Fri), weekly on chosen days, or monthly on a chosen date. Nothing else (no "every 3rd Tuesday", no end dates) in v1. |
| FR-31 | Recurring todos show a small repeat indicator. Repetition is set from the todo's menu, keeping the main UI text-only. |
| FR-32 | Each occurrence is completed independently. |
| FR-33 | If an occurrence is undone, it rolls over like any todo until the next occurrence appears; then the old one is removed so only one copy exists. Setting: instead skip missed occurrences (they never roll over). |
| FR-34 | Monthly on the 29th–31st falls on the last day of shorter months by default; a setting moves it to the first day of the next month instead (FR-75)**.** |
| FR-35 | Editing a recurring todo's text, changing its repeat, or deleting it asks which occurrences to apply to: "This one", "This and future ones", or "All" (like common calendar apps). |
| FR-36 | Recurring todos cannot live in lists; they exist on days only. |

### Moving and ordering

| ID | Requirement |
| --- | --- |
| FR-40 | Any todo can be dragged to any position in any day or list, including reordering within the same column. |
| FR-41 | While dragging near the left or right edge of the week, the window scrolls by a day so todos can move beyond the visible 7 days. |
| FR-42 | Each todo has a "Move to" menu: Today, Tomorrow, Next week (Monday), any list. A date picker entry arrives with FR-8. |
| FR-43 | Touch: long-press starts a drag with a clear lift effect and haptic feedback where supported. Swipe right on a todo completes it (the common convention for a positive action). Swipe left pushes it to tomorrow, matching the page gesture where swiping left reveals the next day. A todo swipe starts on the todo itself; swiping on empty space or the day header changes the day. Both swipes show their action label and colour as the row moves, trigger only past about 40% of the row width, and offer Undo. |
| FR-44 | Moving a recurring occurrence moves only that occurrence. |

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | New todo at the bottom of today |
| ← / → | Move the window 1 day |
| Shift + ← / → | Move the window 7 days |
| T | Jump to today |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| ? | Show shortcut help |

Shortcuts are inactive while typing in a todo. There is no keyboard selection or navigation between individual todos in v1.

### Undo and redo

| ID | Requirement |
| --- | --- |
| FR-50 | Every change (add, edit, complete, delete, move, reorder, list changes, recurrence changes) can be undone and redone. |
| FR-51 | History lasts at least the current session; it is cleared on reload. |

### Phone layout

| ID | Requirement |
| --- | --- |
| FR-60 | In portrait on narrow screens the app shows one day at a time; swiping left or right changes the day. |
| FR-61 | Lists live on a separate tab, reached from a bottom tab bar (Days, Lists). This is the v1 approach; phone list placement will be revisited after real use. |
| FR-62 | Rotating to landscape shows several days side by side; the count depends on width. |
| FR-63 | Later (not v1): vertical scrolling through days. |

### Settings

| ID | Requirement |
| --- | --- |
| FR-70 | Theme: System (default), Light, Dark. |
| FR-71 | Rolled-over todos: Top (default) or Bottom of today. |
| FR-72 | Completed todos: Stay in place (default) or Sink to bottom. |
| FR-73 | Missed recurring todos: Roll over until next occurrence (default) or Skip. |
| FR-75 | Monthly repeats on a date a month lacks (29th–31st): Last day of the month (default) or First day of next month. |
| FR-76 | Days shown: 1 to 7 (default 5). Narrower windows show fewer if they do not fit; portrait phones always show one (FR-60). Added 19 December 2026. |
| FR-74 | Settings are stored locally with the data. |

### Data

| ID | Requirement |
| --- | --- |
| FR-80 | All data is stored on the device and survives reloads, restarts and going offline. |
| FR-81 | The data model has three entities: Todo (id, text, done, position, day or list, recurrence link, timestamps), List (id, name, position) and Recurrence rule (id, text, pattern). Every record has an updated-at timestamp, so last-edit-wins sync can be added later without migration. |
| FR-82 | Deleted records are soft-deleted (tombstoned) for the same reason. |
| FR-83 | Later (not v1): export and import. |

## Non-functional requirements

The app must be offline-first, fast with years of data, accessible to WCAG 2.2 AA, and private by default.

### Offline and platform

| ID | Requirement |
| --- | --- |
| NFR-1 | Delivered as an installable web app (PWA) that works on desktop and mobile browsers. |
| NFR-2 | After the first visit, every feature works with no network connection, indefinitely. |
| NFR-3 | No account, sign-in or server is needed to use the app. |
| NFR-4 | Supports the last two major versions of Chrome, Edge, Firefox and Safari (desktop and iOS/Android). |
| NFR-5 | The data layer is separate from the UI so the same core can later power native mobile and desktop apps. |

### Performance

| ID | Requirement |
| --- | --- |
| NFR-10 | Usable (week visible and accepting input) within 1 second of opening on a mid-range phone, from cache. |
| NFR-11 | Stays smooth with years of history. Benchmark: a test dataset of 50,000 todos (about 7 years of a heavy user adding 20 a day) must meet NFR-10 and NFR-12. Only the visible days and lists are loaded and rendered, using date-indexed storage, so total history size should not affect speed. |
| NFR-12 | Interactions (typing, checking, dragging) respond within 100 ms; drag animations run at 60 fps. |
| NFR-13 | Keep the initial download light. No hard limit; about 200 KB compressed (excluding the font) is a guideline, and any heavy dependency needs a reason. |

### Reliability and data safety

| ID | Requirement |
| --- | --- |
| NFR-20 | Every change is saved locally immediately; no data is lost if the tab, browser or phone closes. |
| NFR-21 | The app asks the browser for persistent storage so data is not evicted. |
| NFR-22 | Data format is versioned with migrations, so updates never lose data. |

### Accessibility

| ID | Requirement |
| --- | --- |
| NFR-30 | Meets WCAG 2.2 AA in light and dark themes. |
| NFR-31 | Everything possible by drag is also possible without it (Move to menu, reorder menu). |
| NFR-32 | Screen readers announce days, lists, todo state, and the result of moves and undo. |
| NFR-33 | Respects reduced-motion settings; touch targets are at least 24 × 24 px (44 px preferred on touch). |

### Look and feel

| ID | Requirement |
| --- | --- |
| NFR-40 | Minimal and text-first: lots of whitespace, thin dividers, one accent colour, no icons where text is clearer. |
| NFR-41 | Its own identity: must not reuse the name, logo, colours, typefaces or distinctive visual style of any existing planner. **Decision (16 December 2026):** ruled notebook rows are used anyway, by the maintainer's choice; the rest of the look (ink on paper, Figtree, no accent colour, today circle) keeps Risca distinct. |
| NFR-42 | Typeface: an open-licence font that is not a common default (avoid Inter, Roboto, system UI). **Decision:** Figtree for everything (chosen); Atkinson Hyperlegible Next as a fallback if legibility testing calls for it. Self-hosted so it works offline. |
| NFR-43 | Light and dark themes follow the system setting, with a manual override (FR-70). |

### Privacy and localisation

| ID | Requirement |
| --- | --- |
| NFR-50 | No analytics, tracking or third-party requests in v1. Data never leaves the device. |
| NFR-51 | Later: opt-in, privacy-friendly analytics and crash reporting only. |
| NFR-52 | English UI, with all strings externalised so translations can be added without code changes. |
| NFR-53 | Dates, weekday names and number formats follow the device locale. |

### Openness

| ID | Requirement |
| --- | --- |
| NFR-60 | Source code is public under the Apache License 2.0, with a NOTICE file crediting the author. The licence grants no rights to the Risca name or logo. |
| NFR-61 | The core offline app is free forever. |

## Scope and roadmap

v1 is a single-device, offline web app with the week view, todos, lists, recurring todos, moving, undo, and settings. Everything else is sequenced after it; phases have no dates yet.

| Phase | Theme | Includes |
| --- | --- | --- |
| v1 | Personal offline planner | All FR and NFR above not marked "Later". Web and mobile web, installable, one device. |
| v1.x | Polish and navigation | Date picker, search, configurable left-most day, list groups (tabs), vertical day scrolling on phone, export and import. |
| v2 | Public launch | Still single-device and account-free. Data retention policy, opt-in analytics, translations. |
| v3 | Multi-device | Device-to-device sync by pairing code or QR code, last edit wins per todo; then user accounts and account-based sync (possibly paid). |
| Later | Platforms and integrations | Native mobile and desktop apps, calendar integration and sync. |

**Assumption:** the order of v1.x items is a proposal. Confirmed: sync is not in v1, public launch comes before sync, and accounts come after pairing.

## Out of scope

These are excluded from v1; the first group is excluded for the foreseeable future to keep the app minimal.

**Not planned**

- Labels, tags, filters, priorities
- Subtasks and checklists inside todos
- Notes, details or descriptions on todos
- Text formatting (bold, italic, headings, sub-headings, colour highlights)
- Attachments and images
- AI features

**Not in v1, possibly later**

- Sync of any kind, user accounts
- Export and import
- Search and date picker
- List groups
- Calendar integration
- Native mobile and desktop apps
- Analytics and crash reporting (opt-in only)
- Data retention limits

**Out of scope for now**

- Collaboration and shared lists
- Due times, reminders and notifications
- Time-blocking or hour-level scheduling

## Open questions

One question remains, and it does not block v1 design. Sync pricing is deferred until sync is planned.

- **Trademark check:** before public launch, search trademark registers for "Risca" in software classes (9 and 42) and check domains. A quick app store and web search found no conflicting apps.

Every "**Assumption**" in the requirements also needs a quick yes or no.
