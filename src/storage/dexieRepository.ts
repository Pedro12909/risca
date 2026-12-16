import { Dexie } from 'dexie';
import type { Id } from '../domain/ids';
import type { LocalDate } from '../domain/localDate';
import type { ChangeLogEntry } from '../domain/operations';
import type { List, Series, Setting, SettingKey, Todo } from '../domain/records';
import type { Changes, Meta, Repository } from '../domain/repository';
import type { RiscaDatabase } from './database';

const isLive = (record: { readonly deletedAt?: unknown }) => record.deletedAt === undefined;

/**
 * The real `Repository`, on IndexedDB through Dexie (ADR-003). It passes the
 * same contract tests as the in-memory one (repositoryContract.ts).
 *
 * IndexedDB returns structured copies, so returned records never share
 * objects with what is stored.
 */
export class DexieRepository implements Repository {
  constructor(private readonly db: RiscaDatabase) {}

  todosOnDays(from: LocalDate, to: LocalDate): Promise<Todo[]> {
    return this.db.todos
      .where('[place.kind+place.date]')
      .between(['day', from], ['day', to], true, true)
      .filter(isLive)
      .toArray();
  }

  todosInList(listId: Id): Promise<Todo[]> {
    return this.db.todos.where('place.listId').equals(listId).filter(isLive).toArray();
  }

  undoneTodosBefore(date: LocalDate): Promise<Todo[]> {
    // Reads every past day todo and keeps the undone ones. IndexedDB cannot
    // index a missing field, so this is a scan; the planner runs rollover
    // after the first render so it never delays opening the app.
    return this.db.todos
      .where('[place.kind+place.date]')
      .between(['day', Dexie.minKey], ['day', date], true, false)
      .filter((todo) => isLive(todo) && todo.doneAt === undefined)
      .toArray();
  }

  todosInSeries(seriesId: Id): Promise<Todo[]> {
    return this.db.todos.where('seriesId').equals(seriesId).filter(isLive).toArray();
  }

  lists(): Promise<List[]> {
    return this.db.lists.filter(isLive).toArray();
  }

  series(): Promise<Series[]> {
    return this.db.series.filter(isLive).toArray();
  }

  settings(): Promise<Setting[]> {
    return this.db.settings.filter(isLive).toArray();
  }

  getTodo(id: Id): Promise<Todo | undefined> {
    return this.db.todos.get(id);
  }

  getList(id: Id): Promise<List | undefined> {
    return this.db.lists.get(id);
  }

  getSeries(id: Id): Promise<Series | undefined> {
    return this.db.series.get(id);
  }

  getSetting(key: SettingKey): Promise<Setting | undefined> {
    return this.db.settings.get(key);
  }

  async meta(): Promise<Meta> {
    const row = await this.db.meta.get('meta');
    if (row === undefined) return {};
    return {
      deviceId: row.deviceId,
      lastHlc: row.lastHlc,
      lastRolloverDate: row.lastRolloverDate,
    };
  }

  async changeLog(): Promise<ChangeLogEntry[]> {
    const rows = await this.db.changes.orderBy('seq').toArray();
    return rows.map((row) => ({ hlc: row.hlc, deviceId: row.deviceId, operation: row.operation }));
  }

  commit(changes: Changes): Promise<void> {
    const { db } = this;
    // One read-write transaction: IndexedDB rolls all of it back if any
    // write fails, so a commit is all or nothing.
    return db.transaction(
      'rw',
      [db.todos, db.lists, db.series, db.settings, db.meta, db.changes],
      async () => {
        if (changes.todos?.length) await db.todos.bulkPut([...changes.todos]);
        if (changes.lists?.length) await db.lists.bulkPut([...changes.lists]);
        if (changes.series?.length) await db.series.bulkPut([...changes.series]);
        if (changes.settings?.length) await db.settings.bulkPut([...changes.settings]);
        if (changes.meta !== undefined) {
          const current = await db.meta.get('meta');
          await db.meta.put({ ...current, ...changes.meta, id: 'meta' });
        }
        if (changes.changeLog?.length) await db.changes.bulkAdd([...changes.changeLog]);
      },
    );
  }
}
