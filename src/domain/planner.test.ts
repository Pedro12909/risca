import { beforeEach, describe, expect, it } from 'vitest';
import type { Clock } from './clock';
import { loadDays, loadLists, type Item, type TodoRef } from './columns';
import type { RandomBytes } from './ids';
import { dayRange, parseLocalDate } from './localDate';
import { Planner } from './planner';
import type { TodoPlace } from './records';
import { Temporal } from './temporal';
import { MemoryRepository } from './testing/memoryRepository';

const d = parseLocalDate;
const day = (date: string): TodoPlace => ({ kind: 'day', date: d(date) });

let repository: MemoryRepository;
let now: Temporal.Instant;
let planner: Planner;

const clock: Clock = { now: () => now, timeZone: () => 'UTC' };

/** Different bytes on every call, so every id is unique. */
let seed = 0;
const randomBytes: RandomBytes = (length) => {
  seed++;
  const bytes = new Uint8Array(length);
  new DataView(bytes.buffer).setUint32(length - 4, seed);
  return bytes;
};

/** Sets the clock to noon UTC on `date`. */
function setToday(date: string): void {
  now = Temporal.Instant.from(`${date}T12:00:00Z`);
}

async function texts(date: string): Promise<string[]> {
  const [column] = await loadDays(repository, [d(date)], planner.today());
  return (column?.items ?? []).map((one) => one.text + (one.done ? ' ✓' : ''));
}

async function item(date: string, text: string): Promise<Item> {
  const [column] = await loadDays(repository, [d(date)], planner.today());
  const found = column?.items.find((one) => one.text === text);
  if (found === undefined) throw new Error(`No "${text}" on ${date}`);
  return found;
}

async function listTexts(): Promise<Record<string, string[]>> {
  const columns = await loadLists(repository);
  return Object.fromEntries(
    columns.map((column) => [column.list.name, column.items.map((one) => one.text)]),
  );
}

beforeEach(async () => {
  repository = new MemoryRepository();
  setToday('2026-12-16'); // a Wednesday
  planner = await Planner.open({
    repository,
    clock,
    randomBytes,
    defaultListNames: ['Someday', 'Groceries', 'Wishlist'],
  });
});

describe('opening', () => {
  it('makes a device id and the default lists, in order, on first launch (FR-22)', async () => {
    expect((await repository.meta()).deviceId).toBeDefined();
    expect(Object.keys(await listTexts())).toEqual(['Someday', 'Groceries', 'Wishlist']);
  });

  it('does not make them again on a later launch', async () => {
    await Planner.open({ repository, clock, randomBytes, defaultListNames: ['Again'] });
    expect(Object.keys(await listTexts())).toEqual(['Someday', 'Groceries', 'Wishlist']);
  });

  it('does not put first-launch setup in the undo history', () => {
    expect(planner.canUndo).toBe(false);
  });
});

describe('todos', () => {
  it('adds todos at the bottom of a day (FR-12) and undoes and redoes them', async () => {
    await planner.addTodo(day('2026-12-16'), 'Buy milk');
    await planner.addTodo(day('2026-12-16'), '  Call mum\n ');
    expect(await texts('2026-12-16')).toEqual(['Buy milk', 'Call mum']);

    expect(await planner.undo()).toEqual({ action: 'addTodo', text: 'Call mum' });
    expect(await texts('2026-12-16')).toEqual(['Buy milk']);
    await planner.redo();
    expect(await texts('2026-12-16')).toEqual(['Buy milk', 'Call mum']);
  });

  it('rejects empty or too long text', async () => {
    await expect(planner.addTodo(day('2026-12-16'), '   ')).rejects.toThrow(RangeError);
    await expect(planner.addTodo(day('2026-12-16'), 'x'.repeat(141))).rejects.toThrow(RangeError);
  });

  it('edits, completes and deletes', async () => {
    await planner.addTodo(day('2026-12-16'), 'Buy milk');
    const { ref } = await item('2026-12-16', 'Buy milk');

    await planner.editText(ref, 'Buy oat milk');
    await planner.setDone(ref, true);
    expect(await texts('2026-12-16')).toEqual(['Buy oat milk ✓']);
    await planner.setDone(ref, false);
    expect(await texts('2026-12-16')).toEqual(['Buy oat milk']);

    await planner.deleteTodo(ref);
    expect(await texts('2026-12-16')).toEqual([]);
    expect(await planner.undo()).toEqual({ action: 'deleteTodo', text: 'Buy oat milk' });
    expect(await texts('2026-12-16')).toEqual(['Buy oat milk']);
  });

  it('sinks done todos to the bottom with that setting, without reordering them (FR-72)', async () => {
    for (const text of ['A', 'B', 'C']) await planner.addTodo(day('2026-12-16'), text);
    await planner.setDone((await item('2026-12-16', 'A')).ref, true);
    expect(await texts('2026-12-16')).toEqual(['A ✓', 'B', 'C']);
    await planner.setSetting('completedPosition', 'sink');
    expect(await texts('2026-12-16')).toEqual(['B', 'C', 'A ✓']);
  });
});

