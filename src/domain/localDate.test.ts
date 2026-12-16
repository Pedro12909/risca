import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareLocalDates,
  dayRange,
  daysBetween,
  isLocalDate,
  parseLocalDate,
  startOfNextWeek,
  startOfWeek,
  toPlainDate,
  type LocalDate,
} from './localDate';

const MONDAY = 1;

/** Any real day from 1900 to 2199, as a LocalDate. */
const localDate = fc
  .date({
    min: new Date('1900-01-01T00:00:00Z'),
    max: new Date('2199-12-31T00:00:00Z'),
    noInvalidDate: true,
  })
  .map((date) => parseLocalDate(date.toISOString().slice(0, 10)));

/** Day offsets up to about 50 years either way. */
const dayOffset = fc.integer({ min: -20_000, max: 20_000 });

const d = parseLocalDate;

describe('parseLocalDate and isLocalDate', () => {
  it.each(['2026-12-16', '2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31'])(
    'accepts %s',
    (value) => {
      expect(isLocalDate(value)).toBe(true);
      expect(parseLocalDate(value)).toBe(value);
    },
  );

  it.each([
    ['an impossible day', '2026-02-30'],
    ['29 February outside a leap year', '2026-02-29'],
    ['29 February in a century non-leap year', '1900-02-29'],
    ['month 13', '2026-13-01'],
    ['day 0', '2026-01-00'],
    ['missing zero padding', '2026-1-01'],
    ['a time part', '2026-01-01T00:00'],
    ['surrounding spaces', ' 2026-01-01 '],
    ['a six-digit year', '+010000-01-01'],
    ['an empty string', ''],
  ])('rejects %s', (_, value) => {
    expect(isLocalDate(value)).toBe(false);
    expect(() => parseLocalDate(value)).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2024-02-28', 1, '2024-02-29'],
    ['2026-02-28', 1, '2026-03-01'],
    ['2026-12-16', 7, '2026-12-23'],
    ['2026-12-16', -7, '2026-12-09'],
    ['2026-12-16', 0, '2026-12-16'],
  ])('%s + %i days is %s', (start, days, expected) => {
    expect(addDays(d(start), days)).toBe(expected);
  });

  it('ignores daylight saving changes, because dates have no time', () => {
    // Clocks change in Europe on these Sundays; a date is still one day on.
    expect(addDays(d('2026-03-28'), 1)).toBe('2026-03-29');
    expect(addDays(d('2026-10-24'), 1)).toBe('2026-10-25');
  });

  it('undoes itself with the opposite offset', () => {
    fc.assert(
      fc.property(localDate, dayOffset, (date, days) => {
        expect(addDays(addDays(date, days), -days)).toBe(date);
      }),
    );
  });

  it('is measured back by daysBetween', () => {
    fc.assert(
      fc.property(localDate, dayOffset, (date, days) => {
        expect(daysBetween(date, addDays(date, days))).toBe(days);
      }),
    );
  });
});

describe('compareLocalDates', () => {
  it('orders dates the same way as comparing the strings', () => {
    fc.assert(
      fc.property(localDate, localDate, (a, b) => {
        const byString = a < b ? -1 : a > b ? 1 : 0;
        expect(Math.sign(compareLocalDates(a, b))).toBe(byString);
      }),
    );
  });
});

describe('daysBetween', () => {
  it.each([
    ['2026-12-16', '2026-12-16', 0],
    ['2026-12-16', '2026-12-17', 1],
    ['2026-12-17', '2026-12-16', -1],
    ['2026-01-01', '2027-01-01', 365],
    ['2024-01-01', '2025-01-01', 366],
  ])('from %s to %s is %i', (from, to, expected) => {
    expect(daysBetween(d(from), d(to))).toBe(expected);
  });
});

describe('dayRange', () => {
  it('lists the visible week starting at today, across a year end', () => {
    expect(dayRange(d('2026-12-28'), 7)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('returns nothing for a count of zero', () => {
    expect(dayRange(d('2026-12-16'), 0)).toEqual([]);
  });

  it('returns consecutive days starting at the start', () => {
    fc.assert(
      fc.property(localDate, fc.integer({ min: 1, max: 31 }), (start, count) => {
        const days = dayRange(start, count);
        expect(days).toHaveLength(count);
        expect(days[0]).toBe(start);
        days.forEach((day, index) => {
          expect(daysBetween(start, day)).toBe(index);
        });
      }),
    );
  });
});

describe('startOfWeek', () => {
  it.each([
    ['a Wednesday', '2026-12-16', '2026-12-14'],
    ['a Monday', '2026-12-14', '2026-12-14'],
    ['a Sunday', '2026-12-20', '2026-12-14'],
    ['a Friday in a new year', '2027-01-01', '2026-12-28'],
  ])('of %s (%s) is %s', (_, date, expected) => {
    expect(startOfWeek(d(date))).toBe(expected);
  });

  it('is the Monday on or up to 6 days before the date', () => {
    fc.assert(
      fc.property(localDate, (date) => {
        const monday = startOfWeek(date);
        expect(toPlainDate(monday).dayOfWeek).toBe(MONDAY);
        const back = daysBetween(monday, date);
        expect(back).toBeGreaterThanOrEqual(0);
        expect(back).toBeLessThanOrEqual(6);
      }),
    );
  });
});

describe('startOfNextWeek', () => {
  it.each([
    ['a Wednesday', '2026-12-16', '2026-12-21'],
    ['a Monday, which skips to the following Monday', '2026-12-14', '2026-12-21'],
    ['a Sunday, which is the next day', '2026-12-20', '2026-12-21'],
  ])('of %s (%s) is %s', (_, date, expected) => {
    expect(startOfNextWeek(d(date))).toBe(expected);
  });

  it('is a Monday 1 to 7 days after the date', () => {
    fc.assert(
      fc.property(localDate, (date: LocalDate) => {
        const monday = startOfNextWeek(date);
        expect(toPlainDate(monday).dayOfWeek).toBe(MONDAY);
        const ahead = daysBetween(date, monday);
        expect(ahead).toBeGreaterThanOrEqual(1);
        expect(ahead).toBeLessThanOrEqual(7);
      }),
    );
  });
});
