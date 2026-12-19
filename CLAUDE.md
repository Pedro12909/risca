# Risca

Risca (Portuguese for "stroke" or "line", as in striking a todo through) is a minimal, text-only weekly planner. It shows a week of days with todos, plus custom lists like Someday or Groceries, and makes moving todos between days and lists effortless. It works offline, needs no account and the core is free forever.

## Source documents

These are the source of truth. Read the relevant one before building a feature, and flag any conflict instead of guessing.

- [docs/spec.md](docs/spec.md): product specification, with stable requirement ids (FR-x, NFR-x). Cite them in commits and pull requests.
- [docs/architecture.md](docs/architecture.md): architecture overview, data model, risks.
- [docs/adr/](docs/adr/README.md): the 11 accepted architecture decision records.
- [docs/design.md](docs/design.md): design direction "Margin", theme tokens, layouts.

When a decision changes, update these docs in the same pull request. A changed architecture decision gets a new ADR that supersedes the old one.

## How to work in this repo

- The maintainer does not write the code. Claude writes it and the maintainer reviews all of it thoroughly.
- So optimise for review: small, readable, explicit code over clever or powerful code. Few dependencies, simple tooling, no magic.
- Keep pull requests small and focused, one concern each, with a clear description of what changed and why.
- Ask before adding a dependency the ADRs don't name. Dependencies must have licences compatible with Apache 2.0.
- Build nothing the spec puts out of scope.

## Product rules to keep in mind

- Week view: 5 days on desktop by default (a setting picks 1 to 7), yesterday is the left-most column and today the second (rolling window); a portrait phone shows today. Week starts Monday. Move 1 or 7 days; T jumps back to that default view.
- Todos: plain text, 1 to 140 characters, no notes or formatting. Done todos are struck through and stay in place.
- Rollover: undone todos from past days move to the top of today. It runs on app open and on `visibilitychange` when the local date has changed; there is no midnight timer.
- Lists: a collapsible shelf under the week, one flat row. Defaults: Someday, Groceries, Wishlist. Lists never roll over.
- Recurring todos live on days only, never in lists. Undone occurrences roll over until the next one, never duplicated.
- Everything possible by drag is also possible by keyboard and a "Move to..." menu. Build those paths before drag.
- Undo and redo for every action, within the session.
- Offline-first, no account, no server, no analytics, no third-party requests.
- WCAG 2.2 AA, English UI with all strings externalised, dates follow the locale.
- Last 2 major versions of Chrome, Edge, Firefox and Safari. Usable in under 1 s with years of history.

Out of scope for now: labels, filters, priorities, subtasks, attachments, notes, search, date picker, list groups, export and import, reminders, collaboration, sync, analytics, AI.

## Stack (from the ADRs)

- TypeScript, strict, everywhere (ADR-001).
- React 19 single-page app built with Vite. State lives in the domain layer and Dexie live queries; no global state library. dnd-kit for drag, React Aria for menus and dialogs (ADR-002).
- IndexedDB through Dexie 4, only behind a `Repository` interface (ADR-003).
- UUIDv7 ids, fractional-index ordering keys, dates as local `YYYY-MM-DD` strings, tombstones instead of deletes (ADR-004).
- Recurrence expanded on read, stored only when touched; rollover written once per local day (ADR-005).
- Every user action is an `Operation` with an inverse, applied by one `apply()`. The UI never writes to storage directly (ADR-006).
- Every change carries a hybrid logical clock and device id and is appended to a local change log, ready for sync in v3 (ADR-007).
- Native apps later by wrapping the web app with Capacitor and Tauri 2; keep platform APIs behind small adapters (ADR-008).
- Static hosting on AWS Amplify Hosting, `vite-plugin-pwa` service worker, strict CSP (ADR-009).
- Vitest + fast-check for the domain, fake-indexeddb for storage, Playwright on Chromium, Firefox and WebKit, axe-core for accessibility, CI on GitHub Actions (ADR-010).
- Temporal with `temporal-polyfill`, `Intl` formatting, Paraglide JS for strings, plain CSS with custom properties, Figtree self-hosted (ADR-011).
- TypeScript 7 (the native compiler), oxlint with type-aware rules (`oxlint-tsgolint`) and Prettier, agreed with the maintainer; not an ADR. ESLint was dropped because typescript-eslint does not support TypeScript 7. Markdown is excluded from Prettier.

Layering: UI dispatches operations and renders live queries; the domain layer is plain TypeScript with no React, Dexie or browser globals, and owns every rule; storage sits behind the repository. Date and clock logic are pure functions with an injected clock, and are the most heavily tested code. Every Dexie schema change is a versioned migration with a test.

## Roadmap

1. v1: offline planner, single device.
2. v1.x: polish and navigation (date picker, search, list groups, export and import).
3. v2: public launch, still without sync. Backup file against storage eviction, security headers, trademark check.
4. v3: sync by device pairing (code or QR) through an end-to-end encrypted relay, then accounts.
5. Later: native apps, calendar integration.

## Repository state

v1 is built: the domain (`src/domain`: dates, ids, order keys, HLC, operations with undo, recurrence, rollover, the `Planner`), Dexie storage (`src/storage`), browser adapters (`src/platform`) and the React UI (`src/ui`). UI strings are in `messages/en.json`, compiled by Paraglide into `src/paraglide` (generated, not committed; `npm run i18n`, which the other scripts run first). oxlint enforces the layering imports (`.oxlintrc.json`).

Before opening a pull request run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`; CI runs the same plus `npm run test:e2e` (Playwright on Chromium, Firefox and WebKit, with axe-core).

## License

Apache 2.0, with a `NOTICE` file. The licence grants no rights to the Risca name or logo.