describe('moving (FR-40, FR-42)', () => {
  beforeEach(async () => {
    for (const text of ['A', 'B', 'C']) await planner.addTodo(day('2026-12-16'), text);
    await planner.addTodo(day('2026-12-17'), 'X');
  });

  it('reorders within a day', async () => {
    await planner.moveTodo((await item('2026-12-16', 'C')).ref, day('2026-12-16'), 0);
    expect(await texts('2026-12-16')).toEqual(['C', 'A', 'B']);
    await planner.moveTodo((await item('2026-12-16', 'C')).ref, day('2026-12-16'), 1);
    expect(await texts('2026-12-16')).toEqual(['A', 'C', 'B']);
    await planner.moveTodo((await item('2026-12-16', 'A')).ref, day('2026-12-16'), 2);
    expect(await texts('2026-12-16')).toEqual(['C', 'B', 'A']);
  });

  it('moves to a position in another day', async () => {
    await planner.moveTodo((await item('2026-12-16', 'B')).ref, day('2026-12-17'), 1);
    expect(await texts('2026-12-16')).toEqual(['A', 'C']);
    expect(await texts('2026-12-17')).toEqual(['X', 'B']);
    expect(await planner.undo()).toEqual({ action: 'moveTodo', text: 'B' });
    expect(await texts('2026-12-16')).toEqual(['A', 'B', 'C']);
  });

  it('moves to the bottom of a day or a list with the Move to menu', async () => {
    await planner.moveTodoTo((await item('2026-12-16', 'A')).ref, day('2026-12-17'));
    expect(await texts('2026-12-17')).toEqual(['X', 'A']);

    const [someday] = await loadLists(repository);
    const listPlace: TodoPlace = { kind: 'list', listId: someday?.list.id ?? ('' as never) };
    await planner.moveTodoTo((await item('2026-12-16', 'B')).ref, listPlace);
    expect((await listTexts()).Someday).toEqual(['B']);
  });

  it('keeps keys valid when done todos are sunk to the bottom', async () => {
    await planner.setSetting('completedPosition', 'sink');
    await planner.setDone((await item('2026-12-16', 'A')).ref, true);
    expect(await texts('2026-12-16')).toEqual(['B', 'C', 'A ✓']);
    // Drop X between C and the sunk A.
    await planner.moveTodo((await item('2026-12-17', 'X')).ref, day('2026-12-16'), 2);
    expect(await texts('2026-12-16')).toEqual(['B', 'C', 'X', 'A ✓']);
  });
});

describe('lists (FR-23, FR-24)', () => {
  it('adds at the end, renames, reorders and deletes with its todos', async () => {
    const id = await planner.addList('Books');
    expect(Object.keys(await listTexts())).toEqual(['Someday', 'Groceries', 'Wishlist', 'Books']);

    await planner.renameList(id, 'Reading');
    await planner.moveList(id, 0);
    expect(Object.keys(await listTexts())).toEqual(['Reading', 'Someday', 'Groceries', 'Wishlist']);

    await planner.addTodo({ kind: 'list', listId: id }, 'Dune');
    await planner.deleteList(id);
    expect(Object.keys(await listTexts())).toEqual(['Someday', 'Groceries', 'Wishlist']);
    expect(await planner.undo()).toEqual({ action: 'deleteList', text: 'Reading' });
    expect((await listTexts()).Reading).toEqual(['Dune']);
  });
});

describe('settings', () => {
  it('are saved but not undoable', async () => {
    await planner.setSetting('theme', 'dark');
    await planner.setSetting('theme', 'light');
    expect(planner.canUndo).toBe(false);
    expect((await repository.settings()).map((setting) => setting.value)).toEqual(['light']);
  });
});

