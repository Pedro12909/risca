// The behaviour every Repository must have (see the rules in repository.ts).
// Each implementation runs this same suite, so the in-memory one used in
// domain tests cannot drift from the real Dexie one.

import { beforeEach, describe, expect, it } from 'vitest';
import type { Id } from '../ids';
import { parseLocalDate } from '../localDate';
import type { Setting } from '../records';
import type { Repository } from '../repository';
import { makeList, makeSeries, makeTodo, TEST_DEVICE, testHlc, testId } from './fixtures';

const d = parseLocalDate;

/** Ids of records, sorted, to compare results that come in no particular order. */
function ids(records: readonly { readonly id: string }[]): string[] {
  return records.map((record) => record.id).toSorted();
}

/** A stored theme setting. */
function themeSetting(value: 'light' | 'dark'): Setting {
  return { id: 'theme', value, updatedAt: testHlc(), deviceId: TEST_DEVICE };
}

export function describeRepositoryContract(
  name: string,
  makeRepository: () => Promise<Repository>,
): void {
  describe(`${name} (Repository contract)`, () => {
    let repo: Repository;

    beforeEach(async () => {
      repo = await makeRepository();
    });

    it('starts empty', async () => {
      expect(await repo.todosOnDays(d('0001-01-01'), d('9999-12-31'))).toEqual([]);
      expect(await repo.lists()).toEqual([]);
      expect(await repo.series()).toEqual([]);
      expect(await repo.settings()).toEqual([]);
      expect(await repo.getTodo(testId(1))).toBeUndefined();
      expect(await repo.meta()).toEqual({});
      expect(await repo.changeLog()).toEqual([]);
    });

    describe('todosOnDays', () => {
      it('returns day todos from the first to the last day, both included', async () => {
        await repo.commit({
          todos: [
            makeTodo({ id: testId(1), place: { kind: 'day', date: d('2026-12-13') } }),
            makeTodo({ id: testId(2), place: { kind: 'day', date: d('2026-12-14') } }),
            makeTodo({ id: testId(3), place: { kind: 'day', date: d('2026-12-17') } }),
            makeTodo({ id: testId(4), place: { kind: 'day', date: d('2026-12-20') } }),
            makeTodo({ id: testId(5), place: { kind: 'day', date: d('2026-12-21') } }),
          ],
        });
        const found = await repo.todosOnDays(d('2026-12-14'), d('2026-12-20'));
        expect(ids(found)).toEqual(ids([{ id: testId(2) }, { id: testId(3) }, { id: testId(4) }]));
      });

      it('leaves out list todos and deleted todos', async () => {
        await repo.commit({
          todos: [
            makeTodo({ id: testId(1) }),
            makeTodo({ id: testId(2), place: { kind: 'list', listId: testId(9) } }),
            makeTodo({ id: testId(3), deletedAt: testHlc(1) }),
          ],
        });
        const found = await repo.todosOnDays(d('2026-12-16'), d('2026-12-16'));
        expect(ids(found)).toEqual([testId(1)]);
      });
    });

    describe('todosInList', () => {
      it('returns only the live todos in that list', async () => {
        const groceries = testId(10);
        const someday = testId(11);
        await repo.commit({
          todos: [
            makeTodo({ id: testId(1), place: { kind: 'list', listId: groceries } }),
            makeTodo({ id: testId(2), place: { kind: 'list', listId: someday } }),
            makeTodo({ id: testId(3) }),
            makeTodo({
              id: testId(4),
              place: { kind: 'list', listId: groceries },
              deletedAt: testHlc(1),
            }),
          ],
        });
        expect(ids(await repo.todosInList(groceries))).toEqual([testId(1)]);
      });
    });

    describe('undoneTodosBefore', () => {
      it('returns undone day todos before the date: the ones rollover moves', async () => {
        await repo.commit({
          todos: [
            makeTodo({ id: testId(1), place: { kind: 'day', date: d('2026-12-14') } }),
            makeTodo({ id: testId(2), place: { kind: 'day', date: d('2020-01-01') } }),
            // Done: stays where it is.
            makeTodo({
              id: testId(3),
              place: { kind: 'day', date: d('2026-12-14') },
              doneAt: testHlc(1),
            }),
            // Today and later: not past.
            makeTodo({ id: testId(4), place: { kind: 'day', date: d('2026-12-16') } }),
            makeTodo({ id: testId(5), place: { kind: 'day', date: d('2026-12-17') } }),
            // Lists never roll over (FR-17).
            makeTodo({ id: testId(6), place: { kind: 'list', listId: testId(9) } }),
            // Deleted.
            makeTodo({
              id: testId(7),
              place: { kind: 'day', date: d('2026-12-14') },
              deletedAt: testHlc(1),
            }),
          ],
        });
        expect(ids(await repo.undoneTodosBefore(d('2026-12-16')))).toEqual(
          ids([{ id: testId(1) }, { id: testId(2) }]),
        );
      });
    });

    describe('todosInSeries', () => {
      it('returns the live stored occurrences of that series', async () => {
        const series = testId(20);
        await repo.commit({
          todos: [
            makeTodo({ id: testId(1), seriesId: series }),
            makeTodo({ id: testId(2), seriesId: testId(21) }),
            makeTodo({ id: testId(3) }),
            makeTodo({ id: testId(4), seriesId: series, deletedAt: testHlc(1) }),
          ],
        });
        expect(ids(await repo.todosInSeries(series))).toEqual([testId(1)]);
      });
    });

    describe('lists, series and settings', () => {
      it('return everything stored except deleted records', async () => {
        await repo.commit({
          lists: [makeList({ id: testId(1) }), makeList({ id: testId(2), deletedAt: testHlc(1) })],
          series: [
            makeSeries({ id: testId(3) }),
            makeSeries({ id: testId(4), deletedAt: testHlc(1) }),
          ],
          settings: [
            { id: 'theme', value: 'dark', updatedAt: testHlc(), deviceId: TEST_DEVICE },
            {
              id: 'monthEnd',
              value: 'firstOfNext',
              updatedAt: testHlc(),
              deviceId: TEST_DEVICE,
              deletedAt: testHlc(1),
            },
          ],
        });
        expect(ids(await repo.lists())).toEqual([testId(1)]);
        expect(ids(await repo.series())).toEqual([testId(3)]);
        expect(await repo.settings()).toEqual([
          { id: 'theme', value: 'dark', updatedAt: testHlc(), deviceId: TEST_DEVICE },
        ]);
      });
    });

    describe('get by id', () => {
      it('returns the record, including a deleted one so undo can restore it', async () => {
        const todo = makeTodo({ id: testId(1), deletedAt: testHlc(1) });
        const list = makeList({ id: testId(2), deletedAt: testHlc(1) });
        const series = makeSeries({ id: testId(3), deletedAt: testHlc(1) });
        await repo.commit({ todos: [todo], lists: [list], series: [series] });
        expect(await repo.getTodo(todo.id)).toEqual(todo);
        expect(await repo.getList(list.id)).toEqual(list);
        expect(await repo.getSeries(series.id)).toEqual(series);
      });

      it('returns a setting by its key, including a deleted one', async () => {
        const setting = { ...themeSetting('dark'), deletedAt: testHlc(1) };
        await repo.commit({ settings: [setting] });
        expect(await repo.getSetting('theme')).toEqual(setting);
        expect(await repo.getSetting('monthEnd')).toBeUndefined();
      });

      it('returns undefined when there is no such record', async () => {
        expect(await repo.getTodo(testId(1))).toBeUndefined();
        expect(await repo.getList(testId(1))).toBeUndefined();
        expect(await repo.getSeries(testId(1))).toBeUndefined();
      });
    });

    describe('commit', () => {
      it('replaces a stored record that has the same id', async () => {
        const id: Id = testId(1);
        await repo.commit({ todos: [makeTodo({ id, text: 'Buy milk' })] });
        await repo.commit({
          todos: [makeTodo({ id, text: 'Buy oat milk', updatedAt: testHlc(1) })],
        });
        expect((await repo.getTodo(id))?.text).toBe('Buy oat milk');
        expect(await repo.todosOnDays(d('2026-12-16'), d('2026-12-16'))).toHaveLength(1);
      });

      it('replaces a setting by its key', async () => {
        await repo.commit({ settings: [themeSetting('light')] });
        await repo.commit({ settings: [themeSetting('dark')] });
        expect(await repo.settings()).toEqual([themeSetting('dark')]);
      });

      it('sets only the meta fields it is given', async () => {
        await repo.commit({ meta: { deviceId: TEST_DEVICE, lastHlc: testHlc(1) } });
        await repo.commit({ meta: { lastHlc: testHlc(2), lastRolloverDate: d('2026-12-16') } });
        expect(await repo.meta()).toEqual({
          deviceId: TEST_DEVICE,
          lastHlc: testHlc(2),
          lastRolloverDate: d('2026-12-16'),
        });
      });

      it('appends to the change log, oldest first', async () => {
        const entry = (n: number) => ({
          hlc: testHlc(n),
          deviceId: TEST_DEVICE,
          operation: {
            kind: 'update' as const,
            table: 'todos' as const,
            id: testId(n),
            fields: { text: `Change ${String(n)}` },
          },
        });
        await repo.commit({ changeLog: [entry(1), entry(2)] });
        await repo.commit({ changeLog: [entry(3)] });
        expect(await repo.changeLog()).toEqual([entry(1), entry(2), entry(3)]);
      });

      it('accepts an empty change', async () => {
        await repo.commit({});
        expect(await repo.lists()).toEqual([]);
      });
    });

    describe('copies', () => {
      it('is not affected by later changes to the objects that were committed', async () => {
        const todo = { ...makeTodo({ id: testId(1), text: 'Original' }) };
        await repo.commit({ todos: [todo] });
        Object.assign(todo, { text: 'Changed after commit' });
        expect((await repo.getTodo(testId(1)))?.text).toBe('Original');
      });

      it('is not affected by changes to records it returned', async () => {
        await repo.commit({ todos: [makeTodo({ id: testId(1), text: 'Original' })] });
        const [found] = await repo.todosOnDays(d('2026-12-16'), d('2026-12-16'));
        Object.assign(found ?? {}, { text: 'Changed after reading' });
        expect((await repo.getTodo(testId(1)))?.text).toBe('Original');
      });
    });
  });
}
