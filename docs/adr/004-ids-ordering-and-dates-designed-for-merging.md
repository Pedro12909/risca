# ADR-004: Ids, ordering and dates designed for merging

**Status:** Accepted. **Decision:** UUIDv7 ids, fractional-index ordering keys, local calendar dates as `YYYY-MM-DD` strings, and soft deletes (tombstones). Details are in the [Data model section](../architecture.md#data-model) of the architecture doc.

| Choice | Chosen | Rejected and why |
| --- | --- | --- |
| Ids | UUIDv7 made on the device | Auto-increment ids collide between paired devices |
| Order | Fractional index strings | Integer positions force rewriting every item after a drop, which multiplies sync conflicts |
| Dates | Calendar strings | Timestamps shift a todo to another day when the time zone changes |
| Deletes | Tombstones, purged later | Hard deletes cannot be told apart from "never synced" |

**Consequences:** two devices moving different todos never conflict; two devices dropping into the same gap get equal keys, broken by id. Tombstones need a purge rule once sync exists (for example, 90 days after every paired device has seen them) **[A]**.
