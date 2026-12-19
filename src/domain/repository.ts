import type { Hlc } from './hlc';
import type { Id } from './ids';
import type { LocalDate } from './localDate';
import type { ChangeLogEntry } from './operations';
import type { List, Series, Setting, SettingKey, Todo } from './records';

/**
 * Device-local bookkeeping. It is never synced and has no sync fields.
 */
export interface Meta {
  /** This device's id, made on first launch. */
  readonly deviceId?: Id;
  /** The last HLC timestamp this device made, so the next one is later (ADR-007). */
  readonly lastHlc?: Hlc;
  /** The local day rollover last ran, so it runs once a day (ADR-005). */
  readonly lastRolloverDate?: LocalDate;
}

/** Records to write together. Each record replaces any stored record with the same id. */
export interface Changes {
  readonly todos?: readonly Todo[];
  readonly lists?: readonly List[];
  readonly series?: readonly Series[];
  readonly settings?: readonly Setting[];
  /** Fields to set; fields not given keep their stored value. */
  readonly meta?: Meta;
  /** Entries to append to the change log, the outbox for sync in v3 (ADR-007). */
  readonly changeLog?: readonly ChangeLogEntry[];
}

/**
 * The only way the app reads and writes stored data (ADR-003). The Dexie
 * implementation lives in src/storage; tests use the in-memory one.
 *
 * Rules every implementation follows:
 * - Queries that return several records leave out deleted ones (tombstones)
 *   and return them in no particular order; the domain sorts them.
 * - `get…` by id returns the record even if it is deleted, so an undo can
 *   restore it. It returns undefined only if there is no such record.
 * - Returned records are copies: changing them never changes what is stored.
 * - `commit` writes everything or nothing.
 * - Nothing is ever hard-deleted; deleting is writing a record with `deletedAt`.
 */
export interface Repository {
  /** Day todos dated from `from` to `to`, both included. Used for the visible days. */
  todosOnDays(from: LocalDate, to: LocalDate): Promise<Todo[]>;
  /** Todos in one list. */
  todosInList(listId: Id): Promise<Todo[]>;
  /** Undone day todos dated before `date`: the ones rollover moves (FR-16, FR-17). */
  undoneTodosBefore(date: LocalDate): Promise<Todo[]>;
  /** Stored occurrences of one recurring series. */
  todosInSeries(seriesId: Id): Promise<Todo[]>;
  /** Every list on the shelf. */
  lists(): Promise<List[]>;
  /** Every recurring series. */
  series(): Promise<Series[]>;
  /** Every setting the user has changed. */
  settings(): Promise<Setting[]>;

  getTodo(id: Id): Promise<Todo | undefined>;
  getList(id: Id): Promise<List | undefined>;
  getSeries(id: Id): Promise<Series | undefined>;
  getSetting(key: SettingKey): Promise<Setting | undefined>;

  meta(): Promise<Meta>;

  /** The whole change log, oldest first. Nothing reads it in v1 except tests; sync will. */
  changeLog(): Promise<ChangeLogEntry[]>;

  /** Writes all the changes at once, or none if anything fails. */
  commit(changes: Changes): Promise<void>;
}
