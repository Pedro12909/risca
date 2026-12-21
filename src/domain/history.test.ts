import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from './clock';
import { History, HISTORY_LIMIT } from './history';
import { parseLocalDate } from './localDate';
import { apply, createTodo, updateTodo, type Operation } from './operations';
import { parseOrderKey } from './ordering';
import { MemoryRepository } from './testing/memoryRepository';
import { TEST_DEVICE, testId } from './testing/fixtures';

const TODO = testId(1);

let repository: MemoryRepository;
let history: History<string>;

beforeEach(() => {
  repository = new MemoryRepository();
  const context = {
    repository,
    clock: fixedClock('2026-12-16T10:30:00Z', 'UTC'),
    deviceId: TEST_DEVICE,
  };
  history = new History((operations: readonly Operation[]) => apply(context, operations));
});

const create = createTodo({
  id: TODO,
  text: 'Buy milk',
  place: { kind: 'day', date: parseLocalDate('2026-12-16') },
  order: parseOrderKey('a0'),
});

async function text(): Promise<string | undefined> {
  const todo = await repository.getTodo(TODO);
  return todo?.deletedAt === undefined ? todo?.text : '(deleted)';
}

describe('History', () => {
  it('starts with nothing to undo or redo', async () => {
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(await history.undo()).toBeUndefined();
    expect(await history.redo()).toBeUndefined();
  });

  it('undoes and redoes steps in order, returning their descriptions', async () => {
    await history.perform([create], 'add');
    await history.perform([updateTodo(TODO, { text: 'Buy bread' })], 'edit');
    expect(await text()).toBe('Buy bread');

    expect(await history.undo()).toBe('edit');
    expect(await text()).toBe('Buy milk');
    expect(await history.undo()).toBe('add');
    expect(await text()).toBe('(deleted)');
    expect(history.canUndo).toBe(false);

    expect(await history.redo()).toBe('add');
    expect(await text()).toBe('Buy milk');
    expect(await history.redo()).toBe('edit');
    expect(await text()).toBe('Buy bread');
    expect(history.canRedo).toBe(false);
  });

  it('can go back and forth repeatedly', async () => {
    await history.perform([create], 'add');
    await history.perform([updateTodo(TODO, { text: 'Buy bread' })], 'edit');
    for (let i = 0; i < 5; i++) {
      await history.undo();
      await history.redo();
    }
    expect(await text()).toBe('Buy bread');
  });

  it('clears the redo stack when a new action is performed', async () => {
    await history.perform([create], 'add');
    await history.undo();
    expect(history.canRedo).toBe(true);
    await history.perform([createTodo({ ...create.fields, id: testId(2) } as never)], 'other');
    expect(history.canRedo).toBe(false);
  });

  it('ignores an empty action', async () => {
    await history.perform([], 'nothing');
    expect(history.canUndo).toBe(false);
  });

  it('keeps a step when undoing it fails, so it can be retried', async () => {
    let failNext = false;
    const context = {
      repository,
      clock: fixedClock('2026-12-16T10:30:00Z', 'UTC'),
      deviceId: TEST_DEVICE,
    };
    const flaky = new History<string>((operations) => {
      if (failNext) {
        failNext = false;
        return Promise.reject(new Error('disk full'));
      }
      return apply(context, operations);
    });

    await flaky.perform([create], 'add');
    failNext = true;
    await expect(flaky.undo()).rejects.toThrow('disk full');
    expect(flaky.canUndo).toBe(true);
    expect(await flaky.undo()).toBe('add');
    expect(await text()).toBe('(deleted)');
  });

  it(`keeps at most ${String(HISTORY_LIMIT)} steps`, async () => {
    await history.perform([create], 'add');
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) {
      await history.perform([updateTodo(TODO, { text: `Edit ${String(i)}` })], `edit ${String(i)}`);
    }
    let undone = 0;
    while (await history.undo()) undone++;
    expect(undone).toBe(HISTORY_LIMIT);
  });
});
