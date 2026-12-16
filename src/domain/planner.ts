// The planner is the one object the UI talks to for changes. It turns user
// actions into operations, applies them one at a time through the undo
// history, and runs the daily rollover. Reads go through columns.ts.

import { today as todayOf, type Clock } from './clock';
import { loadColumn, refKey, type TodoRef } from './columns';
import { History } from './history';
import { nextHlc, type Hlc } from './hlc';
import { newId, type Id, type RandomBytes } from './ids';
import { addDays, compareLocalDates, type LocalDate } from './localDate';
import {
  apply,
  createList,
  createSeries,
  createSetting,
  createTodo,
  updateList,
  updateSeries,
  updateSetting,
  updateTodo,
  type Operation,
} from './operations';
import { compareByOrder, orderKeyBetween, type OrderKey } from './ordering';
import type { Series, SeriesRule, SettingKey, SettingValues, Todo, TodoPlace } from './records';
import type { Repository } from './repository';
import { planRollover } from './rollover';
import { resolveSettings } from './settings';
import { isValidText, normalizeText } from './text';

/** Which occurrences of a recurring todo a change applies to (FR-35). */
export type RecurringScope = 'one' | 'future' | 'all';

export type ActionKind =
  | 'addTodo'
  | 'editTodo'
  | 'completeTodo'
  | 'uncompleteTodo'
  | 'deleteTodo'
  | 'moveTodo'
  | 'repeatTodo'
  | 'addList'
  | 'renameList'
  | 'deleteList'
  | 'moveList';

/** What an undoable step did, for announcing undo and redo (NFR-32). */
export interface ActionDescription {
  readonly action: ActionKind;
  /** The todo text or list name it was about. */
  readonly text: string;
}

export interface PlannerOptions {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly randomBytes: RandomBytes;
  /** Names of the lists made on first launch, already translated (FR-22). */
  readonly defaultListNames: readonly string[];
}

/** A todo resolved from a ref: the stored record if there is one, and its series. */
interface Resolved {
  readonly todo?: Todo;
  readonly series?: Series;
  /** The occurrence date, for recurring todos. */
  readonly date?: LocalDate;
  readonly text: string;
}

