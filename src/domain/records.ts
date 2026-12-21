// The stored records (FR-81, ADR-004, ADR-007). The shapes follow the data
// model in docs/architecture.md. Days are not records: a day is just the
// date that todos point to.

import type { Hlc } from './hlc';
import type { Id } from './ids';
import type { LocalDate } from './localDate';
import type { OrderKey } from './ordering';

/** Sync bookkeeping shared by every stored record, so sync needs no migration later (ADR-007). */
export interface SyncFields {
  /** When the record last changed. */
  readonly updatedAt: Hlc;
  /** When each field last changed, for per-field "last edit wins" in v3. */
  readonly fieldClock?: Readonly<Record<string, Hlc>>;
  /** Set when the record is deleted (a tombstone, FR-82). Deleted records are kept, never removed. */
  readonly deletedAt?: Hlc;
  /** The device that made the last change. */
  readonly deviceId: Id;
}

/** Where a todo lives: on a day, or in a list. */
export type TodoPlace =
  | { readonly kind: 'day'; readonly date: LocalDate }
  | { readonly kind: 'list'; readonly listId: Id };

export interface Todo extends SyncFields {
  readonly id: Id;
  /** Plain text, 1 to 140 characters (FR-10). */
  readonly text: string;
  /** Set when the todo is done; done todos are struck through (FR-14). */
  readonly doneAt?: Hlc;
  readonly place: TodoPlace;
  /** Position within its day or list. */
  readonly order: OrderKey;
  /** Set when this todo is a stored occurrence of a recurring series (ADR-005). */
  readonly seriesId?: Id;
  /** The date the series scheduled this occurrence for. */
  readonly occurrenceDate?: LocalDate;
  /** The first date the todo was planned for, kept when it rolls over (FR-16). */
  readonly rolledFrom?: LocalDate;
}

export interface List extends SyncFields {
  readonly id: Id;
  readonly name: string;
  /** Position on the shelf. */
  readonly order: OrderKey;
}

/** ISO weekday: 1 is Monday, 7 is Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** How a series repeats (FR-30). Nothing else is supported in v1. */
export type SeriesRule =
  | { readonly freq: 'daily' }
  | { readonly freq: 'weekdays' }
  | { readonly freq: 'weekly'; readonly byWeekday: readonly Weekday[] }
  /** 1 to 31; days a month lacks follow the `monthEnd` setting (FR-34). */
  | { readonly freq: 'monthly'; readonly byMonthDay: number };

/** A recurring todo. Its occurrences are computed, and stored only once touched (ADR-005). */
export interface Series extends SyncFields {
  readonly id: Id;
  readonly text: string;
  readonly rule: SeriesRule;
  readonly startDate: LocalDate;
  /** Set by "this and future" edits and deletes (FR-35). */
  readonly endDate?: LocalDate;
  /** Occurrence dates removed with "this one" (FR-35). */
  readonly skipped: readonly LocalDate[];
}

/** Every setting and its possible values (FR-70 to FR-75). */
export interface SettingValues {
  /** FR-70 */
  readonly theme: 'system' | 'light' | 'dark';
  /** FR-76: how many days the week view shows at most on wide screens. */
  readonly daysShown: DaysShown;
  /** FR-71: where rolled-over todos go in today. */
  readonly rolloverPosition: 'top' | 'bottom';
  /** FR-72: whether done todos stay in place or sink to the bottom. */
  readonly completedPosition: 'stay' | 'sink';
  /** FR-73: missed recurring occurrences roll over until the next one, or are skipped. */
  readonly missedRecurring: 'rollOver' | 'skip';
  /** FR-75: monthly repeats on a day a month lacks fall on its last day or the 1st of the next. */
  readonly monthEnd: 'lastDay' | 'firstOfNext';
}

/** 1 to 7 days on screen (FR-76). */
export type DaysShown = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type SettingKey = keyof SettingValues;

/** The value of every setting the user has not changed. */
export const DEFAULT_SETTINGS: SettingValues = {
  theme: 'system',
  daysShown: 5,
  rolloverPosition: 'top',
  completedPosition: 'stay',
  missedRecurring: 'rollOver',
  monthEnd: 'lastDay',
};

/** Any value a setting can have. */
export type SettingValue = SettingValues[SettingKey];

/**
 * One stored setting. Its id is the setting's key, so there is at most one
 * record per setting. Only settings the user changed are stored; use
 * `resolveSettings` (settings.ts) to read them with defaults and checks.
 */
export interface Setting extends SyncFields {
  readonly id: SettingKey;
  readonly value: SettingValue;
}
