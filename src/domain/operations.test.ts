import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from './clock';
import { hlcParts } from './hlc';
import { parseLocalDate } from './localDate';
import {
  apply,
  createList,
  createSetting,
  createTodo,
  updateSetting,
  updateTodo,
  type ApplyContext,
  type Operation,
} from './operations';
import { parseOrderKey } from './ordering';
import { MemoryRepository } from './testing/memoryRepository';
import { TEST_DEVICE, testId } from './testing/fixtures';

const d = parseLocalDate;
const TODO = testId(1);
const LIST = testId(2);

const newTodo = createTodo({
  id: TODO,
  text: 'Buy milk',
  place: { kind: 'day', date: d('2026-12-16') },
  order: parseOrderKey('a0'),
});

let repository: MemoryRepository;
let context: ApplyContext;

beforeEach(() => {
  repository = new MemoryRepository();
  context = {
    repository,
    clock: fixedClock('2026-12-16T10:30:00Z', 'UTC'),
    deviceId: TEST_DEVICE,
  };
});

describe('apply', () => {
  it('creates a record stamped with an HLC, the device and a clock per field', async () => {
    await apply(context, [newTodo]);
    const todo = await repository.getTodo(TODO);
    expect(todo).toMatchObject({ text: 'Buy milk', deviceId: TEST_DEVICE });
    expect(todo?.fieldClock).toEqual({
      text: todo?.updatedAt,
      place: todo?.updatedAt,
      order: todo?.updatedAt,
    });
    expect((await repository.meta()).lastHlc).toBe(todo?.updatedAt);
  });

  it('updates only the given fields and their field clocks', async () => {
    await apply(context, [newTodo]);
    const created = await repository.getTodo(TODO);
    await apply(context, [updateTodo(TODO, { text: 'Buy oat milk' })]);
    const updated = await repository.getTodo(TODO);

    expect(updated?.text).toBe('Buy oat milk');
    expect(updated?.place).toEqual(created?.place);
    expect((updated?.updatedAt ?? '') > (created?.updatedAt ?? '')).toBe(true);
    expect(updated?.fieldClock?.text).toBe(updated?.updatedAt);
    expect(updated?.fieldClock?.place).toBe(created?.updatedAt);
  });

  it('gives each apply a later timestamp, even within one millisecond', async () => {
    await apply(context, [newTodo]);
    const first = (await repository.getTodo(TODO))?.updatedAt;
    await apply(context, [updateTodo(TODO, { text: 'Again' })]);
    const second = (await repository.getTodo(TODO))?.updatedAt;
    expect(first && hlcParts(first).counter).toBe(0);
    expect(second && hlcParts(second).counter).toBe(1);
  });

  it('applies several operations on one record in order', async () => {
    await apply(context, [newTodo, updateTodo(TODO, { text: 'Buy bread' })]);
    expect((await repository.getTodo(TODO))?.text).toBe('Buy bread');
  });

  it('appends every operation to the change log', async () => {
    await apply(context, [
      newTodo,
      createList({ id: LIST, name: 'Groceries', order: parseOrderKey('a0') }),
    ]);
    const log = await repository.changeLog();
    expect(log.map((entry) => entry.operation.table)).toEqual(['todos', 'lists']);
    expect(log.every((entry) => entry.deviceId === TEST_DEVICE)).toBe(true);
  });

  describe('fails without saving anything', () => {
    it('when creating a record that exists', async () => {
      await apply(context, [newTodo]);
      await expect(apply(context, [newTodo])).rejects.toThrow('already exists');
    });

    it('when updating a record that does not exist', async () => {
      await expect(apply(context, [updateTodo(TODO, { text: 'x' })])).rejects.toThrow(
        'does not exist',
      );
    });

    it('when the result is invalid, and keeps earlier operations in the group unsaved', async () => {
      await expect(apply(context, [newTodo, updateTodo(TODO, { text: '' })])).rejects.toThrow(
        'Invalid text',
      );
      expect(await repository.getTodo(TODO)).toBeUndefined();
      expect(await repository.changeLog()).toEqual([]);
    });

    it('when a recurring todo would go into a list (FR-36)', async () => {
      const recurring = createTodo({
        id: TODO,
        text: 'Water plants',
        place: { kind: 'list', listId: LIST },
        order: parseOrderKey('a0'),
        seriesId: testId(3),
      });
      await expect(apply(context, [recurring])).rejects.toThrow('FR-36');
    });

    it('when a setting gets a value it does not allow', async () => {
      await expect(apply(context, [createSetting('theme', 'sepia' as 'dark')])).rejects.toThrow(
        'Invalid value',
      );
    });
  });
});

describe('undo and redo through inverses', () => {
  /** Applies, then applies the returned inverse, and returns that inverse's inverse. */
  async function undo(operations: Operation[]): Promise<Operation[]> {
    return apply(context, operations);
  }

  it('undoes a create by deleting, and redoes it by restoring', async () => {
    const undoCreate = await apply(context, [newTodo]);
    const redoCreate = await undo(undoCreate);
    expect((await repository.getTodo(TODO))?.deletedAt).toBeDefined();
    expect(await repository.todosOnDays(d('2026-12-16'), d('2026-12-16'))).toEqual([]);

    await undo(redoCreate);
    const restored = await repository.getTodo(TODO);
    expect(restored?.deletedAt).toBeUndefined();
    expect(restored?.text).toBe('Buy milk');
  });

  it('undoes an update by putting the previous values back, including clearing a field', async () => {
    await apply(context, [newTodo]);
    const undoComplete = await apply(context, [
      updateTodo(TODO, { text: 'Bought milk', rolledFrom: d('2026-12-15') }),
    ]);
    await undo(undoComplete);
    const todo = await repository.getTodo(TODO);
    expect(todo?.text).toBe('Buy milk');
    expect(todo?.rolledFrom).toBeUndefined();
  });

  it('undoes a group in reverse order', async () => {
    const undoGroup = await apply(context, [
      newTodo,
      updateTodo(TODO, { text: 'Second' }),
      updateTodo(TODO, { text: 'Third' }),
    ]);
    expect(undoGroup.map((operation) => operation.fields)).toEqual([
      { text: 'Second' },
      { text: 'Buy milk' },
      { deletedAt: expect.any(String) as unknown },
    ]);
    await undo(undoGroup);
    const todo = await repository.getTodo(TODO);
    expect(todo?.text).toBe('Buy milk');
    expect(todo?.deletedAt).toBeDefined();
  });

  it('stamps an undo with a fresh timestamp, like any change (ADR-006)', async () => {
    await apply(context, [newTodo]);
    const before = (await repository.getTodo(TODO))?.updatedAt ?? '';
    await undo(await apply(context, [updateTodo(TODO, { text: 'Changed' })]));
    expect(((await repository.getTodo(TODO))?.updatedAt ?? '') > before).toBe(true);
  });

  it('works for settings: undoing the first change brings back the default', async () => {
    const undoSet = await apply(context, [createSetting('theme', 'dark')]);
    await undo(undoSet);
    expect(await repository.settings()).toEqual([]);
    await apply(context, [updateSetting('theme', { value: 'light', deletedAt: undefined })]);
    expect((await repository.settings()).map((setting) => setting.value)).toEqual(['light']);
  });
});
