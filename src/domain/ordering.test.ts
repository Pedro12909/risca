import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseId } from './ids';
import {
  compareByOrder,
  isOrderKey,
  orderKeyBetween,
  orderKeysBetween,
  parseOrderKey,
  type OrderKey,
} from './ordering';

/** Keys in code-unit order, the way they are stored and compared. */
function isStrictlyAscending(keys: readonly string[]): boolean {
  return keys.every((key, index) => index === 0 || (keys[index - 1] ?? '') < key);
}

const key = parseOrderKey;

describe('isOrderKey and parseOrderKey', () => {
  it.each(['a0', 'a1', 'Zz', 'a0V', 'b00', 'c000', 'A00000000000000000000000001'])(
    'accepts %s',
    (value) => {
      expect(isOrderKey(value)).toBe(true);
      expect(parseOrderKey(value)).toBe(value);
    },
  );

  it.each([
    ['an empty string', ''],
    ['a head with no digits', 'a'],
    ['a head with too few digits', 'b0'],
    ['a trailing zero after the integer part', 'a00'],
    ['a digit first', '0a'],
    ['punctuation', 'a-1'],
    ['a space', 'a 0'],
    ['the smallest key, which the library reserves', 'A00000000000000000000000000'],
  ])('rejects %s', (_, value) => {
    expect(isOrderKey(value)).toBe(false);
    expect(() => parseOrderKey(value)).toThrow(RangeError);
  });
});

describe('orderKeyBetween', () => {
  it('starts an empty column at "a0"', () => {
    expect(orderKeyBetween(null, null)).toBe('a0');
  });

  it('makes keys after the end, before the start and in between', () => {
    expect(orderKeyBetween(key('a0'), null)).toBe('a1');
    expect(orderKeyBetween(null, key('a0'))).toBe('Zz');
    expect(orderKeyBetween(key('a0'), key('a1'))).toBe('a0V');
  });

  it('throws when the bounds are equal or the wrong way round', () => {
    expect(() => orderKeyBetween(key('a1'), key('a1'))).toThrow(RangeError);
    expect(() => orderKeyBetween(key('a1'), key('a0'))).toThrow(RangeError);
  });

  it('keeps a column sorted and unique through any sequence of inserts', () => {
    // Each number picks a gap to insert into: 0 is the top of the column,
    // the column length is the bottom, anything between is between two items.
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 200 }), (picks) => {
        const column: OrderKey[] = [];
        for (const pick of picks) {
          const gap = pick % (column.length + 1);
          const before = column[gap - 1] ?? null;
          const after = column[gap] ?? null;
          column.splice(gap, 0, orderKeyBetween(before, after));
        }
        expect(isStrictlyAscending(column)).toBe(true);
      }),
    );
  });

  it('keeps working when items are always dropped into the same gap', () => {
    // The worst case for key length: 500 drops just below the top item.
    let top = orderKeyBetween(null, null);
    let below = orderKeyBetween(top, null);
    for (let i = 0; i < 500; i++) {
      below = orderKeyBetween(top, below);
      expect(top < below).toBe(true);
    }
    // Long keys still sort correctly; this just records how long they get.
    expect(below.length).toBeLessThan(150);
    top = orderKeyBetween(null, top);
    expect(top < below).toBe(true);
  });
});

describe('orderKeysBetween', () => {
  it('makes several keys at the top of a column, in order', () => {
    expect(orderKeysBetween(null, key('a0'), 3)).toEqual(['Zx', 'Zy', 'Zz']);
  });

  it('makes several keys between two neighbours, in order', () => {
    expect(orderKeysBetween(key('a0'), key('a1'), 3)).toEqual(['a0G', 'a0V', 'a0l']);
  });

  it('returns nothing for a count of zero', () => {
    expect(orderKeysBetween(null, null, 0)).toEqual([]);
  });

  it('throws when the bounds are the wrong way round', () => {
    expect(() => orderKeysBetween(key('a1'), key('a0'), 2)).toThrow(RangeError);
  });

  it('always returns ascending keys strictly inside the bounds', () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(), { minLength: 2, maxLength: 30 }),
        fc.nat(),
        fc.integer({ min: 1, max: 50 }),
        (picks, gapPick, count) => {
          // Build a column, then pick one of its gaps to fill.
          const column: OrderKey[] = [];
          for (const pick of picks) {
            const gap = pick % (column.length + 1);
            column.splice(gap, 0, orderKeyBetween(column[gap - 1] ?? null, column[gap] ?? null));
          }
          const gap = gapPick % (column.length + 1);
          const before = column[gap - 1] ?? null;
          const after = column[gap] ?? null;

          const keys = orderKeysBetween(before, after, count);

          expect(keys).toHaveLength(count);
          expect(isStrictlyAscending(keys)).toBe(true);
          const first = keys[0] ?? '';
          const last = keys[keys.length - 1] ?? '';
          if (before !== null) expect(before < first).toBe(true);
          if (after !== null) expect(last < after).toBe(true);
        },
      ),
    );
  });
});

describe('compareByOrder', () => {
  const idA = parseId('01a27e66-dc40-7000-8000-000000000001');
  const idB = parseId('01a27e66-dc40-7000-8000-000000000002');

  it('sorts by order key first', () => {
    const items = [
      { id: idA, order: key('a1') },
      { id: idB, order: key('a0') },
    ];
    expect(items.toSorted(compareByOrder).map((item) => item.order)).toEqual(['a0', 'a1']);
  });

  it('breaks a tie between equal keys by id, the same way every time', () => {
    const first = { id: idA, order: key('a0') };
    const second = { id: idB, order: key('a0') };
    expect([second, first].toSorted(compareByOrder)).toEqual([first, second]);
    expect([first, second].toSorted(compareByOrder)).toEqual([first, second]);
  });

  it('compares by character code, so "Zz" sorts before "a0"', () => {
    // localeCompare would put "a0" first, which would scramble a column.
    const items = [
      { id: idA, order: key('a0') },
      { id: idB, order: key('Zz') },
    ];
    expect(items.toSorted(compareByOrder).map((item) => item.order)).toEqual(['Zz', 'a0']);
  });
});
