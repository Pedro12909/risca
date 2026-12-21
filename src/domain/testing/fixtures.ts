// Small builders for test records. Every field has a plain default, so a test
// only spells out the fields it is about.

import { parseHlc, type Hlc } from '../hlc';
import { parseId, type Id } from '../ids';
import { parseLocalDate } from '../localDate';
import { parseOrderKey } from '../ordering';
import type { List, Series, Todo } from '../records';

/** A fixed, valid id whose last digits are `n`, e.g. testId(1) ends in ...000000000001. */
export function testId(n: number): Id {
  return parseId(`01a27e66-dc40-7000-8000-${n.toString(16).padStart(12, '0')}`);
}

export const TEST_DEVICE = testId(0xdec);

/** A fixed, valid HLC timestamp; a larger `n` is later. */
export function testHlc(n = 0): Hlc {
  return parseHlc(`2026-12-16T10:30:00.000Z-${n.toString(16).padStart(4, '0')}-${TEST_DEVICE}`);
}

export function makeTodo(fields: Partial<Todo> & Pick<Todo, 'id'>): Todo {
  return {
    text: 'A todo',
    place: { kind: 'day', date: parseLocalDate('2026-12-16') },
    order: parseOrderKey('a0'),
    updatedAt: testHlc(),
    deviceId: TEST_DEVICE,
    ...fields,
  };
}

export function makeList(fields: Partial<List> & Pick<List, 'id'>): List {
  return {
    name: 'A list',
    order: parseOrderKey('a0'),
    updatedAt: testHlc(),
    deviceId: TEST_DEVICE,
    ...fields,
  };
}

export function makeSeries(fields: Partial<Series> & Pick<Series, 'id'>): Series {
  return {
    text: 'A recurring todo',
    rule: { freq: 'daily' },
    startDate: parseLocalDate('2026-12-16'),
    skipped: [],
    updatedAt: testHlc(),
    deviceId: TEST_DEVICE,
    ...fields,
  };
}
