// When recurring todos happen (FR-30 to FR-34, ADR-005). A series is a rule;
// its occurrences are computed, never generated ahead. An occurrence is
// stored as a Todo only once the user touches it (completes, edits, moves).

import type { Id } from './ids';
import { addDays, compareLocalDates, toPlainDate, type LocalDate } from './localDate';
import type { Series, SeriesRule, SettingValues, Todo } from './records';

type MonthEnd = SettingValues['monthEnd'];

/** How far back `previousOccurrence` looks. Every rule repeats well within this. */
const LOOK_BACK_DAYS = 400;

/** True if `rule` repeats on `date`, ignoring the series' start, end and skipped dates. */
export function ruleMatches(rule: SeriesRule, date: LocalDate, monthEnd: MonthEnd): boolean {
  const plain = toPlainDate(date);
  switch (rule.freq) {
    case 'daily':
      return true;
    case 'weekdays':
      return plain.dayOfWeek <= 5;
    case 'weekly':
      return rule.byWeekday.some((weekday) => weekday === plain.dayOfWeek);
    case 'monthly': {
      const wanted = rule.byMonthDay;
      if (plain.day === wanted) return true;
      // A month without the wanted day (FR-34): use its last day, or the
      // first day of the next month, as the setting says.
      if (monthEnd === 'lastDay') {
        return wanted > plain.daysInMonth && plain.day === plain.daysInMonth;
      }
      return plain.day === 1 && wanted > plain.subtract({ months: 1 }).daysInMonth;
    }
  }
}

/** True if `series` has an occurrence on `date`. */
export function occursOn(series: Series, date: LocalDate, monthEnd: MonthEnd): boolean {
  if (compareLocalDates(date, series.startDate) < 0) return false;
  if (series.endDate !== undefined && compareLocalDates(date, series.endDate) > 0) return false;
  if (series.skipped.includes(date)) return false;
  return ruleMatches(series.rule, date, monthEnd);
}

/** The last occurrence strictly before `date`, if there is one in the past 400 days. */
export function previousOccurrence(
  series: Series,
  date: LocalDate,
  monthEnd: MonthEnd,
): LocalDate | undefined {
  for (let back = 1; back <= LOOK_BACK_DAYS; back++) {
    const candidate = addDays(date, -back);
    if (compareLocalDates(candidate, series.startDate) < 0) return undefined;
    if (occursOn(series, candidate, monthEnd)) return candidate;
  }
  return undefined;
}

/** True if `series` has an occurrence after `after` and on or before `upTo`. */
export function occursBetween(
  series: Series,
  after: LocalDate,
  upTo: LocalDate,
  monthEnd: MonthEnd,
): boolean {
  for (let date = addDays(after, 1); compareLocalDates(date, upTo) <= 0; date = addDays(date, 1)) {
    if (occursOn(series, date, monthEnd)) return true;
  }
  return false;
}

/** An occurrence that is computed from its series and not stored. */
export interface VirtualOccurrence {
  readonly seriesId: Id;
  readonly date: LocalDate;
  readonly text: string;
}

/**
 * The occurrences to show on `days` that are not stored yet.
 *
 * Only days from `today` on get them: past days show what was stored
 * (completed or rolled-over occurrences), so a daily series does not fill
 * the history with undone copies.
 *
 * @param stored Live stored todos of these series, wherever they are now.
 *   An occurrence that is stored, even if it was moved to another day, is
 *   not shown again on its own date.
 */
export function virtualOccurrences(
  series: readonly Series[],
  stored: readonly Todo[],
  days: readonly LocalDate[],
  today: LocalDate,
  monthEnd: MonthEnd,
): VirtualOccurrence[] {
  const storedKeys = new Set(
    stored.map((todo) => `${todo.seriesId ?? ''}:${todo.occurrenceDate ?? ''}`),
  );
  const result: VirtualOccurrence[] = [];
  for (const date of days) {
    if (compareLocalDates(date, today) < 0) continue;
    for (const one of series) {
      if (one.deletedAt !== undefined) continue;
      if (!occursOn(one, date, monthEnd)) continue;
      if (storedKeys.has(`${one.id}:${date}`)) continue;
      result.push({ seriesId: one.id, date, text: one.text });
    }
  }
  return result;
}
