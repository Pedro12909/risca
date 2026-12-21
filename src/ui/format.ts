// Date text for the UI, always through Intl so it follows the device locale
// (NFR-53, ADR-011). Weeks still start on Monday whatever the locale (FR-5).

import { addDays, parseLocalDate, toPlainDate, type LocalDate } from '../domain/localDate';

// Each date is formatted as noon UTC in UTC, so the calendar day never
// shifts with the time zone.
const inUtc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' });

const formats = {
  weekdayLong: inUtc({ weekday: 'long' }),
  weekdayShort: inUtc({ weekday: 'short' }),
  dayNumber: inUtc({ day: 'numeric' }),
  monthYear: inUtc({ month: 'long', year: 'numeric' }),
  dayMonth: inUtc({ day: 'numeric', month: 'long' }),
  fullDate: inUtc({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  range: inUtc({ day: 'numeric', month: 'long', year: 'numeric' }),
};
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const asDate = (date: LocalDate) => new Date(`${date}T12:00:00Z`);

/** "Wednesday" */
export const formatWeekday = (date: LocalDate) => formats.weekdayLong.format(asDate(date));

/** "Wed" */
export const formatWeekdayShort = (date: LocalDate) => formats.weekdayShort.format(asDate(date));

/** "16" */
export const formatDayNumber = (date: LocalDate) => formats.dayNumber.format(asDate(date));

/** "December 2026" */
export const formatMonthYear = (date: LocalDate) => formats.monthYear.format(asDate(date));

/** "16 December" */
export const formatDayMonth = (date: LocalDate) => formats.dayMonth.format(asDate(date));

/** "Wednesday, 16 December 2026" */
export const formatFullDate = (date: LocalDate) => formats.fullDate.format(asDate(date));

/** "16 – 22 December 2026", for announcing the visible days. */
export const formatRange = (first: LocalDate, last: LocalDate) =>
  formats.range.formatRange(asDate(first), asDate(last));

/** "today", "tomorrow", "in 3 days", "yesterday"… relative to `today`. */
export function formatRelativeDay(date: LocalDate, today: LocalDate): string {
  const days = toPlainDate(today).until(toPlainDate(date)).days;
  return relative.format(days, 'day');
}

/** Capitalises the first letter, for a relative day at the start of a line. */
export const capitalise = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The locale's name for an ISO weekday (1 is Monday). */
export function weekdayName(isoWeekday: number, style: 'long' | 'short' = 'short'): string {
  const date = addDays(parseLocalDate('2024-01-01'), isoWeekday - 1); // 2024-01-01 was a Monday
  return style === 'long' ? formatWeekday(date) : formatWeekdayShort(date);
}

/** The first day of every month in `date`'s year, for sizing the month label. */
export function monthsOfYear(date: LocalDate): LocalDate[] {
  const { year } = toPlainDate(date);
  return Array.from({ length: 12 }, (_, index) =>
    parseLocalDate(`${String(year).padStart(4, '0')}-${String(index + 1).padStart(2, '0')}-01`),
  );
}
