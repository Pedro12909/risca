import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { describeRepositoryContract } from '../domain/testing/repositoryContract';
import { makeTodo, testId } from '../domain/testing/fixtures';
import { RiscaDatabase } from './database';
import { DexieRepository } from './dexieRepository';

const open: RiscaDatabase[] = [];
let counter = 0;

/** A fresh, empty database for each test. */
function freshDatabase(): RiscaDatabase {
  counter++;
  const db = new RiscaDatabase(`risca-test-${String(counter)}`);
  open.push(db);
  return db;
}

afterEach(async () => {
  for (const db of open.splice(0)) {
    await db.delete();
  }
});

describeRepositoryContract('DexieRepository', () =>
  Promise.resolve(new DexieRepository(freshDatabase())),
);

describe('DexieRepository', () => {
  it('rolls back a whole commit when one write fails', async () => {
    const db = freshDatabase();
    const repository = new DexieRepository(db);
    const todo = makeTodo({ id: testId(1) });
    await expect(
      repository.commit({
        todos: [todo],
        // Not cloneable, so IndexedDB rejects this write.
        lists: [{ id: testId(2), name: 'Bad', fn: () => 1 } as never],
      }),
    ).rejects.toThrow();
    expect(await repository.getTodo(todo.id)).toBeUndefined();
  });
});

describe('RiscaDatabase schema', () => {
  it('is at version 1 with the expected tables and indexes', async () => {
    const db = freshDatabase();
    await db.open();
    expect(db.verno).toBe(1);
    expect(db.tables.map((table) => table.name).toSorted()).toEqual([
      'changes',
      'lists',
      'meta',
      'series',
      'settings',
      'todos',
    ]);
    expect(db.todos.schema.indexes.map((index) => index.name).toSorted()).toEqual([
      '[place.kind+place.date]',
      'place.listId',
      'seriesId',
    ]);
  });
});