describe('recurring todos', () => {
  const week = dayRange(d('2026-12-14'), 7);

  async function weekTexts(): Promise<Record<string, string[]>> {
    const columns = await loadDays(repository, week, planner.today());
    return Object.fromEntries(
      columns.map((column) => [column.date, column.items.map((one) => one.text)]),
    );
  }

  beforeEach(async () => {
    await planner.addTodo(day('2026-12-16'), 'Stretch');
    await planner.setRepeat((await item('2026-12-16', 'Stretch')).ref, { freq: 'daily' });
  });

  it('shows occurrences from today on, once each (FR-30)', async () => {
    const shown = await weekTexts();
    expect(shown['2026-12-15']).toEqual([]);
    expect(shown['2026-12-16']).toEqual(['Stretch']);
    expect(shown['2026-12-20']).toEqual(['Stretch']);
    const virtual = await item('2026-12-17', 'Stretch');
    expect(virtual.ref.kind).toBe('virtual');
    expect(virtual.seriesId).toBeDefined();
  });

  it('completes one occurrence independently (FR-32)', async () => {
    await planner.setDone((await item('2026-12-18', 'Stretch')).ref, true);
    expect(await texts('2026-12-18')).toEqual(['Stretch ✓']);
    expect(await texts('2026-12-19')).toEqual(['Stretch']);
    await planner.undo();
    expect(await texts('2026-12-18')).toEqual(['Stretch']);
  });

  it('moves only that occurrence (FR-44), and never into a list (FR-36)', async () => {
    const ref = (await item('2026-12-18', 'Stretch')).ref;
    await planner.moveTodoTo(ref, day('2026-12-21'));
    expect(await texts('2026-12-18')).toEqual([]);
    expect(await texts('2026-12-21')).toEqual(['Stretch', 'Stretch']);

    const [someday] = await loadLists(repository);
    const listPlace: TodoPlace = { kind: 'list', listId: someday?.list.id ?? ('' as never) };
    const other: TodoRef = (await item('2026-12-19', 'Stretch')).ref;
    await expect(planner.moveTodoTo(other, listPlace)).rejects.toThrow('FR-36');
  });

  it('deletes this one, this and future, or all (FR-35)', async () => {
    await planner.deleteTodo((await item('2026-12-17', 'Stretch')).ref, 'one');
    expect((await weekTexts())['2026-12-17']).toEqual([]);
    expect((await weekTexts())['2026-12-18']).toEqual(['Stretch']);

    await planner.deleteTodo((await item('2026-12-19', 'Stretch')).ref, 'future');
    const shown = await weekTexts();
    expect(shown['2026-12-18']).toEqual(['Stretch']);
    expect(shown['2026-12-19']).toEqual([]);
    expect(shown['2026-12-20']).toEqual([]);

    await planner.deleteTodo((await item('2026-12-16', 'Stretch')).ref, 'all');
    expect(Object.values(await weekTexts()).flat()).toEqual([]);
    await planner.undo();
    expect((await weekTexts())['2026-12-18']).toEqual(['Stretch']);
  });

  it('edits this one, this and future, or all (FR-35)', async () => {
    await planner.editText((await item('2026-12-17', 'Stretch')).ref, 'Long stretch', 'one');
    expect((await weekTexts())['2026-12-17']).toEqual(['Long stretch']);

    await planner.editText((await item('2026-12-19', 'Stretch')).ref, 'Yoga', 'future');
    let shown = await weekTexts();
    expect(shown['2026-12-18']).toEqual(['Stretch']);
    expect(shown['2026-12-19']).toEqual(['Yoga']);
    expect(shown['2026-12-20']).toEqual(['Yoga']);

    await planner.editText((await item('2026-12-16', 'Stretch')).ref, 'Move', 'all');
    shown = await weekTexts();
    expect(shown['2026-12-16']).toEqual(['Move']);
    expect(shown['2026-12-17']).toEqual(['Move']); // the stored one changes too
    expect(shown['2026-12-20']).toEqual(['Yoga']); // a different series now
  });

  it('changes the rule for this and future, or stops repeating', async () => {
    await planner.setRepeat((await item('2026-12-18', 'Stretch')).ref, {
      freq: 'weekly',
      byWeekday: [6],
    });
    let shown = await weekTexts();
    expect(shown['2026-12-17']).toEqual(['Stretch']);
    expect(shown['2026-12-18']).toEqual([]);
    expect(shown['2026-12-19']).toEqual(['Stretch']);
    expect(shown['2026-12-20']).toEqual([]);

    await planner.setRepeat((await item('2026-12-17', 'Stretch')).ref, null);
    shown = await weekTexts();
    expect(shown['2026-12-17']).toEqual(['Stretch']); // kept as an ordinary todo
    const kept = await item('2026-12-17', 'Stretch');
    expect(kept.ref.kind).toBe('stored');
    expect(kept.seriesId).toBeUndefined();
    expect(shown['2026-12-19']).toEqual(['Stretch']); // the Saturday series is separate
  });

  it('does not let a list todo repeat (FR-36)', async () => {
    const [someday] = await loadLists(repository);
    const listId = someday?.list.id ?? ('' as never);
    await planner.addTodo({ kind: 'list', listId }, 'Read');
    const [column] = (await loadLists(repository)).filter((one) => one.list.id === listId);
    const ref = column?.items[0]?.ref ?? ('' as never);
    await expect(planner.setRepeat(ref, { freq: 'daily' })).rejects.toThrow('FR-36');
  });
});

describe('rollover (FR-16)', () => {
  it('moves undone past todos to today once per day', async () => {
    await planner.addTodo(day('2026-12-16'), 'Old');
    await planner.addTodo(day('2026-12-16'), 'Done');
    await planner.setDone((await item('2026-12-16', 'Done')).ref, true);

    setToday('2026-12-17');
    await planner.rolloverIfNeeded();
    expect(await texts('2026-12-17')).toEqual(['Old']);
    expect(await texts('2026-12-16')).toEqual(['Done ✓']);
    expect((await repository.meta()).lastRolloverDate).toBe('2026-12-17');

    // A todo moved into the past after today's rollover waits for tomorrow.
    await planner.addTodo(day('2026-12-15'), 'Late');
    await planner.rolloverIfNeeded();
    expect(await texts('2026-12-15')).toEqual(['Late']);
  });

  it('is not part of the undo history', async () => {
    await planner.addTodo(day('2026-12-16'), 'Old');
    setToday('2026-12-17');
    await planner.rolloverIfNeeded();
    expect(await planner.undo()).toEqual({ action: 'addTodo', text: 'Old' });
  });
});
