# ADR-007: Sync readiness with per-field last-write-wins

**Status:** Accepted for v1 groundwork; the sync service itself is decided in v3. **Decision:** v1 ships no sync but stamps every change with a hybrid logical clock (HLC) and device id, keeps per-field clocks, uses tombstones, and appends each operation to a local `changes` table. In v3 a small relay merges records field by field, newest clock wins, which is the spec's "last edit wins".

| Option | For | Against |
| --- | --- | --- |
| **Per-field last-write-wins with HLC (chosen)** | Matches the spec; simple to explain; tiny server; editing text on one device and completing on another both survive | Concurrent edits to the same text lose one side, which the spec accepts |
| Whole-record last-write-wins | Simplest | A completion on one device can erase a rename on another |
| CRDT library (Yjs, Automerge) | Merges everything, even text | Heavy for 140-character todos; history growth to manage |
| Dexie Cloud | Ready-made sync, auth and pairing for Dexie | Paid hosted service or self-host licence; ties sync to a vendor; review licence fit with Apache 2.0 |
| Hosted sync engines (Replicache/Zero, PowerSync, ElectricSQL) | Mature | Need a server database and accounts first, which is the wrong order for pairing-first |

**Consequences for v3 (sketch, not built now):** pairing shows a QR code or short code holding a shared secret; devices exchange end-to-end encrypted change batches through a stateless relay that never sees plain text. Accounts later reuse the same protocol with a stored mailbox per user. HLCs, not wall clocks, decide "last", so a phone with a wrong clock cannot win forever.
