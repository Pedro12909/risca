// What the UI shows: columns of items, for days and for lists. Read through
// the repository, so the UI can run these inside a live query and re-render
// whenever the data changes.

import type { Id } from './ids';
import { compareLocalDates, type LocalDate } from './localDate';
import { compareByOrder } from './ordering';
import type { List, SettingValues, Todo, TodoPlace } from './records';
import { virtualOccurrences, type VirtualOccurrence } from './recurrence';
import type { Repository } from './repository';
import { resolveSettings } from './settings';

/** Points at a todo: a stored one by id, or a computed occurrence by series and date. */
export type TodoRef =
  | { readonly kind: 'stored'; readonly id: Id }
  | { readonly kind: 'virtual'; readonly seriesId: Id; readonly date: LocalDate };

/** One todo as the UI shows it. */
export interface Item {
  /** Stable across renders, for React keys and drag ids. */
  readonly key: string;
  readonly ref: TodoRef;
  readonly text: string;
  readonly done: boolean;
  readonly place: TodoPlace;
  /** Set when the todo is an occurrence of a recurring series. */
  readonly seriesId?: Id;
  /** The date the series scheduled it for, for recurring todos. */
  readonly occurrenceDate?: LocalDate;
}

export interface DayColumn {
  readonly date: LocalDate;
  readonly items: readonly Item[];
}

export interface ListColumn {
  readonly list: List;
  readonly items: readonly Item[];
}

export function refKey(ref: TodoRef): string {
  return ref.kind === 'stored' ? ref.id : `${ref.seriesId}@${ref.date}`;
}

export function storedItem(todo: Todo): Item {
  const ref: TodoRef = { kind: 'stored', id: todo.id };
  return {
    key: refKey(ref),
    ref,
    text: todo.text,
    done: todo.doneAt !== undefined,
    place: todo.place,
    seriesId: todo.seriesId,
    occurrenceDate: todo.occurrenceDate,
  };
}

export function virtualItem(occurrence: VirtualOccurrence): Item {
  const ref: TodoRef = { kind: 'virtual', seriesId: occurrence.seriesId, date: occurrence.date };
  return {
    key: refKey(ref),
    ref,
    text: occurrence.text,
    done: false,
    place: { kind: 'day', date: occurrence.date },
    seriesId: occurrence.seriesId,
    occurrenceDate: occurrence.date,
  };
}

/**
 * The order items appear in a column: computed occurrences first, then
 * stored todos by order key. With "sink to bottom" (FR-72), done todos come
 * after undone ones; their order keys do not change.
 */
export function arrangeColumn(
  stored: readonly Todo[],
  virtual: readonly VirtualOccurrence[],
  completedPosition: SettingValues['completedPosition'],
): Item[] {
  const items = [
    ...virtual.toSorted((a, b) => (a.seriesId < b.seriesId ? -1 : 1)).map(virtualItem),
    ...stored.toSorted(compareByOrder).map(storedItem),
  ];
  if (completedPosition === 'stay') return items;
  return [...items.filter((item) => !item.done), ...items.filter((item) => item.done)];
}

/** The day columns for `days` (consecutive and in order), as of `today`. */
export async function loadDays(
  repository: Repository,
  days: readonly LocalDate[],
  today: LocalDate,
): Promise<DayColumn[]> {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return [];

  const [todos, series, settings] = await Promise.all([
    repository.todosOnDays(first, last),
    repository.series(),
    repository.settings().then(resolveSettings),
  ]);
  // Occurrences of these series that are stored anywhere, so they are not
  // shown again as computed ones. Only needed if a visible day can have them.
  const needsVirtual = compareLocalDates(last, today) >= 0 && series.length > 0;
  const seriesTodos = needsVirtual
    ? (await Promise.all(series.map((one) => repository.todosInSeries(one.id)))).flat()
    : [];
  const virtual = needsVirtual
    ? virtualOccurrences(series, seriesTodos, days, today, settings.monthEnd)
    : [];

  return days.map((date) => ({
    date,
    items: arrangeColumn(
      todos.filter((todo) => todo.place.kind === 'day' && todo.place.date === date),
      virtual.filter((occurrence) => occurrence.date === date),
      settings.completedPosition,
    ),
  }));
}

/** Every list on the shelf, in shelf order, with its items. */
export async function loadLists(repository: Repository): Promise<ListColumn[]> {
  const [lists, settings] = await Promise.all([
    repository.lists(),
    repository.settings().then(resolveSettings),
  ]);
  const sorted = lists.toSorted(compareByOrder);
  const todos = await Promise.all(sorted.map((list) => repository.todosInList(list.id)));
  return sorted.map((list, index) => ({
    list,
    items: arrangeColumn(todos[index] ?? [], [], settings.completedPosition),
  }));
}

/** The items in one column, as shown. */
export async function loadColumn(
  repository: Repository,
  place: TodoPlace,
  today: LocalDate,
): Promise<Item[]> {
  if (place.kind === 'day') {
    const [column] = await loadDays(repository, [place.date], today);
    return [...(column?.items ?? [])];
  }
  const settings = resolveSettings(await repository.settings());
  return arrangeColumn(await repository.todosInList(place.listId), [], settings.completedPosition);
}

/** Current settings, with defaults for anything the user has not changed. */
export async function loadSettings(repository: Repository): Promise<SettingValues> {
  return resolveSettings(await repository.settings());
}
