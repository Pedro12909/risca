import { describe, expect, it } from 'vitest';
import { parseLocalDate } from './localDate';
import type { Operation } from './operations';
import { parseOrderKey } from './ordering';
import { DEFAULT_SETTINGS, type Series, type Todo } from './records';
import { planRollover, type RolloverInput } from './rollover';
import { makeSeries, makeTodo, testHlc, testId } from './testing/fixtures';

const d = parseLocalDate;
const k = parseOrderKey;
const TODAY = d('2026-12-16'); // a Wednesday
const SERIES = testId(100);

function dayTodo(n: number, date: string, order = 'a0', extra: Partial<Todo> = {}): Todo {
  return makeTodo({
    id: testId(n),
    place: { kind: 'day', date: d(date) },
    order: k(order),
    ...extra,
  });
}

function plan(input: Partial<RolloverInput>): Operation[] {
  let next = 500;
  return planRollover({
    today: TODAY,
    undonePast: [],
    todayTodos: [],
    series: [],
    seriesTodos: [],
    settings: DEFAULT_SETTINGS,
    newId: () => testId(next++),
    deletedAt: testHlc(9),
    ...input,
  });
}

/** What an update operation sets on a todo, to read results easily. */
interface TodoUpdate {
  readonly id: string;
  readonly place?: unknown;
  readonly order?: string;
  readonly rolledFrom?: string;
  readonly deletedAt?: string;
}

function updates(operations: Operation[]): TodoUpdate[] {
  return operations
    .filter((op) => op.kind === 'update')
    .map((op): TodoUpdate => ({ id: op.id, ...op.fields }));
}

describe('planRollover', () => {
  it('does nothing when there is nothing in the past', () => {
    expect(plan({})).toEqual([]);
  });

  it('moves undone past todos to the top of today, oldest first, keeping their order (FR-16)', () => {
    const operations = plan({
      undonePast: [
        dayTodo(1, '2026-12-15', 'a1'),
        dayTodo(2, '2026-12-14'),
        dayTodo(3, '2026-12-15', 'a0'),
      ],
      todayTodos: [dayTodo(4, '2026-12-16', 'a0')],
    });
    const moved = updates(operations);
    expect(moved.map((update) => update.id)).toEqual([testId(2), testId(3), testId(1)]);
    for (const update of moved) {
      expect(update.place).toEqual({ kind: 'day', date: TODAY });
      expect((update.order ?? 'z') < 'a0').toBe(true);
    }
    expect(moved.map((update) => update.order)).toEqual(
      moved.map((update) => update.order ?? '').toSorted((a, b) => (a < b ? -1 : 1)),
    );
    expect(moved.map((update) => update.rolledFrom)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-15',
    ]);
  });

  it('puts them at the bottom of today with that setting (FR-71)', () => {
    const [update] = updates(
      plan({
        undonePast: [dayTodo(1, '2026-12-15')],
        todayTodos: [dayTodo(2, '2026-12-16', 'a0'), dayTodo(3, '2026-12-16', 'a5')],
        settings: { ...DEFAULT_SETTINGS, rolloverPosition: 'bottom' },
      }),
    );
    expect((update?.order ?? '') > 'a5').toBe(true);
  });

  it('keeps the first date a todo was planned for when it rolls over again', () => {
    const [update] = updates(
      plan({ undonePast: [dayTodo(1, '2026-12-15', 'a0', { rolledFrom: d('2026-12-10') })] }),
    );
    expect(update?.rolledFrom).toBe('2026-12-10');
  });

  it('never moves list todos (FR-17)', () => {
    const inList = makeTodo({ id: testId(1), place: { kind: 'list', listId: testId(9) } });
    expect(plan({ undonePast: [inList] })).toEqual([]);
  });

  describe('recurring todos (FR-33)', () => {
    const weeklyMonday: Series = makeSeries({
      id: SERIES,
      text: 'Bins out',
      rule: { freq: 'weekly', byWeekday: [1] },
      startDate: d('2026-11-30'),
    });
    const occurrence = (date: string, place = date) =>
      dayTodo(1, place, 'a0', { seriesId: SERIES, occurrenceDate: d(date) });

    it('rolls an undone occurrence over while no newer one has appeared', () => {
      const operations = plan({
        undonePast: [occurrence('2026-12-14')],
        series: [weeklyMonday],
        seriesTodos: [occurrence('2026-12-14')],
      });
      expect(updates(operations)[0]?.place).toEqual({ kind: 'day', date: TODAY });
    });

    it('removes it once the next occurrence appears, so there is only one copy', () => {
      const operations = plan({
        today: d('2026-12-21'),
        undonePast: [occurrence('2026-12-14', '2026-12-20')],
        series: [weeklyMonday],
        seriesTodos: [occurrence('2026-12-14', '2026-12-20')],
      });
      expect(updates(operations)).toEqual([{ id: testId(1), deletedAt: testHlc(9) }]);
    });

    it('stores and rolls over a missed occurrence that was never touched', () => {
      const operations = plan({ series: [weeklyMonday] });
      expect(operations).toHaveLength(1);
      expect(operations[0]).toMatchObject({
        kind: 'create',
        table: 'todos',
        id: testId(500),
        fields: {
          text: 'Bins out',
          place: { kind: 'day', date: TODAY },
          seriesId: SERIES,
          occurrenceDate: '2026-12-14',
          rolledFrom: '2026-12-14',
        },
      });
    });

    it('does not roll a missed occurrence when today has its own', () => {
      expect(plan({ today: d('2026-12-21'), series: [weeklyMonday] })).toEqual([]);
    });

    it('does not roll a missed occurrence that is already stored (done or moved)', () => {
      const done = occurrence('2026-12-14');
      expect(plan({ series: [weeklyMonday], seriesTodos: [done] })).toEqual([]);
    });

    it('rolls only the latest missed occurrence, not every one since', () => {
      const daily = makeSeries({ id: SERIES, startDate: d('2026-12-01') });
      // Today has its own occurrence, so nothing rolls at all.
      expect(plan({ series: [daily] })).toEqual([]);
    });

    it('leaves missed occurrences in place with the "skip" setting (FR-73)', () => {
      const operations = plan({
        undonePast: [occurrence('2026-12-14')],
        series: [weeklyMonday],
        seriesTodos: [occurrence('2026-12-14')],
        settings: { ...DEFAULT_SETTINGS, missedRecurring: 'skip' },
      });
      expect(operations).toEqual([]);
    });

    it('treats an occurrence of a deleted series like a normal todo', () => {
      const operations = plan({ undonePast: [occurrence('2026-12-14')], series: [] });
      expect(updates(operations)[0]?.place).toEqual({ kind: 'day', date: TODAY });
    });
  });
});
