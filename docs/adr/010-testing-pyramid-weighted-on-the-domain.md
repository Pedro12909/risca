# ADR-010: Testing pyramid weighted on the domain

**Status:** Accepted. **Decision:** most tests target the framework-free domain layer; a smaller set of browser tests covers real flows in the three browser engines.

| Layer | Tool | What it covers |
| --- | --- | --- |
| Domain unit and property tests | Vitest + fast-check | Recurrence, rollover, midnight and DST edges, ordering keys, operations and their inverses, merge rules |
| Storage | Vitest + fake-indexeddb | Repository queries, schema migrations between versions |
| Components | Vitest browser mode + Testing Library | Todo input limits, list shelf, "move to" menu |
| End to end | Playwright on Chromium, Firefox and WebKit | Add, drag, complete, undo, offline reload, install, rollover with a mocked clock |
| Accessibility | axe-core in Playwright, plus manual screen-reader passes | WCAG 2.2 AA checks, focus order, drag alternatives |
| Performance | Playwright with a seeded 10-year database | First view under 1 s, smooth scrolling |

Rejected: Jest (slower and duplicates Vite's config) and Cypress (no WebKit, which is the Safari risk). **Consequences:** CI on GitHub Actions runs all layers on every pull request; WebKit in Playwright approximates Safari but a real-iPhone check stays a manual release step.
