# ADR-006: Undo and redo as reversible operations

**Status:** Accepted. **Decision:** every user action becomes an `Operation` (create, update fields, move, delete, complete, rollover) applied by one `apply()` function, which also produces its inverse. Undo and redo are two in-memory stacks of operation groups, cleared on reload.

| Option | For | Against |
| --- | --- | --- |
| **Command stack of operations (chosen)** | Small memory; the same operations later feed the sync change log; easy to test | Every action must define its inverse |
| Snapshot history | Trivial to implement | Memory grows with years of data; snapshots fight with sync |
| Persisted undo across sessions | Matches "at least within the session" plus more | Extra storage and edge cases; not needed for v1 |

**Consequences:** the UI never writes to Dexie directly; it dispatches operations. An undo is itself a new change with a fresh clock, so it syncs like any edit.
