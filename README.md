# Risca

A minimal, text-only weekly planner. A rolling week of days with todos, plus lists such as Someday and Groceries. It works offline, needs no account and stores everything on your device.

Product and design decisions live in [docs/](docs/): the [specification](docs/spec.md), the [architecture](docs/architecture.md) with its [decision records](docs/adr/README.md), and the [design direction](docs/design.md).

## Develop

Requires Node 24 or later.

```sh
npm install
npm run dev          # the app at http://localhost:5173
npm test             # domain and storage tests (Vitest)
npm run test:e2e     # browser tests (Playwright); first run: npx playwright install
npm run lint         # oxlint
npm run typecheck
npm run build        # production build in dist/, with the offline service worker
```

## Licence

Apache 2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE). The licence grants no rights to the Risca name or logo.
