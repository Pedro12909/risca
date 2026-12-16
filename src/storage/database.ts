import { Dexie, type EntityTable } from 'dexie';
import type { ChangeLogEntry } from '../domain/operations';
import type { List, Series, Setting, Todo } from '../domain/records';
import type { Meta } from '../domain/repository';

/** The single row of the `meta` table. */
export interface MetaRow extends Meta {
  readonly id: 'meta';
}

/** A change log row; `seq` keeps the order entries were written in. */
export interface ChangeRow extends ChangeLogEntry {
  readonly seq?: number;
}

export const DATABASE_NAME = 'risca';

/**
 * The IndexedDB database (ADR-003). Every schema change is a new
 * `this.version(n)` with a migration and a test (NFR-22); never edit an
 * existing version.
 */
export class RiscaDatabase extends Dexie {
  todos!: EntityTable<Todo, 'id'>;
  lists!: EntityTable<List, 'id'>;
  series!: EntityTable<Series, 'id'>;
  settings!: EntityTable<Setting, 'id'>;
  meta!: EntityTable<MetaRow, 'id'>;
  changes!: EntityTable<ChangeRow, 'seq'>;

  constructor(name = DATABASE_NAME) {
    super(name);

    // Version 1. Indexes:
    // - todos by [place.kind+place.date]: the visible days and rollover
    //   (NFR-11: only the visible days are read, whatever the history size)
    // - todos by place.listId and seriesId: a list's todos, a series' occurrences
    // - changes by an auto-incremented seq: the change log in write order
    this.version(1).stores({
      todos: 'id, [place.kind+place.date], place.listId, seriesId',
      lists: 'id',
      series: 'id',
      settings: 'id',
      meta: 'id',
      changes: '++seq',
    });
  }
}
