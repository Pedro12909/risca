# Risca: architecture and tech stack

## Summary

Risca v1 is a static, installable web app with no server: TypeScript and React 19 in the browser, all data in IndexedDB through Dexie, served from a static host. Every record is shaped for a later last-edit-wins sync, and the same web code is wrapped with Capacitor (mobile) and Tauri (desktop) when native apps come.

| Area | Recommendation | Main alternative | ADR |
| --- | --- | --- | --- |
| Language | TypeScript (strict) | Plain JavaScript | ADR-001 |
| UI framework | React 19 + Vite, single-page app | Svelte 5 + Vite; Expo | ADR-002 |
| Local storage | IndexedDB via Dexie 4, behind a repository interface | SQLite (WASM) on OPFS | ADR-003 |
| Data model | UUIDv7 ids, fractional ordering keys, calendar dates as strings, soft deletes | Auto-increment ids, integer positions | ADR-004 |
| Recurrence and rollover | Series rules expanded on read; rollover rewrites dates once per day | Pre-generated occurrences; display-only rollover | ADR-005 |
| Undo and redo | In-memory command stack of reversible operations | Snapshot history | ADR-006 |
| Sync readiness | Per-field last-write-wins with hybrid logical clocks and a local change log | CRDT library (Yjs, Automerge); Dexie Cloud | ADR-007 |
| Path to native | Capacitor for iOS and Android, Tauri 2 for desktop, same codebase | React Native or Flutter rewrite | ADR-008 |
| Hosting | AWS Amplify Hosting, service worker for offline | Netlify, Cloudflare Pages | ADR-009 |
| Testing | Vitest + fast-check for the domain, Playwright on Chromium, Firefox and WebKit, axe for accessibility | Jest, Cypress | ADR-010 |
| Dates, i18n, styling | Temporal (polyfilled for Safari), Intl, Paraglide messages, plain CSS with custom properties | date-fns, i18next, Tailwind | ADR-011 |

Assumptions are marked **[A]** throughout. The author chose TypeScript for the backend and asked for a modern, easily cross-platform frontend, which is why ADR-002 picks React.

## Context and constraints

The architecture is driven by the [product specification](spec.md) and the chosen "Margin" design. The constraints that shape it most:

| Constraint | What it forces |
| --- | --- |
| Offline-first, no account, free forever | No backend in v1; the device is the source of truth |
| Installable web app first, native later | One web codebase that can be wrapped, not rewritten |
| Sync later: pairing by code or QR, then accounts, last edit wins | Global ids, timestamps and tombstones on every record from day one |
| Recurring todos, rollover at local midnight | A clear rule for what is stored versus computed, and careful date handling |
| Undo and redo for every action, at least per session | Every change goes through one reversible operation layer |
| Years of history, usable in under 1 s | Indexed queries by date range; never load all todos |
| WCAG 2.2 AA, i18n-ready, dates follow locale | Keyboard and "move to" paths beside drag; no hard-coded strings or date formats |
| Last 2 major versions of Chrome, Edge, Firefox, Safari | Safari is the lowest common denominator for storage and new APIs |
| Apache 2.0, no analytics | Dependencies must have compatible licences; no tracking scripts |

### Assumptions

- **[A1]** Claude writes the code and the author reviews all of it thoroughly (confirmed), so a small and readable stack beats a powerful one, and simple, explicit code beats clever code.
- **[A2]** TypeScript is the single language for app and future backend (confirmed).
- **[A3]** Data volume stays small: roughly 20 todos a day for 10 years is about 75,000 records, well within IndexedDB comfort.
- **[A4]** No server of any kind ships before v3 (sync).
- **[A5]** Export and import stay out of v1, as the spec says, and a backup file against browser eviction waits until the v2 public launch (see Risks).
- **[A6]** One time zone per device; travelling across zones moves "today" with the device clock.

## Architecture overview

The UI only dispatches operations and renders live queries. The domain layer owns every rule (ordering, recurrence, rollover, undo) and is plain TypeScript, so it survives a framework change or a native shell. Storage sits behind one repository interface, which is what lets IndexedDB be swapped for native SQLite and lets the change log feed sync in v3. There is no app server in v1: the host only serves files, and the service worker keeps the app working offline.

```
 On the device                                          Delivery and sync
+-----------------------------------------------+     +------------------------+
| UI: React 19 components                       |     | Static host            |
|   Week view | Phone day view | Lists, settings|     | (AWS Amplify Hosting)  |
+-----------------------------------------------+     +-----------+------------+
        | operations down, live query results up                  |
+-----------------------------------------------+     +-----------v------------+
| Domain: plain TypeScript, no framework        |<----| Service worker         |
|   Operations, undo and redo                   |     | (caches app offline)   |
|   Recurrence and rollover                     |     +------------------------+
|   Fractional ordering keys                    |
|   Clock: HLC and today's date                 |
+-----------------------------------------------+
        | reads and writes only through the repository
+-----------------------------------------------+     +------------------------+
| Storage: repository interface                 |     | Sync relay (v3, later) |
|   IndexedDB via Dexie (v1 store)              |<--->| pairing, then accounts |
|   Native SQLite (later, native shells)        |     | end-to-end encrypted   |
|   Change log (outbox for v3 sync)             |     +------------------------+
+-----------------------------------------------+
```

