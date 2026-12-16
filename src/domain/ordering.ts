import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import type { Id } from './ids';

/**
 * A fractional index such as "a0" or "a0V" that places a todo within its day
 * or list, or a list on the shelf (ADR-004).
 *
 * A new key can always be made between two others, so moving an item writes
 * only that item instead of renumbering the whole column.
 *
 * Keys compare by character code ("Z" sorts before "a"). Always compare them
 * with `compareByOrder` or `<`, never `localeCompare`, which orders letters
 * differently.
 */
export type OrderKey = string & { readonly __brand: 'OrderKey' };

/** Anything placed by an order key. */
export interface Ordered {
  readonly id: Id;
  readonly order: OrderKey;
}

/** Letters and digits only, starting with a letter, e.g. "a0", "Zz", "a0V". */
const ORDER_KEY_PATTERN = /^[A-Za-z][0-9A-Za-z]*$/;

/** True if `value` is a valid order key. */
export function isOrderKey(value: string): value is OrderKey {
  if (!ORDER_KEY_PATTERN.test(value)) {
    return false;
  }
  try {
    // The library has no public validator, but it fully checks every key it
    // is given as a bound and throws on an invalid one.
    generateKeyBetween(value, null);
    return true;
  } catch {
    return false;
  }
}

/** Checks and brands an order key string. Throws if it is not valid. */
export function parseOrderKey(value: string): OrderKey {
  if (!isOrderKey(value)) {
    throw new RangeError(`Not a valid order key: ${JSON.stringify(value)}`);
  }
  return value;
}

/**
 * A key that sorts after `before` and before `after`. Pass null for "start of
 * the column" or "end of the column"; null for both gives the first key of an
 * empty column.
 *
 * Throws if `before` does not sort strictly before `after`. The library would
 * quietly swap them, which would hide a bug in the caller.
 */
export function orderKeyBetween(before: OrderKey | null, after: OrderKey | null): OrderKey {
  assertInOrder(before, after);
  return parseOrderKey(generateKeyBetween(before, after));
}

/**
 * `count` keys in ascending order, all between `before` and `after`. Used to
 * place several items at once while keeping their relative order, such as
 * rolled-over todos going to the top of today (FR-16).
 */
export function orderKeysBetween(
  before: OrderKey | null,
  after: OrderKey | null,
  count: number,
): OrderKey[] {
  assertInOrder(before, after);
  return generateNKeysBetween(before, after, count).map(parseOrderKey);
}

/**
 * Sort order for items in one column: by order key, then by id when two keys
 * are equal. Equal keys can happen once sync exists, if two devices drop into
 * the same gap; the id makes the order the same on every device (ADR-004).
 */
export function compareByOrder(a: Ordered, b: Ordered): number {
  return compareCodeUnits(a.order, b.order) || compareCodeUnits(a.id, b.id);
}

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function assertInOrder(before: OrderKey | null, after: OrderKey | null): void {
  if (before !== null && after !== null && before >= after) {
    throw new RangeError(
      `Order key ${JSON.stringify(before)} must sort before ${JSON.stringify(after)}`,
    );
  }
}
