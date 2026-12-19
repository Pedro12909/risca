import type { Id } from '../ids';
import type { LocalDate } from '../localDate';
import type { List, Series, Setting, SettingKey, Todo } from '../records';
import type { ChangeLogEntry } from '../operations';
import type { Changes, Meta, Repository } from '../repository';

/**
 * A `Repository` that keeps everything in memory, for testing domain code
 * without IndexedDB. It must behave exactly like the Dexie one; both are
 * checked by the same tests in repositoryContract.ts.
 */
export class MemoryRepository implements Repository {
  private readonly todoStore = new Map<Id, Todo>();
  private readonly listStore = new Map<Id, List>();
  private readonly seriesStore = new Map<Id, Series>();
  private readonly settingStore = new Map<SettingKey, Setting>();
  private metaStore: Meta = {};
  private readonly changeLogStore: ChangeLogEntry[] = [];

  todosOnDays(from: LocalDate, to: LocalDate): Promise<Todo[]> {
    return this.liveTodos(
      (todo) => todo.place.kind === 'day' && todo.place.date >= from && todo.place.date <= to,
    );
  }

  todosInList(listId: Id): Promise<Todo[]> {
    return this.liveTodos((todo) => todo.place.kind === 'list' && todo.place.listId === listId);
  }

  undoneTodosBefore(date: LocalDate): Promise<Todo[]> {
    return this.liveTodos(
      (todo) => todo.place.kind === 'day' && todo.place.date < date && todo.doneAt === undefined,
    );
  }

  todosInSeries(seriesId: Id): Promise<Todo[]> {
    return this.liveTodos((todo) => todo.seriesId === seriesId);
  }

  lists(): Promise<List[]> {
    return Promise.resolve(copyLive(this.listStore));
  }

  series(): Promise<Series[]> {
    return Promise.resolve(copyLive(this.seriesStore));
  }

  settings(): Promise<Setting[]> {
    return Promise.resolve(copyLive(this.settingStore));
  }

  getTodo(id: Id): Promise<Todo | undefined> {
    return Promise.resolve(copy(this.todoStore.get(id)));
  }

  getList(id: Id): Promise<List | undefined> {
    return Promise.resolve(copy(this.listStore.get(id)));
  }

  getSeries(id: Id): Promise<Series | undefined> {
    return Promise.resolve(copy(this.seriesStore.get(id)));
  }

  getSetting(key: SettingKey): Promise<Setting | undefined> {
    return Promise.resolve(copy(this.settingStore.get(key)));
  }

  changeLog(): Promise<ChangeLogEntry[]> {
    return Promise.resolve(structuredClone(this.changeLogStore));
  }

  meta(): Promise<Meta> {
    return Promise.resolve(structuredClone(this.metaStore));
  }

  commit(changes: Changes): Promise<void> {
    // Copy first, so the caller keeping and changing its objects cannot
    // change what is stored. Nothing here can fail halfway, so the write
    // is all-or-nothing.
    const copied = structuredClone(changes);
    for (const todo of copied.todos ?? []) this.todoStore.set(todo.id, todo);
    for (const list of copied.lists ?? []) this.listStore.set(list.id, list);
    for (const series of copied.series ?? []) this.seriesStore.set(series.id, series);
    for (const setting of copied.settings ?? []) this.settingStore.set(setting.id, setting);
    if (copied.meta !== undefined) this.metaStore = { ...this.metaStore, ...copied.meta };
    this.changeLogStore.push(...(copied.changeLog ?? []));
    return Promise.resolve();
  }

  private liveTodos(matches: (todo: Todo) => boolean): Promise<Todo[]> {
    return Promise.resolve(copyLive(this.todoStore).filter(matches));
  }
}

/** Copies of the records that are not deleted. */
function copyLive<T extends { readonly deletedAt?: unknown }>(store: Map<unknown, T>): T[] {
  return [...store.values()]
    .filter((record) => record.deletedAt === undefined)
    .map((record) => structuredClone(record));
}

function copy<T>(record: T | undefined): T | undefined {
  return record === undefined ? undefined : structuredClone(record);
}
