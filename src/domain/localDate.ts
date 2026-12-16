import { Temporal } from './temporal';

/**
 * A calendar day in the user's local time, as a `YYYY-MM-DD` string (ADR-004).
 *
 * It has no time and no time zone, so a todo stays on the same day when the
 * user travels. Values sort correctly as plain strings.
 *
 * The brand stops an arbitrary string being used as a date: get one from
 * `parseLocalDate`, `today` (in clock.ts) or the arithmetic below.
 */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

/** Number of day columns in the week view (FR-1). */
export const WEEK_LENGTH = 7;

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True if `value` is a real calendar day written as `YYYY-MM-DD`. */
export function isLocalDate(value: string): value is LocalDate {
  if (!LOCAL_DATE_PATTERN.test(value)) {
    return false;
  }
  try {
    // Rejects impossible days such as 2026-02-30.
    Temporal.PlainDate.from(value, { overflow: 'reject' });
    return true;
  } catch {
    return false;
  }
}

/** Checks and brands a `YYYY-MM-DD` string. Throws if it is not a real day. */
export function parseLocalDate(value: string): LocalDate {
  if (!isLocalDate(value)) {
    throw new RangeError(`Not a YYYY-MM-DD calendar date: ${JSON.stringify(value)}`);
  }
  return value;
}

/** Converts a Temporal date to a `LocalDate`. */
export function fromPlainDate(date: Temporal.PlainDate): LocalDate {
  return parseLocalDate(date.toString());
}

/** Converts a `LocalDate` to a Temporal date, for arithmetic and formatting. */
export function toPlainDate(date: LocalDate): Temporal.PlainDate {
  return Temporal.PlainDate.from(date);
}

/** The day `days` after `date`; negative values go back. */
export function addDays(date: LocalDate, days: number): LocalDate {
  return fromPlainDate(toPlainDate(date).add({ days }));
}

/** Negative if `a` is before `b`, zero if the same day, positive if after. */
export function compareLocalDates(a: LocalDate, b: LocalDate): number {
  return Temporal.PlainDate.compare(toPlainDate(a), toPlainDate(b));
}

/** Whole days from `from` to `to`; negative if `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return toPlainDate(from).until(toPlainDate(to), { largestUnit: 'days' }).days;
}

/** `count` consecutive days starting at `start`, e.g. the visible week. */
export function dayRange(start: LocalDate, count: number): LocalDate[] {
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

/**
 * The Monday on or before `date`. Weeks start on Monday whatever the locale
 * (FR-5).
 */
export function startOfWeek(date: LocalDate): LocalDate {
  const plain = toPlainDate(date);
  // ISO weekday: Monday is 1, Sunday is 7.
  return fromPlainDate(plain.subtract({ days: plain.dayOfWeek - 1 }));
}

/**
 * The Monday after `date`, the target of "Next week" in the Move to menu
 * (FR-42). On a Monday it is the following Monday, never the same day.
 */
export function startOfNextWeek(date: LocalDate): LocalDate {
  return addDays(startOfWeek(date), WEEK_LENGTH);
}
