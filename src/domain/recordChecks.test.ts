import { describe, expect, it } from 'vitest';
import { checkList, checkSeries, checkSetting, checkTodo } from './recordChecks';
import { makeList, makeSeries, makeTodo, TEST_DEVICE, testHlc, testId } from './testing/fixtures';

describe('checkTodo', () => {
  it('returns a valid todo unchanged', () => {
    const todo = makeTodo({ id: testId(1), doneAt: testHlc(2), rolledFrom: '2026-12-15' as never });
    expect(checkTodo({ ...todo })).toEqual(todo);
  });

  it('drops fields a todo does not have', () => {
    const todo = makeTodo({ id: testId(1) });
    expect(checkTodo({ ...todo, colour: 'red' })).toEqual(todo);
  });

  it.each([
    ['a missing id', { id: undefined }, 'Invalid id'],
    ['text that is too long', { text: 'x'.repeat(141) }, 'Invalid text'],
    ['a place that is neither a day nor a list', { place: { kind: 'week' } }, 'Invalid place'],
    [
      'a day place with a bad date',
      { place: { kind: 'day', date: '2026-02-30' } },
      'Invalid place',
    ],
    ['a bad order key', { order: '' }, 'Invalid order'],
    ['a bad timestamp', { updatedAt: 'yesterday' }, 'Invalid updatedAt'],
    ['a bad done time', { doneAt: true }, 'Invalid doneAt'],
    [
      'a recurring todo in a list',
      { seriesId: testId(5), place: { kind: 'list', listId: testId(6) } },
      'FR-36',
    ],
  ])('rejects %s', (_, change, message) => {
    expect(() => checkTodo({ ...makeTodo({ id: testId(1) }), ...change })).toThrow(message);
  });
});

describe('checkList', () => {
  it('accepts a valid list and rejects an empty name', () => {
    const list = makeList({ id: testId(1) });
    expect(checkList({ ...list })).toEqual(list);
    expect(() => checkList({ ...list, name: '' })).toThrow('Invalid name');
  });
});

describe('checkSeries', () => {
  it.each([
    { freq: 'daily' },
    { freq: 'weekdays' },
    { freq: 'weekly', byWeekday: [1, 3, 5] },
    { freq: 'monthly', byMonthDay: 31 },
  ])('accepts the rule %o', (rule) => {
    const series = makeSeries({ id: testId(1), rule: rule as never });
    expect(checkSeries({ ...series })).toEqual(series);
  });

  it.each([
    { freq: 'yearly' },
    { freq: 'weekly', byWeekday: [] },
    { freq: 'weekly', byWeekday: [0] },
    { freq: 'weekly', byWeekday: [8] },
    { freq: 'monthly', byMonthDay: 0 },
    { freq: 'monthly', byMonthDay: 32 },
    { freq: 'monthly', byMonthDay: 1.5 },
  ])('rejects the rule %o', (rule) => {
    expect(() => checkSeries({ ...makeSeries({ id: testId(1) }), rule })).toThrow('Invalid rule');
  });

  it('rejects skipped dates that are not dates', () => {
    expect(() => checkSeries({ ...makeSeries({ id: testId(1) }), skipped: ['soon'] })).toThrow(
      'Invalid skipped',
    );
  });
});

describe('checkSetting', () => {
  const base = { updatedAt: testHlc(), deviceId: TEST_DEVICE };

  it('accepts a known setting with an allowed value', () => {
    expect(checkSetting({ ...base, id: 'theme', value: 'dark' })).toEqual({
      ...base,
      id: 'theme',
      value: 'dark',
    });
  });

  it('rejects an unknown setting or a value it does not allow', () => {
    expect(() => checkSetting({ ...base, id: 'fontSize', value: 12 })).toThrow('Invalid id');
    expect(() => checkSetting({ ...base, id: 'theme', value: 'sepia' })).toThrow('Invalid value');
  });
});
