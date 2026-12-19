import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, dayRange, parseLocalDate, toPlainDate } from './localDate';
import type { SeriesRule } from './records';
import {
  occursBetween,
  occursOn,
  previousOccurrence,
  ruleMatches,
  virtualOccurrences,
} from './recurrence';
import { makeSeries, makeTodo, testHlc, testId } from './testing/fixtures';

const d = parseLocalDate;
const SERIES = testId(100);

/** The dates in a range on which `rule` matches. */
function matching(rule: SeriesRule, from: string, to: string, monthEnd: 'lastDay' | 'firstOfNext') {
  const days = dayRange(d(from), toPlainDate(d(from)).until(toPlainDate(d(to))).days + 1);
  return days.filter((day) => ruleMatches(rule, day, monthEnd));
}

describe('ruleMatches', () => {
  it('daily matches every day', () => {
    expect(matching({ freq: 'daily' }, '2026-12-14', '2026-12-20', 'lastDay')).toHaveLength(7);
  });

  it('weekdays matches Monday to Friday', () => {
    expect(matching({ freq: 'weekdays' }, '2026-12-14', '2026-12-20', 'lastDay')).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ]);
  });

  it('weekly matches the chosen weekdays', () => {
    const rule: SeriesRule = { freq: 'weekly', byWeekday: [2, 7] };
    expect(matching(rule, '2026-12-14', '2026-12-27', 'lastDay')).toEqual([
      '2026-12-15',
      '2026-12-20',
      '2026-12-22',
      '2026-12-27',
    ]);
  });

  it('monthly matches the chosen day of the month', () => {
    const rule: SeriesRule = { freq: 'monthly', byMonthDay: 15 };
    expect(matching(rule, '2026-01-01', '2026-04-30', 'lastDay')).toEqual([
      '2026-01-15',
      '2026-02-15',
      '2026-03-15',
      '2026-04-15',
    ]);
  });

  describe('monthly on a day a month lacks (FR-34)', () => {
    const rule: SeriesRule = { freq: 'monthly', byMonthDay: 31 };

    it('falls on the last day of shorter months by default', () => {
      expect(matching(rule, '2026-01-01', '2026-04-30', 'lastDay')).toEqual([
        '2026-01-31',
        '2026-02-28',
        '2026-03-31',
        '2026-04-30',
      ]);
    });

    it('falls on the 1st of the next month with that setting (FR-75)', () => {
      expect(matching(rule, '2026-01-01', '2026-05-31', 'firstOfNext')).toEqual([
        '2026-01-31',
        '2026-03-01',
        '2026-03-31',
        '2026-05-01',
        '2026-05-31',
      ]);
    });

    it('handles 29 February in leap and other years', () => {
      const leap: SeriesRule = { freq: 'monthly', byMonthDay: 29 };
      expect(matching(leap, '2024-02-01', '2024-03-01', 'lastDay')).toEqual(['2024-02-29']);
      expect(matching(leap, '2026-02-01', '2026-03-01', 'lastDay')).toEqual(['2026-02-28']);
      expect(matching(leap, '2026-02-01', '2026-03-01', 'firstOfNext')).toEqual(['2026-03-01']);
    });

    it('happens exactly once a month whatever the setting', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 31 }),
          fc.integer({ min: 2000, max: 2100 }),
          fc.integer({ min: 1, max: 12 }),
          (day, year, month) => {
            const start = toPlainDate(d('2000-01-01')).with({ year, month, day: 1 });
            const from = d(start.toString());
            const to = d(start.add({ months: 1 }).subtract({ days: 1 }).toString());
            const monthly: SeriesRule = { freq: 'monthly', byMonthDay: day };
            expect(matching(monthly, from, to, 'lastDay')).toHaveLength(1);
            expect(matching(monthly, from, to, 'firstOfNext').length).toBeLessThanOrEqual(2);
          },
        ),
      );
    });
  });
});

describe('occursOn', () => {
  const series = makeSeries({
    id: SERIES,
    rule: { freq: 'daily' },
    startDate: d('2026-12-10'),
    endDate: d('2026-12-20'),
    skipped: [d('2026-12-15')],
  });

  it('respects the start date, end date and skipped dates', () => {
    expect(occursOn(series, d('2026-12-09'), 'lastDay')).toBe(false);
    expect(occursOn(series, d('2026-12-10'), 'lastDay')).toBe(true);
    expect(occursOn(series, d('2026-12-15'), 'lastDay')).toBe(false);
    expect(occursOn(series, d('2026-12-20'), 'lastDay')).toBe(true);
    expect(occursOn(series, d('2026-12-21'), 'lastDay')).toBe(false);
  });
});

describe('previousOccurrence and occursBetween', () => {
  const weekly = makeSeries({
    id: SERIES,
    rule: { freq: 'weekly', byWeekday: [1] },
    startDate: d('2026-11-30'),
  });

  it('finds the last occurrence strictly before a date', () => {
    expect(previousOccurrence(weekly, d('2026-12-16'), 'lastDay')).toBe('2026-12-14');
    expect(previousOccurrence(weekly, d('2026-12-14'), 'lastDay')).toBe('2026-12-07');
    expect(previousOccurrence(weekly, d('2026-11-30'), 'lastDay')).toBeUndefined();
  });

  it('tells whether an occurrence falls after one date and up to another', () => {
    expect(occursBetween(weekly, d('2026-12-14'), d('2026-12-20'), 'lastDay')).toBe(false);
    expect(occursBetween(weekly, d('2026-12-14'), d('2026-12-21'), 'lastDay')).toBe(true);
    expect(occursBetween(weekly, d('2026-12-13'), d('2026-12-14'), 'lastDay')).toBe(true);
  });
});

describe('virtualOccurrences', () => {
  const today = d('2026-12-16');
  const week = dayRange(d('2026-12-14'), 7);
  const daily = makeSeries({ id: SERIES, text: 'Stretch', startDate: d('2026-12-01') });

  it('shows occurrences from today on, never on past days', () => {
    const found = virtualOccurrences([daily], [], week, today, 'lastDay');
    expect(found.map((occurrence) => occurrence.date)).toEqual(dayRange(today, 5));
    expect(found[0]).toEqual({ seriesId: SERIES, date: today, text: 'Stretch' });
  });

  it('leaves out occurrences that are stored, even if moved to another day', () => {
    const moved = makeTodo({
      id: testId(1),
      seriesId: SERIES,
      occurrenceDate: d('2026-12-17'),
      place: { kind: 'day', date: d('2026-12-25') },
    });
    const found = virtualOccurrences([daily], [moved], week, today, 'lastDay');
    expect(found.map((occurrence) => occurrence.date)).not.toContain('2026-12-17');
    expect(found).toHaveLength(4);
  });

  it('leaves out deleted series', () => {
    const deleted = { ...daily, deletedAt: testHlc(1) };
    expect(virtualOccurrences([deleted], [], week, today, 'lastDay')).toEqual([]);
  });

  it('never shows the same occurrence twice', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), fc.integer({ min: 1, max: 31 }), (shift, n) => {
        const days = dayRange(addDays(today, shift - 30), n);
        const found = virtualOccurrences([daily], [], days, today, 'lastDay');
        const keys = found.map((occurrence) => `${occurrence.seriesId}:${occurrence.date}`);
        expect(new Set(keys).size).toBe(keys.length);
      }),
    );
  });
});
