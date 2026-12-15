# ADR-003: IndexedDB through Dexie, behind a repository interface

**Status:** Accepted. **Decision:** store everything in IndexedDB using Dexie 4, accessed only through a `Repository` interface in the domain layer. Call `navigator.storage.persist()` after install or first use.

| Option | For | Against |
| --- | --- | --- |
| **Dexie 4 on IndexedDB (chosen)** | Works in every target browser; indexes for date-range queries; live queries that re-render the UI on change; schema versioning; optional paid Dexie Cloud sync later | IndexedDB can be evicted by the browser (see Risks); Dexie is one more dependency |
| Raw IndexedDB | No dependency | Verbose, easy to get transactions wrong |
| SQLite (WASM) on OPFS | Real SQL, same engine as native apps later | Larger download, worker plumbing, younger on Safari |
| RxDB or PouchDB | Built-in replication | Heavier, and their sync models don't match pairing plus last edit wins as simply |
| localStorage | Trivial | 5 MB cap, synchronous, no indexes |

**Consequences:** the repository interface lets the Capacitor and Tauri builds swap in native SQLite later without touching the UI. WebKit grants persistent storage by heuristics such as the site being installed to the Home Screen, and installed apps get the same quotas as Safari ([WebKit storage policy](https://webkit.org/?p=14403)), so the app should nudge users to install it.
