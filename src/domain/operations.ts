// Every change to stored data is an Operation, applied by `apply` (ADR-006).
// `apply` also returns the operations that undo it, stamps each change with
// a hybrid logical clock, and appends it to the change log (ADR-007).

import type { Clock } from './clock';
import { nextHlc, type Hlc } from './hlc';
import { parseId, type Id } from './ids';
import { checkList, checkSeries, checkSetting, checkTodo, type Fields } from './recordChecks';
import type { List, Series, Setting, SettingKey, SyncFields, Todo } from './records';
import type { Changes, Repository } from './repository';
import { parseSettingKey } from './settings';

/** The stored record type of each table. */
interface TableRecords {
  readonly todos: Todo;
  readonly lists: List;
  readonly series: Series;
  readonly settings: Setting;
}

export type Table = keyof TableRecords;

/** What an operation can set on a record: everything except the sync fields `apply` writes. */
type Data<R> = Omit<R, 'id' | keyof SyncFields> & { readonly deletedAt?: Hlc };

/**
 * One change to one record, as plain data so it can be stored in the change
 * log and sent to other devices later.
 *
 * - `create` adds a record with all of `fields`; it fails if the id exists.
 * - `update` sets some fields of an existing record. A field set to
 *   `undefined` is cleared. Deleting is setting `deletedAt`; restoring is
 *   clearing it (FR-82).
 *
 * Build operations with the typed functions below, not by hand.
 */
export interface Operation {
  readonly kind: 'create' | 'update';
  readonly table: Table;
  readonly id: string;
  readonly fields: Fields;
}

export function createTodo(todo: Data<Todo> & { readonly id: Id }): Operation {
  const { id, ...fields } = todo;
  return { kind: 'create', table: 'todos', id, fields };
}

export function updateTodo(id: Id, fields: Partial<Data<Todo>>): Operation {
  return { kind: 'update', table: 'todos', id, fields };
}

export function createList(list: Data<List> & { readonly id: Id }): Operation {
  const { id, ...fields } = list;
  return { kind: 'create', table: 'lists', id, fields };
}

export function updateList(id: Id, fields: Partial<Data<List>>): Operation {
  return { kind: 'update', table: 'lists', id, fields };
}

export function createSeries(series: Data<Series> & { readonly id: Id }): Operation {
  const { id, ...fields } = series;
  return { kind: 'create', table: 'series', id, fields };
}

export function updateSeries(id: Id, fields: Partial<Data<Series>>): Operation {
  return { kind: 'update', table: 'series', id, fields };
}

export function createSetting(id: SettingKey, value: Setting['value']): Operation {
  return { kind: 'create', table: 'settings', id, fields: { value } };
}

export function updateSetting(id: SettingKey, fields: Partial<Data<Setting>>): Operation {
  return { kind: 'update', table: 'settings', id, fields };
}

/** One applied operation, as kept in the change log for sync in v3. */
export interface ChangeLogEntry {
  readonly hlc: Hlc;
  readonly deviceId: Id;
  readonly operation: Operation;
}

export interface ApplyContext {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly deviceId: Id;
}

/**
 * Applies `operations` in order and saves the result in one commit: all of
 * them or none. Every changed record gets the same new HLC timestamp.
 *
 * Returns the operations that undo this, in the order to apply them.
 * Applying those returns operations that redo it.
 *
 * Throws, and saves nothing, if an operation targets a missing record,
 * creates one that exists, or would store an invalid record.
 */
export async function apply(
  context: ApplyContext,
  operations: readonly Operation[],
): Promise<Operation[]> {
  const { repository, clock, deviceId } = context;
  const meta = await repository.meta();
  const hlc = nextHlc(meta.lastHlc ?? null, clock, deviceId);

  // Records changed so far, so several operations on one record build on
  // each other. Keyed by table and id.
  const staged = new Map<string, { table: Table; fields: Fields }>();
  const inverses: Operation[] = [];

  for (const operation of operations) {
    const key = `${operation.table}:${operation.id}`;
    const current = staged.get(key)?.fields ?? (await load(repository, operation));
    const changedFields = Object.keys(operation.fields);
    let next: Fields;

    if (operation.kind === 'create') {
      if (current !== undefined) {
        throw new Error(`Cannot create ${key}: it already exists`);
      }
      next = { ...operation.fields, id: operation.id, fieldClock: clockFor(changedFields, hlc) };
      inverses.push({ ...operation, kind: 'update', fields: { deletedAt: hlc } });
    } else {
      if (current === undefined) {
        throw new Error(`Cannot update ${key}: it does not exist`);
      }
      const previousClock = typeof current.fieldClock === 'object' ? current.fieldClock : {};
      const fieldClock = { ...previousClock, ...clockFor(changedFields, hlc) };
      next = { ...current, ...operation.fields, id: operation.id, fieldClock };
      const previous = Object.fromEntries(changedFields.map((field) => [field, current[field]]));
      inverses.push({ ...operation, fields: previous });
    }

    staged.set(key, { table: operation.table, fields: { ...next, updatedAt: hlc, deviceId } });
  }

  await repository.commit({
    ...checkAll(staged.values()),
    meta: { lastHlc: hlc },
    changeLog: operations.map((operation) => ({ hlc, deviceId, operation })),
  });

  return inverses.toReversed();
}

/** The stored record an operation targets, as plain fields, or undefined. */
async function load(repository: Repository, operation: Operation): Promise<Fields | undefined> {
  const record = await getRecord(repository, operation.table, operation.id);
  return record === undefined ? undefined : { ...record };
}

function getRecord(repository: Repository, table: Table, id: string) {
  switch (table) {
    case 'todos':
      return repository.getTodo(parseId(id));
    case 'lists':
      return repository.getList(parseId(id));
    case 'series':
      return repository.getSeries(parseId(id));
    case 'settings':
      return repository.getSetting(parseSettingKey(id));
  }
}

/** Checks every staged record and sorts them into the commit's tables. */
function checkAll(staged: Iterable<{ table: Table; fields: Fields }>): Changes {
  const todos: Todo[] = [];
  const lists: List[] = [];
  const series: Series[] = [];
  const settings: Setting[] = [];
  for (const { table, fields } of staged) {
    switch (table) {
      case 'todos':
        todos.push(checkTodo(fields));
        break;
      case 'lists':
        lists.push(checkList(fields));
        break;
      case 'series':
        series.push(checkSeries(fields));
        break;
      case 'settings':
        settings.push(checkSetting(fields));
        break;
    }
  }
  return { todos, lists, series, settings };
}

function clockFor(fields: readonly string[], hlc: Hlc): Record<string, Hlc> {
  return Object.fromEntries(fields.map((field) => [field, hlc]));
}