export class Planner {
  private readonly history: History<ActionDescription>;
  /** Commands run one after another, never overlapping. */
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly repository: Repository,
    private readonly clock: Clock,
    private readonly randomBytes: RandomBytes,
    private readonly deviceId: Id,
  ) {
    this.history = new History((operations) => this.applyNow(operations));
  }

  /**
   * Opens the planner. On first launch it makes this device's id and the
   * default lists.
   */
  static async open(options: PlannerOptions): Promise<Planner> {
    const { repository, clock, randomBytes } = options;
    const meta = await repository.meta();
    if (meta.deviceId !== undefined) {
      return new Planner(repository, clock, randomBytes, meta.deviceId);
    }
    const deviceId = newId(clock, randomBytes);
    await repository.commit({ meta: { deviceId } });
    const planner = new Planner(repository, clock, randomBytes, deviceId);
    await planner.createDefaultLists(options.defaultListNames);
    return planner;
  }

  /** Today's date where the user is now. */
  today(): LocalDate {
    return todayOf(this.clock);
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  undo(): Promise<ActionDescription | undefined> {
    return this.run(() => this.history.undo());
  }

  redo(): Promise<ActionDescription | undefined> {
    return this.run(() => this.history.redo());
  }

  /**
   * Moves undone past todos to today, once per local day (FR-16). Call it on
   * start and whenever the app becomes visible again. It is not undoable.
   */
  rolloverIfNeeded(): Promise<void> {
    return this.run(async () => {
      const today = this.today();
      const meta = await this.repository.meta();
      if (meta.lastRolloverDate === today) return;

      const [undonePast, todayTodos, series, settings] = await Promise.all([
        this.repository.undoneTodosBefore(today),
        this.repository.todosOnDays(today, today),
        this.repository.series(),
        this.settings(),
      ]);
      const seriesTodos = (
        await Promise.all(series.map((one) => this.repository.todosInSeries(one.id)))
      ).flat();
      const operations = planRollover({
        today,
        undonePast,
        todayTodos,
        series,
        seriesTodos,
        settings,
        newId: () => this.newId(),
        deletedAt: await this.stamp(),
      });
      if (operations.length > 0) await this.applyNow(operations);
      await this.repository.commit({ meta: { lastRolloverDate: today } });
    });
  }

  // Todos ------------------------------------------------------------------

  /**
   * Adds a todo at the bottom of a day or list (FR-12). Returns its id.
   * The UI may pass an id from `newId()` to know it before the save ends.
   */
  addTodo(place: TodoPlace, text: string, id: Id = this.newId()): Promise<Id> {
    return this.run(async () => {
      const clean = checkedText(text);
      const order = await this.bottomKey(place);
      await this.perform([createTodo({ id, text: clean, place, order })], 'addTodo', clean);
      return id;
    });
  }

  /** Changes a todo's text (FR-13). For a recurring todo, `scope` says which occurrences. */
  editText(ref: TodoRef, text: string, scope: RecurringScope = 'one'): Promise<void> {
    return this.run(async () => {
      const clean = checkedText(text);
      const target = await this.resolve(ref);
      const { series, date } = target;
      let operations: Operation[];
      if (series === undefined || date === undefined || scope === 'one') {
        operations = await this.changeOne(ref, target, { text: clean });
      } else if (scope === 'all' || !isAfterStart(series, date)) {
        operations = [
          updateSeries(series.id, { text: clean }),
          ...(await this.occurrences(series.id)).map((todo) =>
            updateTodo(todo.id, { text: clean }),
          ),
        ];
      } else {
        operations = await this.splitSeries(series, date, { text: clean });
      }
      await this.perform(operations, 'editTodo', clean);
    });
  }

  /** Completes or un-completes a todo (FR-14). */
  setDone(ref: TodoRef, done: boolean): Promise<void> {
    return this.run(async () => {
      const target = await this.resolve(ref);
      const doneAt = done ? await this.stamp() : undefined;
      const operations = await this.changeOne(ref, target, { doneAt });
      await this.perform(operations, done ? 'completeTodo' : 'uncompleteTodo', target.text);
    });
  }

  /** Deletes a todo (FR-15). For a recurring todo, `scope` says which occurrences (FR-35). */
  deleteTodo(ref: TodoRef, scope: RecurringScope = 'one'): Promise<void> {
    return this.run(async () => {
      const target = await this.resolve(ref);
      const deletedAt = await this.stamp();
      const { todo, series, date } = target;
      const operations: Operation[] = [];

      if (series === undefined || date === undefined) {
        if (todo !== undefined) operations.push(updateTodo(todo.id, { deletedAt }));
      } else if (scope === 'one') {
        operations.push(updateSeries(series.id, { skipped: [...series.skipped, date] }));
        if (todo !== undefined) operations.push(updateTodo(todo.id, { deletedAt }));
      } else {
        const everything = scope === 'all' || !isAfterStart(series, date);
        operations.push(
          updateSeries(series.id, everything ? { deletedAt } : { endDate: addDays(date, -1) }),
        );
        for (const occurrence of await this.occurrences(series.id)) {
          if (everything || isOnOrAfter(occurrence.occurrenceDate, date)) {
            operations.push(updateTodo(occurrence.id, { deletedAt }));
          }
        }
      }
      await this.perform(operations, 'deleteTodo', target.text);
    });
  }

  /**
   * Moves a todo to `place`, at `index` among the items shown there without
   * it (FR-40, FR-42). A recurring todo can only move to a day (FR-36), and
   * only that occurrence moves (FR-44).
   */
  moveTodo(ref: TodoRef, place: TodoPlace, index: number): Promise<void> {
    return this.run(async () => {
      const target = await this.resolve(ref);
      assertCanBeIn(target, place);
      const movingKey = refKey(ref);
      const shown = (await loadColumn(this.repository, place, this.today())).filter(
        (item) => item.key !== movingKey,
      );
      const above = index > 0 ? shown[index - 1] : undefined;
      const aboveTodo =
        above?.ref.kind === 'stored' ? await this.repository.getTodo(above.ref.id) : undefined;
      const order = await this.keyAfter(place, aboveTodo?.order ?? null, target.todo?.id);
      const operations = await this.changeOne(ref, target, { place, order });
      await this.perform(operations, 'moveTodo', target.text);
    });
  }

  /** Moves a todo to the bottom of `place`: the "Move to" menu (FR-42). */
  moveTodoTo(ref: TodoRef, place: TodoPlace): Promise<void> {
    return this.run(async () => {
      const target = await this.resolve(ref);
      assertCanBeIn(target, place);
      const order = await this.bottomKey(place, target.todo?.id);
      const operations = await this.changeOne(ref, target, { place, order });
      await this.perform(operations, 'moveTodo', target.text);
    });
  }

  /**
   * Makes a day todo repeat with `rule`, changes how a recurring todo
   * repeats, or with null stops it repeating from this occurrence on
   * (FR-30, FR-35). Recurring todos live on days only (FR-36).
   */
  setRepeat(
    ref: TodoRef,
    rule: SeriesRule | null,
    scope: 'future' | 'all' = 'future',
  ): Promise<void> {
    return this.run(async () => {
      const target = await this.resolve(ref);
      const { todo, series, date } = target;
      let operations: Operation[];

      if (series === undefined || date === undefined) {
        if (rule === null || todo === undefined) return;
        if (todo.place.kind !== 'day') {
          throw new Error('Only a todo on a day can repeat (FR-36)');
        }
        const seriesId = this.newId();
        const startDate = todo.place.date;
        operations = [
          createSeries({ id: seriesId, text: todo.text, rule, startDate, skipped: [] }),
          updateTodo(todo.id, { seriesId, occurrenceDate: startDate }),
        ];
      } else if (rule === null) {
        operations = await this.stopRepeating(ref, target, series, date);
      } else if (scope === 'all' || !isAfterStart(series, date)) {
        operations = [updateSeries(series.id, { rule })];
      } else {
        operations = await this.splitSeries(series, date, { rule });
      }
      await this.perform(operations, 'repeatTodo', target.text);
    });
  }

  // Lists ------------------------------------------------------------------

  /** Adds a list at the end of the shelf (FR-23). Returns its id. */
  addList(name: string): Promise<Id> {
    return this.run(async () => {
      const clean = checkedText(name);
      const id = this.newId();
      const lists = (await this.repository.lists()).toSorted(compareByOrder);
      const order = orderKeyBetween(lists.at(-1)?.order ?? null, null);
      await this.perform([createList({ id, name: clean, order })], 'addList', clean);
      return id;
    });
  }

  renameList(id: Id, name: string): Promise<void> {
    return this.run(async () => {
      const clean = checkedText(name);
      await this.perform([updateList(id, { name: clean })], 'renameList', clean);
    });
  }

  /** Deletes a list and its todos (FR-24). */
  deleteList(id: Id): Promise<void> {
    return this.run(async () => {
      const list = await this.repository.getList(id);
      if (list === undefined) return;
      const deletedAt = await this.stamp();
      const todos = await this.repository.todosInList(id);
      await this.perform(
        [updateList(id, { deletedAt }), ...todos.map((todo) => updateTodo(todo.id, { deletedAt }))],
        'deleteList',
        list.name,
      );
    });
  }

  /** Moves a list to `index` among the other lists on the shelf (FR-24). */
  moveList(id: Id, index: number): Promise<void> {
    return this.run(async () => {
      const list = await this.repository.getList(id);
      if (list === undefined) return;
      const others = (await this.repository.lists())
        .filter((other) => other.id !== id)
        .toSorted(compareByOrder);
      const before = index > 0 ? (others[index - 1]?.order ?? null) : null;
      const after = others[index]?.order ?? null;
      const order = orderKeyBetween(before, after);
      await this.perform([updateList(id, { order })], 'moveList', list.name);
    });
  }

  // Settings ---------------------------------------------------------------

  /** Changes a setting (FR-70 to FR-75). Settings are not part of undo. */
  setSetting<K extends SettingKey>(key: K, value: SettingValues[K]): Promise<void> {
    return this.run(async () => {
      const existing = await this.repository.getSetting(key);
      const operation =
        existing === undefined
          ? createSetting(key, value)
          : updateSetting(key, { value, deletedAt: undefined });
      await this.applyNow([operation]);
    });
  }

  // Helpers ----------------------------------------------------------------

  /** Runs `task` after every earlier command has finished. */
  private run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private applyNow(operations: readonly Operation[]): Promise<Operation[]> {
    return apply(
      { repository: this.repository, clock: this.clock, deviceId: this.deviceId },
      operations,
    );
  }

  private perform(operations: readonly Operation[], action: ActionKind, text: string) {
    return this.history.perform(operations, { action, text });
  }

  /** A new record id. */
  newId(): Id {
    return newId(this.clock, this.randomBytes);
  }

  /** A timestamp for `doneAt` and `deletedAt`: the one the next apply will use. */
  private async stamp(): Promise<Hlc> {
    const meta = await this.repository.meta();
    return nextHlc(meta.lastHlc ?? null, this.clock, this.deviceId);
  }

  private async settings(): Promise<SettingValues> {
    return resolveSettings(await this.repository.settings());
  }

  private async createDefaultLists(names: readonly string[]): Promise<void> {
    let previous: OrderKey | null = null;
    const operations: Operation[] = [];
    for (const name of names) {
      const order = orderKeyBetween(previous, null);
      operations.push(createList({ id: this.newId(), name, order }));
      previous = order;
    }
    if (operations.length > 0) await this.applyNow(operations);
  }

  private async resolve(ref: TodoRef): Promise<Resolved> {
    if (ref.kind === 'stored') {
      const todo = await this.repository.getTodo(ref.id);
      if (todo === undefined) throw new Error(`No todo ${ref.id}`);
      const series =
        todo.seriesId === undefined ? undefined : await this.repository.getSeries(todo.seriesId);
      const live = series?.deletedAt === undefined ? series : undefined;
      return { todo, series: live, date: live ? todo.occurrenceDate : undefined, text: todo.text };
    }
    const series = await this.repository.getSeries(ref.seriesId);
    if (series === undefined || series.deletedAt !== undefined) {
      throw new Error(`No recurring todo ${ref.seriesId}`);
    }
    return { series, date: ref.date, text: series.text };
  }

  /**
   * Operations that set `fields` on one todo. A computed occurrence is
   * stored first, at the top of its day, so it can be changed (ADR-005).
   */
  private async changeOne(
    ref: TodoRef,
    target: Resolved,
    fields: Parameters<typeof updateTodo>[1],
  ): Promise<Operation[]> {
    if (target.todo !== undefined) return [updateTodo(target.todo.id, fields)];
    if (ref.kind !== 'virtual' || target.series === undefined) return [];
    const place: TodoPlace = { kind: 'day', date: ref.date };
    return [
      createTodo({
        id: this.newId(),
        text: target.series.text,
        place,
        order: await this.keyAfter(place, null),
        seriesId: ref.seriesId,
        occurrenceDate: ref.date,
        ...fields,
      }),
    ];
  }

  /** Live stored todos in a column, except `exclude`. */
  private async columnTodos(place: TodoPlace, exclude?: Id): Promise<Todo[]> {
    const todos =
      place.kind === 'day'
        ? await this.repository.todosOnDays(place.date, place.date)
        : await this.repository.todosInList(place.listId);
    return todos.filter((todo) => todo.id !== exclude).toSorted(compareByOrder);
  }

  /** An order key at the bottom of a column. */
  private async bottomKey(place: TodoPlace, exclude?: Id): Promise<OrderKey> {
    const todos = await this.columnTodos(place, exclude);
    return orderKeyBetween(todos.at(-1)?.order ?? null, null);
  }

  /**
   * An order key right after `above` in a column, or at the very top when
   * `above` is null. Always valid, even when done todos are shown sunk to
   * the bottom out of key order.
   */
  private async keyAfter(place: TodoPlace, above: OrderKey | null, exclude?: Id) {
    const todos = await this.columnTodos(place, exclude);
    if (above === null) return orderKeyBetween(null, todos[0]?.order ?? null);
    const next = todos.find((todo) => todo.order > above);
    return orderKeyBetween(above, next?.order ?? null);
  }

  /** Live stored occurrences of a series. */
  private occurrences(seriesId: Id): Promise<Todo[]> {
    return this.repository.todosInSeries(seriesId);
  }

  /**
   * "This and future" (FR-35): ends `series` the day before `date` and
   * starts a new series on `date` with `changes`. Stored occurrences from
   * `date` on move to the new series, taking a changed text with them.
   */
  private async splitSeries(
    series: Series,
    date: LocalDate,
    changes: { readonly text?: string; readonly rule?: SeriesRule },
  ): Promise<Operation[]> {
    const newSeriesId = this.newId();
    const operations: Operation[] = [
      updateSeries(series.id, { endDate: addDays(date, -1) }),
      createSeries({
        id: newSeriesId,
        text: changes.text ?? series.text,
        rule: changes.rule ?? series.rule,
        startDate: date,
        endDate: series.endDate,
        skipped: series.skipped.filter((skipped) => compareLocalDates(skipped, date) >= 0),
      }),
    ];
    for (const occurrence of await this.occurrences(series.id)) {
      if (isOnOrAfter(occurrence.occurrenceDate, date)) {
        operations.push(
          updateTodo(occurrence.id, {
            seriesId: newSeriesId,
            ...(changes.text === undefined ? {} : { text: changes.text }),
          }),
        );
      }
    }
    return operations;
  }

  /**
   * Stops a series repeating from `date` on. This occurrence and any later
   * stored ones become ordinary todos, so nothing the user wrote is lost.
   */
  private async stopRepeating(
    ref: TodoRef,
    target: Resolved,
    series: Series,
    date: LocalDate,
  ): Promise<Operation[]> {
    const deletedAt = await this.stamp();
    const detach = { seriesId: undefined, occurrenceDate: undefined };
    const operations: Operation[] = [
      updateSeries(
        series.id,
        isAfterStart(series, date) ? { endDate: addDays(date, -1) } : { deletedAt },
      ),
    ];
    // A computed occurrence is stored as an ordinary todo; stored ones are
    // detached by the loop below.
    if (target.todo === undefined) {
      operations.push(...(await this.changeOne(ref, target, detach)));
    }
    for (const occurrence of await this.occurrences(series.id)) {
      if (isOnOrAfter(occurrence.occurrenceDate, date)) {
        operations.push(updateTodo(occurrence.id, detach));
      }
    }
    return operations;
  }
}

function checkedText(text: string): string {
  const clean = normalizeText(text);
  if (!isValidText(clean)) throw new RangeError('Text must be 1 to 140 characters');
  return clean;
}

function assertCanBeIn(target: Resolved, place: TodoPlace): void {
  if (place.kind === 'list' && target.series !== undefined) {
    throw new Error('A recurring todo can only be on a day, never in a list (FR-36)');
  }
}

/** True if `date` is after the series' first day, so "this and future" is not "all". */
function isAfterStart(series: Series, date: LocalDate): boolean {
  return compareLocalDates(date, series.startDate) > 0;
}

function isOnOrAfter(date: LocalDate | undefined, from: LocalDate): boolean {
  return date !== undefined && compareLocalDates(date, from) >= 0;
}
