# ADR-005: Recurrence expanded on read, rollover written once a day

**Status:** Accepted. **Decision:** a recurring todo is a `Series` rule. The week view computes its occurrences on the fly and shows them as virtual todos. An occurrence becomes a stored `Todo` only when the user touches it (completes, edits, moves). Rollover is a real write: once per local day, undone todos dated before today get today's date and the configured position.

| Option | For | Against |
| --- | --- | --- |
| **Expand on read, materialize on touch (chosen)** | No unbounded pre-generation; editing "this and future" is a change to one rule; years of history stay small | Two code paths (virtual and stored) to keep consistent |
| Pre-generate occurrences N weeks ahead | Simple reads | Background job; mass rewrites on rule edits; sync noise |
| Display-only rollover (compute where a todo appears) | No writes | Every query must know the rule; harder to reason about and to sync |
| **Rollover as a daily write (chosen)** | The stored date is the truth; sync sees an ordinary change; idempotent, so two devices rolling over agree | Needs a trigger at open and on resume |

**Consequences:** in v1 there is no midnight timer: rollover runs at app start and whenever the app comes back into view, on `visibilitychange`, so a window left open overnight catches up when it is next focused or refreshed. It is guarded by `meta.lastRolloverDate`. An undone recurring occurrence rolls over until its next occurrence, then is replaced, so a series never shows duplicates. All of this lives in pure functions with a clock argument, which makes it the most heavily tested part of the app (ADR-010).
