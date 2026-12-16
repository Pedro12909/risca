// Rollover (FR-16, FR-17, FR-33, ADR-005): once per local day, undone todos
// from past days move to today. This works out the operations; the planner
// applies them and records the day in meta.lastRolloverDate.

import type { Id } from './ids';
import { compareLocalDates, type LocalDate } from './localDate';
import { createTodo, updateTodo, type Operation } from './operations';
import { compareByOrder, orderKeysBetween } from './ordering';
import type { Series, SettingValues, Todo } from './records';
import { occursBetween, occursOn, previousOccurrence } from './recurrence';
import type { Hlc } from './hlc';

export interface RolloverInput {
  readonly today: LocalDate;
  /** Undone day todos dated before today (Repository.undoneTodosBefore). */
  readonly undonePast: readonly Todo[];
  /** Live stored todos on today, to place the rolled-over ones around. */
  readonly todayTodos: readonly Todo[];
  /** Live recurring series. */
  readonly series: readonly Series[];
  /** Live stored todos of those series, wherever they are. */
  readonly seriesTodos: readonly Todo[];
  readonly settings: Pick<SettingValues, 'rolloverPosition' | 'missedRecurring' | 'monthEnd'>;
  readonly newId: () => Id;
  /** Timestamp to mark replaced occurrences as deleted. */
  readonly deletedAt: Hlc;
}

/** One todo to move to today: a stored one, or a missed occurrence to store. */
type Rolling =
  | { readonly kind: 'stored'; readonly todo: Todo; readonly from: LocalDate }
  | { readonly kind: 'missed'; readonly series: Series; readonly from: LocalDate };

/**
 * The operations that roll everything over to today. Running it again on the
 * same day finds nothing to do, so a repeated or interrupted rollover is safe.
 */
export function planRollover(input: RolloverInput): Operation[] {
  const { today, settings } = input;
  const seriesById = new Map(input.series.map((series) => [series.id, series]));
  const rollOverRecurring = settings.missedRecurring === 'rollOver';

  const operations: Operation[] = [];
  const rolling: Rolling[] = [];

  for (const todo of input.undonePast) {
    if (todo.place.kind !== 'day') continue; // lists never roll over (FR-17)
    const from = todo.place.date;
    const series = todo.seriesId === undefined ? undefined : seriesById.get(todo.seriesId);

    if (series === undefined) {
      rolling.push({ kind: 'stored', todo, from });
    } else if (rollOverRecurring) {
      // FR-33: roll over until the next occurrence appears, then remove it,
      // so a series never shows two undone copies.
      const scheduled = todo.occurrenceDate ?? from;
      if (occursBetween(series, scheduled, today, settings.monthEnd)) {
        operations.push(updateTodo(todo.id, { deletedAt: input.deletedAt }));
      } else {
        rolling.push({ kind: 'stored', todo, from });
      }
    }
    // With "skip", missed occurrences stay where they are.
  }

  if (rollOverRecurring) {
    rolling.push(...missedOccurrences(input));
  }

  rolling.sort(compareRolling);
  const keys = newKeys(input.todayTodos, rolling.length, settings.rolloverPosition);

  rolling.forEach((item, index) => {
    const order = keys[index];
    if (order === undefined) return;
    if (item.kind === 'stored') {
      operations.push(
        updateTodo(item.todo.id, {
          place: { kind: 'day', date: today },
          order,
          rolledFrom: item.todo.rolledFrom ?? item.from,
        }),
      );
    } else {
      operations.push(
        createTodo({
          id: input.newId(),
          text: item.series.text,
          place: { kind: 'day', date: today },
          order,
          seriesId: item.series.id,
          occurrenceDate: item.from,
          rolledFrom: item.from,
        }),
      );
    }
  });

  return operations;
}

/**
 * Each series' latest past occurrence, if it was never stored (so never
 * completed or moved) and today has no newer occurrence to replace it.
 */
function missedOccurrences(input: RolloverInput): Rolling[] {
  const { today, settings } = input;
  const storedKeys = new Set(
    input.seriesTodos.map((todo) => `${todo.seriesId ?? ''}:${todo.occurrenceDate ?? ''}`),
  );
  const missed: Rolling[] = [];
  for (const series of input.series) {
    if (occursOn(series, today, settings.monthEnd)) continue;
    const last = previousOccurrence(series, today, settings.monthEnd);
    if (last === undefined || storedKeys.has(`${series.id}:${last}`)) continue;
    missed.push({ kind: 'missed', series, from: last });
  }
  return missed;
}

/** Oldest day first; within a day, the stored order, then missed occurrences. */
function compareRolling(a: Rolling, b: Rolling): number {
  const byDate = compareLocalDates(a.from, b.from);
  if (byDate !== 0) return byDate;
  if (a.kind === 'stored' && b.kind === 'stored') return compareByOrder(a.todo, b.todo);
  if (a.kind === 'stored') return -1;
  if (b.kind === 'stored') return 1;
  return a.series.id < b.series.id ? -1 : 1;
}

/** `count` order keys at the top or bottom of today, in order (FR-16, FR-71). */
function newKeys(todayTodos: readonly Todo[], count: number, position: 'top' | 'bottom') {
  const sorted = todayTodos.toSorted(compareByOrder);
  if (position === 'top') {
    return orderKeysBetween(null, sorted[0]?.order ?? null, count);
  }
  return orderKeysBetween(sorted.at(-1)?.order ?? null, null, count);
}
