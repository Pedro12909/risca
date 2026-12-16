import type { Clock } from './clock';
import { isId, type Id } from './ids';
import { Temporal } from './temporal';

/**
 * A hybrid logical clock (HLC) timestamp, stamped on every change (ADR-007).
 *
 * It is a wall-clock time plus a counter plus the device id, written as one
 * string that sorts in time order, for example:
 *
 *     2026-12-16T10:30:00.000Z-0000-01a27e66-dc40-7000-8000-000000000000
 *     |                        |    |
 *     wall time (UTC, ms)      |    device id (UUIDv7)
 *                              counter (4 hex digits)
 *
 * Each device's timestamps only ever go up, even if its clock jumps back,
 * and timestamps from different devices are never equal. In v3, sync uses
 * them to decide which edit is the last one ("last edit wins").
 */
export type Hlc = string & { readonly __brand: 'Hlc' };

/** The three parts of an HLC timestamp. */
export interface HlcParts {
  /** Milliseconds since 1970 (UTC): the wall clock, but never behind the previous timestamp. */
  readonly wallMs: number;
  /** Orders changes within the same millisecond, from 0 to `MAX_COUNTER`. */
  readonly counter: number;
  /** The device that made the change. */
  readonly deviceId: Id;
}

/** The largest counter that fits in 4 hex digits. */
export const MAX_COUNTER = 0xffff;

const HLC_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)-([0-9a-f]{4})-(.+)$/;

/**
 * The timestamp for a new change on this device.
 *
 * @param previous The last timestamp this device made, or null for its first.
 *
 * Normally this is the clock's current time with counter 0. If the clock has
 * not moved past `previous` (several changes in one millisecond, or the
 * clock was set back), it keeps `previous`'s time and adds 1 to the counter.
 * If the counter is full, it moves the time on by 1 ms instead.
 */
export function nextHlc(previous: Hlc | null, clock: Clock, deviceId: Id): Hlc {
  const nowMs = clock.now().epochMilliseconds;
  if (previous === null) {
    return formatHlc({ wallMs: nowMs, counter: 0, deviceId });
  }

  const last = hlcParts(previous);
  if (nowMs > last.wallMs) {
    return formatHlc({ wallMs: nowMs, counter: 0, deviceId });
  }
  if (last.counter < MAX_COUNTER) {
    return formatHlc({ wallMs: last.wallMs, counter: last.counter + 1, deviceId });
  }
  return formatHlc({ wallMs: last.wallMs + 1, counter: 0, deviceId });
}

/** Writes HLC parts as a timestamp string. Throws if a part is out of range. */
export function formatHlc(parts: HlcParts): Hlc {
  return parseHlc(writeParts(parts));
}

/** Splits a timestamp into its parts. */
export function hlcParts(hlc: Hlc): HlcParts {
  const parts = readParts(hlc);
  if (parts === null) {
    // Unreachable for a branded Hlc; kept so a bad cast fails loudly.
    throw new RangeError(`Not an HLC timestamp: ${JSON.stringify(hlc)}`);
  }
  return parts;
}

/** True if `value` is a valid HLC timestamp string. */
export function isHlc(value: string): value is Hlc {
  return readParts(value) !== null;
}

/** Checks and brands an HLC timestamp string. Throws if it is not valid. */
export function parseHlc(value: string): Hlc {
  if (!isHlc(value)) {
    throw new RangeError(`Not an HLC timestamp: ${JSON.stringify(value)}`);
  }
  return value;
}

/**
 * Negative if `a` happened before `b`, positive if after, zero only for the
 * same timestamp. Compares by character code, which matches time order
 * because the time and counter have fixed widths.
 */
export function compareHlc(a: Hlc, b: Hlc): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function writeParts(parts: HlcParts): string {
  if (!Number.isInteger(parts.counter) || parts.counter < 0 || parts.counter > MAX_COUNTER) {
    throw new RangeError(`HLC counter out of range: ${String(parts.counter)}`);
  }
  const wall = Temporal.Instant.fromEpochMilliseconds(parts.wallMs).toString({
    smallestUnit: 'millisecond',
  });
  const counter = parts.counter.toString(16).padStart(4, '0');
  return `${wall}-${counter}-${parts.deviceId}`;
}

/** The parts of `value`, or null if it is not a valid timestamp. */
function readParts(value: string): HlcParts | null {
  const [, wall, counter, deviceId] = HLC_PATTERN.exec(value) ?? [];
  if (wall === undefined || counter === undefined || deviceId === undefined || !isId(deviceId)) {
    return null;
  }
  let parts: HlcParts;
  try {
    parts = {
      wallMs: Temporal.Instant.from(wall).epochMilliseconds,
      counter: parseInt(counter, 16),
      deviceId,
    };
  } catch {
    return null; // not a real time, e.g. month 13
  }
  // Writing the parts back must give the same string. This rejects times
  // Temporal accepts but would change, such as a leap second ":60".
  return writeParts(parts) === value ? parts : null;
}
