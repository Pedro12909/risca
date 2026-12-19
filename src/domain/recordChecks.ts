// Runtime checks that turn plain objects into typed records. `apply` runs the
// finished record through one of these before saving, so an invalid record
// can never be stored. Sync will use them on data from other devices too.

import { isHlc, type Hlc } from './hlc';
import { isId, type Id } from './ids';
import { isLocalDate, type LocalDate } from './localDate';
import { isOrderKey, type OrderKey } from './ordering';
import type {
  List,
  Series,
  SeriesRule,
  Setting,
  SyncFields,
  Todo,
  TodoPlace,
  Weekday,
} from './records';
import { isSettingKey, isSettingValue } from './settings';
import { isValidText } from './text';

/** A record's fields before they are checked. */
export type Fields = Readonly<Record<string, unknown>>;

type Guard<T> = (value: unknown) => value is T;

const isIdValue: Guard<Id> = (value) => typeof value === 'string' && isId(value);
const isHlcValue: Guard<Hlc> = (value) => typeof value === 'string' && isHlc(value);
const isDate: Guard<LocalDate> = (value) => typeof value === 'string' && isLocalDate(value);
const isOrder: Guard<OrderKey> = (value) => typeof value === 'string' && isOrderKey(value);
function isText(value: unknown): value is string {
  return typeof value === 'string' && isValidText(value);
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlace(value: unknown): value is TodoPlace {
  if (!isObject(value)) return false;
  if (value.kind === 'day') return isDate(value.date);
  if (value.kind === 'list') return isIdValue(value.listId);
  return false;
}

function isWeekday(value: unknown): value is Weekday {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7;
}

function isRule(value: unknown): value is SeriesRule {
  if (!isObject(value)) return false;
  switch (value.freq) {
    case 'daily':
    case 'weekdays':
      return true;
    case 'weekly':
      return (
        Array.isArray(value.byWeekday) &&
        value.byWeekday.length > 0 &&
        value.byWeekday.every(isWeekday)
      );
    case 'monthly':
      return (
        typeof value.byMonthDay === 'number' &&
        Number.isInteger(value.byMonthDay) &&
        value.byMonthDay >= 1 &&
        value.byMonthDay <= 31
      );
    default:
      return false;
  }
}

function isFieldClock(value: unknown): value is Readonly<Record<string, Hlc>> {
  return isObject(value) && Object.values(value).every(isHlcValue);
}

function isDateList(value: unknown): value is readonly LocalDate[] {
  return Array.isArray(value) && value.every(isDate);
}

/** The value of a required field, or throws naming the field. */
function required<T>(fields: Fields, key: string, guard: Guard<T>): T {
  const value = fields[key];
  if (!guard(value)) {
    throw new RangeError(`Invalid ${key}: ${JSON.stringify(value)}`);
  }
  return value;
}

/** The value of an optional field (undefined if absent), or throws naming the field. */
function optional<T>(fields: Fields, key: string, guard: Guard<T>): T | undefined {
  return fields[key] === undefined ? undefined : required(fields, key, guard);
}

function syncFields(fields: Fields): SyncFields {
  return {
    updatedAt: required(fields, 'updatedAt', isHlcValue),
    fieldClock: optional(fields, 'fieldClock', isFieldClock),
    deletedAt: optional(fields, 'deletedAt', isHlcValue),
    deviceId: required(fields, 'deviceId', isIdValue),
  };
}

export function checkTodo(fields: Fields): Todo {
  const todo: Todo = {
    id: required(fields, 'id', isIdValue),
    text: required(fields, 'text', isText),
    doneAt: optional(fields, 'doneAt', isHlcValue),
    place: required(fields, 'place', isPlace),
    order: required(fields, 'order', isOrder),
    seriesId: optional(fields, 'seriesId', isIdValue),
    occurrenceDate: optional(fields, 'occurrenceDate', isDate),
    rolledFrom: optional(fields, 'rolledFrom', isDate),
    ...syncFields(fields),
  };
  if (todo.seriesId !== undefined && todo.place.kind !== 'day') {
    throw new RangeError('A recurring todo can only be on a day, never in a list (FR-36)');
  }
  return todo;
}

export function checkList(fields: Fields): List {
  return {
    id: required(fields, 'id', isIdValue),
    name: required(fields, 'name', isText),
    order: required(fields, 'order', isOrder),
    ...syncFields(fields),
  };
}

export function checkSeries(fields: Fields): Series {
  return {
    id: required(fields, 'id', isIdValue),
    text: required(fields, 'text', isText),
    rule: required(fields, 'rule', isRule),
    startDate: required(fields, 'startDate', isDate),
    endDate: optional(fields, 'endDate', isDate),
    skipped: required(fields, 'skipped', isDateList),
    ...syncFields(fields),
  };
}

export function checkSetting(fields: Fields): Setting {
  const id = required(fields, 'id', isSettingKey);
  const value = fields.value;
  if (!isSettingValue(id, value)) {
    throw new RangeError(`Invalid value for ${id}: ${JSON.stringify(value)}`);
  }
  return { id, value, ...syncFields(fields) };
}