### Suggested source layout

A starting point that mirrors the layers above. Adjust it in a pull request if the code asks for something else.

```
src/
  domain/    plain TypeScript: records, operations, undo, recurrence, rollover, ordering, clock
  storage/   Repository interface and its Dexie implementation, schema and migrations
  platform/  small adapters for browser APIs (crypto, later haptics, share), passed into the domain
  ui/        React components and hooks; dispatches operations, renders live queries
  i18n/      Paraglide messages
  styles/    plain CSS, theme custom properties, Figtree
```

The `domain/` folder must not import React, Dexie or any browser API other than through an adapter passed in.

## Data model

Four stored record types, all sharing the same sync fields: todos, lists, recurring series and settings. Days are not records; a day is just a date string that todos point to.

```typescript
// Shared by every stored record (sync-ready from v1)
interface SyncFields {
  id: string;          // UUIDv7, generated on the device
  updatedAt: string;   // hybrid logical clock (HLC) of the last change
  fieldClock?: Record<string, string>; // per-field HLC, for per-field last-write-wins
  deletedAt?: string;  // tombstone; rows are never hard-deleted while sync may need them
  deviceId: string;    // device that made the last change
}

interface Todo extends SyncFields {
  text: string;                      // 1-140 chars, plain text
  doneAt?: string;                   // set = struck through
  place: { kind: 'day'; date: string }    // 'YYYY-MM-DD' local calendar date
       | { kind: 'list'; listId: string };
  order: string;                     // fractional index, sorts within its day or list
  seriesId?: string;                 // set when this is a materialized recurring occurrence
  occurrenceDate?: string;           // the date the series scheduled it for
  rolledFrom?: string;               // first date it was planned for, kept on rollover
}

interface List extends SyncFields {
  name: string;
  order: string;                     // position on the shelf
}

interface Series extends SyncFields {
  text: string;
  rule: { freq: 'daily' }
      | { freq: 'weekdays' }
      | { freq: 'weekly'; byWeekday: Weekday[] } // 1 = Monday ... 7 = Sunday
      | { freq: 'monthly'; byMonthDay: number }; // 1-31; 29-31 follow the month-end setting
  startDate: string;
  endDate?: string;                  // set by "this and future" edits and deletes
  skipped: string[];                 // occurrence dates removed with "this one"
}

interface Setting extends SyncFields {   // id = setting key, e.g. 'rolloverPosition'
  value: SettingValue;               // checked against the key's allowed values; only changed settings are stored
}
```

The code is in `src/domain/records.ts`. There, ids, dates, order keys and clocks use branded types (`Id`, `LocalDate`, `OrderKey`, `Hlc`) instead of plain strings, and `doneAt` and `deletedAt` are HLC timestamps. The `Repository` interface is in `src/domain/repository.ts`, with an in-memory implementation and shared contract tests in `src/domain/testing/`; the Dexie implementation in `src/storage/` passes the same tests. Every record is checked at runtime (`src/domain/recordChecks.ts`) before it is stored.

**Indexes (Dexie):** `todos` by `[place.kind+place.date]`, `[place.listId]`, `seriesId` and `updatedAt`; `lists` by `order`; `series` by `startDate`; a local-only `changes` table by HLC for the future sync outbox; a local-only `meta` table for device id, schema version and the last rollover date.

**Why these choices:** UUIDv7 ids sort by creation time and never collide across devices. Fractional ordering keys (strings like `a0`, `a0V`) let a drag write one record instead of renumbering a whole day, which keeps sync conflicts small. Dates are stored as local calendar strings, never as timestamps, so a todo on 13 December stays on 13 December in any time zone.

## Architecture decisions

The decisions and the options weighed are in [adr/](adr/README.md).

## Risks

The largest risk is losing a user's data to browser storage eviction before sync exists; everything else is manageable with tests.

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Browser evicts IndexedDB (mainly Safari, unused or not-installed sites) | Medium | High: all data lost, no server copy | Request persistent storage; prompt to install; show storage status in settings; add a manual backup file before the v2 public launch (none in v1) |
| Midnight, DST and time-zone bugs in rollover and recurrence | Medium | Medium | Pure functions with an injected clock; property tests across zones and DST dates |
| Accessible drag and drop takes longer than planned | Medium | Medium | Build the keyboard and "move to..." paths first; drag is an enhancement on top |
| Schema changes after launch corrupt old data | Low | High | Versioned Dexie migrations, each with a test from a saved fixture |
| Web-view feel in native shells disappoints | Medium | Low until the native phase | Decide at that phase; the domain layer survives a UI rewrite |
| Sync design forces model changes later | Low | High | Sync fields, HLCs and the change log exist from v1 (ADR-007) |

### How the stack maps to the roadmap

| Phase | What is added to the architecture |
| --- | --- |
| v1 offline planner | Everything in this doc except the relay; the change log is written but unused |
| v1.x polish | Settings for rollover and month-end behaviour; performance tuning with seeded data |
| v2 public launch | Domain name, security headers, storage-safety answer, Risca trademark check |
| v3 sync | Pairing relay with end-to-end encryption, then accounts on the same protocol |
| Later | Capacitor and Tauri shells, calendar integration |
